package platform;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A component, started the way the platform does, for one test: try (var api = Started.component("api")) { … } */
public final class Started implements AutoCloseable {
    private final Process program;
    private final int port;

    private Started(Process program, int port) {
        this.program = program;
        this.port = port;
    }

    public static Started component(String name) throws IOException {
        var start = new ProcessBuilder(ProcessHandle.current().info().command().orElse("java"), "-cp", System.getProperty("java.class.path"), "Main", name).redirectError(ProcessBuilder.Redirect.INHERIT);
        start.environment().putAll(Map.of("PORT", "0", "LISTEN_ON", "127.0.0.1"));
        Process program = start.start();
        var lines = program.inputReader();
        for (String line = lines.readLine(); line != null; line = lines.readLine()) {
            JsonNode one = new JsonMapper().readTree(line);
            if (one.path("event").asString().equals("ready")) return new Started(program, one.path("port").asInt());
            System.out.println(line);
        }
        throw new IllegalStateException(name + " ended before it was ready.");
    }

    public HttpResponse<String> get(String path) throws Exception {
        return HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).build(), HttpResponse.BodyHandlers.ofString());
    }

    public JsonNode json(HttpResponse<String> answer) {
        return new JsonMapper().readTree(answer.body());
    }

    @Override
    public void close() {
        program.destroyForcibly();
    }
}
