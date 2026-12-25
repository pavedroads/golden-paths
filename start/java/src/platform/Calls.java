package platform;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Calls another app, a partner, or another component of this app that stands under `uses`.
 * The platform gives <NAME>_URL for each one, and a pass that says who we are.
 * Calls.to("payments", "POST /holds").body(Map.of("amount", 1250)).key("r-17").send()
 */
public final class Calls {
    public record Reply(int status, JsonNode body) {}

    private static final HttpClient CLIENT = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();
    private static final JsonMapper JSON = new JsonMapper();

    private final String name;
    private final String what;
    private Object body;
    private String key;
    private String secret;
    private Duration within = Duration.ofSeconds(2);

    private Calls(String name, String what) {
        this.name = name;
        this.what = what;
    }

    public static Calls to(String name, String what) { return new Calls(name, what); }
    public Calls body(Object body) { this.body = body; return this; }
    /** With a key the other side does the work once, however often we ask. */
    public Calls key(String key) { this.key = key; return this; }
    /** For a partner, who does not know our passes: setting("BANK_KEY") */
    public Calls secret(String secret) { this.secret = secret; return this; }
    public Calls within(Duration within) { this.within = within; return this; }

    public Reply send() throws Exception {
        String[] words = what.split(" ");
        URI address = URI.create(Settings.setting(App.variable(name)) + words[1]);
        return Traces.trace(name + " " + words[0], Traces.Kind.CALLS, null, () -> {
            var request = HttpRequest.newBuilder(address).timeout(within).header("content-type", "application/json")
                .method(words[0], body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(JSON.writeValueAsBytes(body)));
            Path pass = Path.of("/run/passes/" + (App.components().contains(name) ? App.NAME : name));          // the cluster renews it, so we read it for each call
            if (secret != null) request.header("authorization", "Bearer " + secret);
            else if (Files.exists(pass)) request.header("authorization", "Bearer " + Files.readString(pass).strip());
            if (key != null) request.header("idempotency-key", key);
            if (Traces.traceparent() != null) request.header("traceparent", Traces.traceparent());
            HttpResponse<byte[]> answer;
            try {
                answer = CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
            } catch (IOException error) {
                throw new NoAnswer(name + " gave no answer within " + within.toMillis() + " ms.", name, null);
            }
            if (answer.statusCode() >= 500) throw new NoAnswer(name + " says " + answer.statusCode() + ".", name, answer.statusCode());
            return new Reply(answer.statusCode(), answer.body().length == 0 ? JSON.nullNode() : JSON.readTree(answer.body()));
        });
    }
}
