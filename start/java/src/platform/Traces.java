package platform;

import static platform.Settings.has;
import static platform.Settings.setting;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import tools.jackson.databind.json.JsonMapper;

/** Says where the time of a call went, in the language of OpenTelemetry (OTLP as JSON). A trace follows a call from app to app. */
public final class Traces {
    public record Place(String trace, String span) {}
    public enum Kind { INSIDE, ANSWERS, CALLS, SENDS, TAKES }          // OpenTelemetry counts them from 1, in this order

    private static final String COLLECTOR = "OTEL_EXPORTER_OTLP_ENDPOINT";
    private static final Pattern PARENT = Pattern.compile("00-([0-9a-f]{32})-([0-9a-f]{16})-..");
    private static final ScopedValue<Place> HERE = ScopedValue.newInstance();
    private static final ConcurrentLinkedQueue<Map<String, Object>> WAITING = new ConcurrentLinkedQueue<>();

    /** The trace that the running piece of work belongs to, or null. */
    public static Place here() {
        return HERE.isBound() ? HERE.get() : null;
    }

    /** Travels with a call or a message, so that the next app goes on with the same trace (W3C Trace Context). */
    public static String traceparent() {
        return here() == null ? null : "00-" + here().trace() + "-" + here().span() + "-01";
    }

    /** Measures one piece of work: trace("make the file", Kind.INSIDE, null, () -> makeFile()) */
    public static <T> T trace(String name, Kind kind, String from, Callable<T> work) throws Exception {
        var given = PARENT.matcher(from == null ? "" : from);
        Place parent = given.matches() ? new Place(given.group(1), given.group(2)) : here();
        if (kind == Kind.CALLS && parent == null) return work.call();          // a question to the database while the program starts belongs to nobody's call
        Place place = new Place(parent == null ? letters(16) : parent.trace(), letters(8));
        long start = System.currentTimeMillis();
        int code = 2;
        try {
            T result = ScopedValue.where(HERE, place).call(work::call);
            code = 1;
            return result;
        } finally {
            if (has(COLLECTOR) && WAITING.size() < 1000) WAITING.add(Map.of(
                "traceId", place.trace(), "spanId", place.span(), "parentSpanId", parent == null ? "" : parent.span(), "name", name, "kind", kind.ordinal() + 1,
                "startTimeUnixNano", start + "000000", "endTimeUnixNano", System.currentTimeMillis() + "000000", "status", Map.of("code", code)));
        }
    }

    private static String letters(int bytes) {
        byte[] some = new byte[bytes];
        ThreadLocalRandom.current().nextBytes(some);
        return HexFormat.of().formatHex(some);
    }

    /** Sends what is waiting. When nobody takes it, it is lost: the app never waits for this. */
    private static void send(HttpClient client) {
        List<Map<String, Object>> spans = Stream.generate(WAITING::poll).takeWhile(span -> span != null).toList();
        if (spans.isEmpty()) return;
        var who = Map.of("attributes", List.of(Map.of("key", "service.name", "value", Map.of("stringValue", App.NAME + "-" + App.component))));
        var body = Map.of("resourceSpans", List.of(Map.of("resource", who, "scopeSpans", List.of(Map.of("scope", Map.of("name", App.NAME), "spans", spans)))));
        try {
            client.send(HttpRequest.newBuilder(URI.create(setting(COLLECTOR) + "/v1/traces")).timeout(Duration.ofSeconds(2)).header("content-type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(new JsonMapper().writeValueAsString(body))).build(), HttpResponse.BodyHandlers.discarding());
        } catch (Exception lost) {
            // The next ones may arrive.
        }
    }

    public static void start() {
        if (!has(COLLECTOR)) return;
        HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
        Thread.ofVirtual().start(() -> {
            while (true) {
                send(client);
                Wait.milliseconds(2000);
            }
        });
        Stop.before(() -> send(client));
    }

    private Traces() {}
}
