package platform;

import io.nats.client.Connection;
import io.nats.client.Message;
import io.nats.client.Nats;
import io.nats.client.Options;
import io.nats.client.PublishOptions;
import io.nats.client.impl.Headers;
import io.nats.client.impl.NatsMessage;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Messages between the components of this app. The platform gives <TOPIC>_URL to each component that has the topic under `uses` in app.yaml. */
public final class Topic {
    public interface Take { void one(JsonNode message, String key) throws Exception; }

    private static final JsonMapper JSON = new JsonMapper();
    private static final Map<String, Connection> LINES = new ConcurrentHashMap<>();
    /** After how many seconds a message that failed comes again. When it fails after the last one too, it is put aside. */
    private static final List<Integer> AGAIN = List.of(5, 30, 120, 600);
    private static String taken;

    private static URI addressOf(String topic) {
        return URI.create(Settings.setting(App.variable(topic)));
    }

    private static Connection open(String topic) {
        return LINES.computeIfAbsent(topic, _ -> {
            URI address = addressOf(topic);
            String[] login = address.getUserInfo().split(":", 2);
            var options = new Options.Builder().server("nats://" + address.getHost() + ":" + address.getPort()).userInfo(login[0], login[1]).maxReconnects(-1).build();
            while (true) try {
                Connection connection = Nats.connect(options);
                Stop.before(() -> close(connection));
                return connection;
            } catch (Exception error) {
                Lines.printError("waits for the topic", error, "topic", topic, "level", "warning");          // a new one needs a minute until it answers
                Wait.milliseconds(2000);
            }
        });
    }

    private static void close(Connection connection) {
        try {
            connection.drain(Duration.ofSeconds(5)).get();
        } catch (Exception error) {
            // It was closed already.
        }
    }

    /** Sends one message. The key says which piece of work it is about: with the same key it counts once. What must not get lost goes through Outbox. */
    public static void publish(String topic, String key, Object message, String from) throws Exception {
        Traces.trace("send " + topic, Traces.Kind.SENDS, from, () -> {
            var headers = new Headers();
            headers.put("traceparent", Traces.traceparent());
            var letter = NatsMessage.builder().subject(topic).headers(headers).data(message instanceof String text ? text : JSON.writeValueAsString(message)).build();
            return open(topic).jetStream().publish(letter, PublishOptions.builder().messageId(key).build());
        });
    }

    /**
     * Takes the messages of one topic, one after the other: Topic.work("refund-asked", (refund, key) -> { … })
     * A message is done when the function ends well. When it fails, the others go on and it comes again. After five times it is put aside for a person.
     * When another app or our database is away, that is not the message's fault: we keep it and ask again until the answer comes.
     */
    public static void work(String topic, Take take) throws Exception {
        work(topic, take, AGAIN);
    }

    public static void work(String topic, Take take, List<Integer> again) throws Exception {
        if (taken != null) throw new IllegalStateException("This worker takes the messages of " + taken + ", and a worker takes them from one topic. Make another one for " + topic + ": pave app add");
        taken = topic;
        Set<String> failed = ConcurrentHashMap.newKeySet();          // different messages, one after the other. Three in a row mean that something is wrong with us
        Map<String, Integer> tries = new ConcurrentHashMap<>();
        var messages = open(topic).getStreamContext(topic).getConsumerContext(addressOf(topic).getUserInfo().split(":")[0]);
        // Up to version 1.2.0 of the type the topic itself ends a message after five deliveries, and a stop counts as one.
        boolean topicEnds = messages.getCachedConsumerInfo().getConsumerConfiguration().getMaxDeliver() <= 5;
        Serve.serve(Map.of(), null, () -> failed.size() < 3);
        var stopping = new CountDownLatch(1);
        Thread worker = Thread.ofVirtual().start(() -> {
            while (stopping.getCount() > 0) try {
                Message message = messages.next(Duration.ofSeconds(5));
                if (message != null) takeOne(new Taken(topic, message, failed, tries, topicEnds, again), take, stopping);
            } catch (Exception error) {
                Lines.printError("the topic does not answer", error, "topic", topic);
                Wait.milliseconds(2000);
            }
        });
        Stop.before(() -> {
            stopping.countDown();
            try {
                worker.join();          // the message in our hands is finished first
            } catch (InterruptedException asked) {
                Thread.currentThread().interrupt();
            }
        });
    }

    private record Taken(String topic, Message message, Set<String> failed, Map<String, Integer> tries, boolean topicEnds, List<Integer> again) {
        String key() {
            String named = message.getHeaders() == null ? null : message.getHeaders().getFirst("Nats-Msg-Id");
            return named == null ? topic + "-" + message.metaData().streamSequence() : named;
        }

        void fail(Exception error) {
            int count = topicEnds ? (int) message.metaData().deliveredCount() : tries.getOrDefault(key(), 0) + 1;
            boolean last = count > again.size();
            failed.add(key());
            if (last) tries.remove(key()); else tries.put(key(), count);
            if (last && !topicEnds) message.term();
            else message.nakWithDelay(Duration.ofSeconds(last ? 5 : again.get(count - 1)));
            Lines.printError(last ? "message put aside" : "message failed", error, "topic", topic, "key", key(), "count", count);
        }
    }

    private static void takeOne(Taken taken, Take take, CountDownLatch stopping) throws Exception {
        Message message = taken.message;
        String topic = taken.topic, key = taken.key();
        long start = System.currentTimeMillis();
        Thread longer = Thread.ofVirtual().start(() -> {
            while (!Thread.currentThread().isInterrupted()) {
                Wait.milliseconds(10_000);
                if (!Thread.currentThread().isInterrupted()) message.inProgress();          // after 30 seconds without a word it would come again
            }
        });
        Traces.trace("take " + topic, Traces.Kind.TAKES, message.getHeaders() == null ? null : message.getHeaders().getFirst("traceparent"), () -> {
            try {
                do try {
                    take.one(JSON.readTree(message.getData()), key);
                    message.ack();
                    taken.failed.clear();
                    taken.tries.remove(key);
                    Lines.print("message done", "topic", topic, "key", key, "ms", System.currentTimeMillis() - start, "count", message.metaData().deliveredCount());
                    return null;
                } catch (Exception error) {
                    boolean ours = !Database.answers();
                    NoAnswer away = error instanceof NoAnswer no && !no.mistake() ? no : null;
                    if (!ours && away == null) {
                        taken.fail(error);
                        return null;
                    }
                    Lines.print(ours ? "waits for the database" : "waits for an answer", "topic", topic, "key", key, "called", away == null ? null : away.called, "code", away == null ? null : away.code, "level", "warning");
                } while (!stopping.await(5, TimeUnit.SECONDS));
                message.nak();          // another copy, or the next program, goes on with it at once
            } finally {
                longer.interrupt();
            }
            return null;
        });
    }

    private Topic() {}
}
