package platform;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import platform.Serve.Answer;
import platform.Serve.Call;
import tools.jackson.databind.json.JsonMapper;

/** A call that comes twice does its work once. The caller gives each piece of work a key, and may ask again when no answer came. */
public final class Keys {
    private static final JsonMapper JSON = new JsonMapper();

    /**
     * new Route("ask", call -> Keys.answerOnce(call, query -> { …; return Answer.of(201, Map.of("refund", id)); }))
     * The same key with the same call gets the same answer again, as 200. Work, key and answer stand in one transaction.
     */
    public static Answer answerOnce(Call call, Database.Work<Answer> work) throws Exception {
        String given = call.headers().getFirst("Idempotency-Key");
        if (given == null || given.isEmpty() || given.length() > 200) throw new Refused(400, "Please send a key of your own for this piece of work, in the header Idempotency-Key, with at most 200 letters. Then you can ask again, and nothing happens twice.");
        var seal = MessageDigest.getInstance("SHA-256");
        seal.update((call.what() + "\n").getBytes(StandardCharsets.UTF_8));
        String key = call.caller() + " " + given, digest = HexFormat.of().formatHex(seal.digest(call.raw()));
        return Database.together(query -> {
            if (query.run("insert into answers (key, digest) values (?, ?) on conflict do nothing returning key", key, digest).isEmpty()) {
                Map<String, Object> before = query.run("select digest, body::text as body from answers where key = ?", key).getFirst();
                if (!before.get("digest").equals(digest)) throw new Refused(409, "This Idempotency-Key was used before, with something else in the call. Please take a new key for new work.");
                return Answer.of(JSON.readTree((String) before.get("body")));
            }
            Answer answer = work.with(query);
            query.run("update answers set body = ?::json where key = ?", JSON.writeValueAsString(answer.body()), key);
            return answer;
        });
    }

    private Keys() {}
}
