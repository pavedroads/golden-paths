package platform;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.json.JsonMapper;

/** A message that must not get lost: first it stands in the database, in the same transaction as the work it is about. Then it goes out. */
public final class Outbox {
    private static final int LARGEST = 1_000_000;          // bytes, with the key. A topic takes one megabyte, and the trace has to fit in too
    private static final Set<Object> STUCK = ConcurrentHashMap.newKeySet();          // messages that no topic would take. They stay in the table until a person has looked

    /** Inside together or answerOnce: Outbox.sendLater(query, "refund-asked", id, Map.of("refund", id, "amount", 500)) */
    public static void sendLater(Database.Query inside, String topic, String key, Object message) throws Exception {
        var size = inside.run("insert into outbox (topic, key, message, trace) values (?, ?, ?::jsonb, ?) returning octet_length(message::text) + octet_length(key) as size", topic, key, new JsonMapper().writeValueAsString(message), Traces.traceparent()).getFirst().get("size");
        if ((int) size > LARGEST) throw new Refused(413, "This is more than one message can hold. Please send less at once.");
    }

    /** Sends what waits, twice a second. A message can go out twice, when two copies send it: the topic drops a key that it has just seen. */
    public static void start() {
        List<String> topics = App.mine("uses").valueStream().map(one -> one.asString()).filter(name -> App.typeOfResource(name).equals("topic")).toList();
        if (!Settings.has("DB_URL") || topics.isEmpty()) return;
        var stopping = new CountDownLatch(1);
        Thread sender = Thread.ofVirtual().start(() -> {
            try {
                do sendWaiting(topics); while (!stopping.await(500, TimeUnit.MILLISECONDS));
            } catch (InterruptedException asked) {
                Thread.currentThread().interrupt();
            }
        });
        Stop.before(() -> {
            stopping.countDown();
            try {
                sender.join(5000);          // what a topic that is away does not take now goes out after the next start
            } catch (InterruptedException asked) {
                Thread.currentThread().interrupt();
            }
        });
    }

    // Not in a transaction: while the topic is away, it would stand still, and PostgreSQL ends one that does.
    private static void sendWaiting(List<String> topics) {
        try {
            for (Map<String, Object> row : Database.query("select id, topic, key, message::text as message, trace from outbox where topic = any(?) and id <> all(?) order by id limit 50", topics.toArray(new String[0]), STUCK.toArray(new Long[0]))) {
                try {
                    Topic.publish((String) row.get("topic"), (String) row.get("key"), row.get("message"), (String) row.get("trace"));
                } catch (IllegalArgumentException error) {          // everything else means that the topic is away, so the others would not get out either
                    STUCK.add(row.get("id"));
                    Lines.printError("a message can not go out", error, "topic", row.get("topic"), "key", row.get("key"));
                    continue;
                }
                Database.query("delete from outbox where id = ?", row.get("id"));
            }
        } catch (Exception error) {
            Lines.printError("the outbox waits", error, "level", "warning");
        }
    }

    private Outbox() {}
}
