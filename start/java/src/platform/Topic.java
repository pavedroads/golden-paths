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
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Messages between the components of this app. The platform gives <TOPIC>_URL to each component that has the topic under `uses` in app.yaml. */
public final class Topic {
    public interface Take { void one(JsonNode message, String key) throws Exception; }

    private static final JsonMapper JSON = new JsonMapper();
    private static final Map<String, Connection> LINES = new ConcurrentHashMap<>();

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
     * Takes the messages of a topic, one after the other: Topic.work("refund-asked", (refund, key) -> { … })
     * A message is done when the function ends well. When it fails, it comes again, five times in all, and is then put aside for a person.
     * When another app gives no answer, that is not the message's fault: we keep it and ask again until the answer comes.
     */
    public static void work(String topic, Take take) throws Exception {
        Set<String> failed = ConcurrentHashMap.newKeySet();          // different messages, one after the other. Three in a row mean that something is wrong with us
        var messages = open(topic).getStreamContext(topic).getConsumerContext(addressOf(topic).getUserInfo().split(":")[0]);
        Serve.serve(Map.of(), () -> failed.size() < 3);
        var stopping = new CountDownLatch(1);
        Thread worker = Thread.ofVirtual().start(() -> {
            while (stopping.getCount() > 0) try {
                Message message = messages.next(Duration.ofSeconds(5));
                if (message != null) takeOne(topic, message, take, failed, stopping);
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

    private static void takeOne(String topic, Message message, Take take, Set<String> failed, CountDownLatch stopping) throws Exception {
        var headers = message.getHeaders();
        String named = headers == null ? null : headers.getFirst("Nats-Msg-Id"), key = named == null ? topic + "-" + message.metaData().streamSequence() : named;
        long start = System.currentTimeMillis(), tries = message.metaData().deliveredCount();
        Thread longer = Thread.ofVirtual().start(() -> {
            while (!Thread.currentThread().isInterrupted()) {
                Wait.milliseconds(10_000);
                if (!Thread.currentThread().isInterrupted()) message.inProgress();          // after 30 seconds without a word it would come again
            }
        });
        Traces.trace("take " + topic, Traces.Kind.TAKES, headers == null ? null : headers.getFirst("traceparent"), () -> {
            try {
                do try {
                    take.one(JSON.readTree(message.getData()), key);
                    message.ack();
                    failed.clear();
                    Lines.print("message done", "topic", topic, "key", key, "ms", System.currentTimeMillis() - start, "count", tries);
                    return null;
                } catch (NoAnswer away) {
                    Lines.print("waits for an answer", "topic", topic, "key", key, "level", "warning");
                } while (!stopping.await(5, java.util.concurrent.TimeUnit.SECONDS));
            } catch (Exception error) {
                failed.add(key);
                message.nakWithDelay(Duration.ofSeconds(5));
                Lines.printError("message failed", error, "topic", topic, "key", key, "count", tries);
            } finally {
                longer.interrupt();
            }
            return null;
        });
    }

    private Topic() {}
}
