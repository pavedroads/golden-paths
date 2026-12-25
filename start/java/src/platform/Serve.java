package platform;

import static platform.Settings.settingOr;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.function.BooleanSupplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Answers calls over HTTP: finds the route, asks who calls, prints one line for each call, and stops without losing one. */
public final class Serve {
    /**
     * @param caller the calling app, `public`, `agents`, or partner/<name>
     * @param path   the route /refunds/{id} gives path.get("id")
     * @param body   what came as JSON, or as the form of a page
     * @param raw    the same, letter for letter
     */
    public record Call(String caller, Map<String, String> path, Map<String, String> query, JsonNode body, byte[] raw, Headers headers) {}

    /** @param body goes out as JSON. @param page or a page */
    public record Answer(int status, Object body, String page, Map<String, String> headers) {
        public static Answer of(Object body) { return of(200, body); }
        public static Answer of(int status, Object body) { return new Answer(status, body, null, Map.of()); }
        public static Answer page(String page) { return new Answer(200, null, page, Map.of()); }
        public Answer with(Map<String, String> headers) { return new Answer(status, body, page, headers); }
    }

    public interface Work { Answer answer(Call call) throws Exception; }

    /** @param action the word that a caller needs under `openTo` in app.yaml, or `anybody` */
    public record Route(String action, Work work) {}

    private record Known(String name, String method, Pattern path, Route route) {}
    private record No(String message, String page) {}

    private static final JsonMapper JSON = new JsonMapper();
    private static final int MEGABYTE = 1024 * 1024;
    // A page of ours loads only what we serve ourselves.
    private static final String PAGE_RULES = "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

    static {
        // The proxies in front close a quiet connection after an hour. If we did it first, a call could arrive at a closing one and be lost.
        System.setProperty("sun.net.httpserver.idleInterval", "3900");
        System.setProperty("sun.net.httpserver.maxIdleConnections", "1000");
        System.setProperty("sun.net.httpserver.nodelay", "true");
    }

    /** Where other apps, people and agents come in: serve(Map.of("GET /refunds/{id}", new Route("read", call -> Answer.of(…)))) */
    public static void serve(Map<String, Route> routes) throws IOException {
        serve(routes, () -> true);
    }

    static void serve(Map<String, Route> routes, BooleanSupplier isWell) throws IOException {
        open(settingOr("PORT", "8080"), routes, isWell, (exchange, path) -> Callers.callerOf(exchange.getRequestHeaders().getFirst("Authorization"), settingOr("CALLER_KEYS", ""), App.mine("openTo")));
    }

    /** Where partners answer, at /callbacks/<partner>. The address proves nothing: look at the signature in your route. */
    public static void servePartners(Map<String, Route> routes) throws IOException {
        open(settingOr("CALLBACK_PORT", "8082"), routes, () -> true, (_, path) -> "partner/" + path.split("/")[2]);
    }

    private interface WhoCalls { String name(HttpExchange exchange, String path); }

    private static void open(String port, Map<String, Route> routes, BooleanSupplier isWell, WhoCalls whoCalls) throws IOException {
        List<Known> known = routes.entrySet().stream().map(one -> {
            String[] words = one.getKey().split(" ");
            return new Known(one.getKey(), words[0], Pattern.compile(words[1].replaceAll("\\{(\\w+)}", "(?<$1>[^/]+)")), one.getValue());
        }).toList();

        // On a laptop pave says 127.0.0.1 here, so nobody else in a café reaches the app. In a cluster the wall around the app does that.
        HttpServer server = HttpServer.create(new InetSocketAddress(settingOr("LISTEN_ON", "0.0.0.0"), Integer.parseInt(port)), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", exchange -> {
            try (exchange) {
                String path = exchange.getRequestURI().getPath();
                if (path.equals("/health")) send(exchange, isWell.getAsBoolean() ? Answer.of(Map.of("health", "well")) : Answer.of(503, Map.of("health", "ill")));
                else if (path.equals("/ready")) send(exchange, Database.answers() ? Answer.of(Map.of("ready", true)) : Answer.of(503, Map.of("ready", false)));
                else answer(exchange, path, known, whoCalls);
            }
        });
        server.start();
        Stop.before(() -> server.stop(40));          // every call that is under way still gets its answer
        Lines.print("ready", "port", server.getAddress().getPort());
    }

    private static void answer(HttpExchange exchange, String path, List<Known> all, WhoCalls whoCalls) throws IOException {
        long start = System.currentTimeMillis();
        Known known = all.stream().filter(one -> one.method.equals(exchange.getRequestMethod()) && one.path.matcher(path).matches()).findFirst().orElse(null);
        try {
            Traces.trace(known == null ? "nothing here" : known.name, Traces.Kind.ANSWERS, exchange.getRequestHeaders().getFirst("traceparent"), () -> {
                String caller = "nobody";
                Answer answer;
                try {
                    if (known == null) throw new Refused(404, "There is nothing at this address.");
                    caller = whoCalls.name(exchange, path);
                    if (!known.route.action.equals("anybody")) Callers.mayDo(caller, known.route.action, App.mine("openTo"));
                    byte[] raw = read(exchange);
                    answer = known.route.work.answer(new Call(caller, parts(known.path, path), form(exchange.getRequestURI().getRawQuery()), parse(raw, exchange.getRequestHeaders()), raw, exchange.getRequestHeaders()));
                } catch (Refused no) {
                    answer = Answer.of(no.status, new No(no.getMessage(), no.page));
                } catch (Exception error) {
                    Lines.printError("a call failed", error);
                    Refused no = new Refused(500, "That did not work, and it is our mistake. Please try again in a minute.");
                    answer = Answer.of(500, new No(no.getMessage(), no.page));
                }
                send(exchange, answer);
                Lines.print("call", "method", exchange.getRequestMethod(), "route", known == null ? null : known.name, "status", answer.status, "ms", System.currentTimeMillis() - start, "caller", caller);
                return null;
            });
        } catch (IOException gone) {
            throw gone;          // the caller did not wait for the answer
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    private static void send(HttpExchange exchange, Answer answer) throws IOException {
        byte[] text = answer.page != null ? answer.page.getBytes(StandardCharsets.UTF_8) : answer.body != null ? JSON.writeValueAsBytes(answer.body) : new byte[0];
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", answer.page != null ? "text/html; charset=utf-8" : "application/json");
        if (answer.page != null) headers.set("Content-Security-Policy", PAGE_RULES);
        headers.set("X-Content-Type-Options", "nosniff");
        answer.headers.forEach(headers::set);
        exchange.sendResponseHeaders(answer.status, text.length == 0 ? -1 : text.length);
        if (text.length > 0) exchange.getResponseBody().write(text);
    }

    private static byte[] read(HttpExchange exchange) throws IOException {
        byte[] raw = exchange.getRequestBody().readNBytes(MEGABYTE + 1);
        if (raw.length > MEGABYTE) throw new Refused(413, "This is more than one megabyte. Please send less at once.");
        return raw;
    }

    private static JsonNode parse(byte[] raw, Headers headers) {
        if (raw.length == 0) return JSON.nullNode();
        String type = headers.getFirst("Content-Type");
        if (type != null && type.startsWith("application/x-www-form-urlencoded")) return JSON.valueToTree(form(new String(raw, StandardCharsets.UTF_8)));
        try {
            return JSON.readTree(raw);
        } catch (JacksonException error) {
            throw new Refused(400, "This is not JSON. Please look for a comma or a quote that is missing.");
        }
    }

    private static Map<String, String> parts(Pattern pattern, String path) {
        Matcher found = pattern.matcher(path);
        found.matches();
        return pattern.namedGroups().keySet().stream().collect(Collectors.toMap(name -> name, name -> URLDecoder.decode(found.group(name), StandardCharsets.UTF_8)));
    }

    private static Map<String, String> form(String text) {
        if (text == null || text.isEmpty()) return Map.of();
        return Stream.of(text.split("&")).map(pair -> pair.split("=", 2)).collect(Collectors.toMap(
            pair -> URLDecoder.decode(pair[0], StandardCharsets.UTF_8), pair -> pair.length < 2 ? "" : URLDecoder.decode(pair[1], StandardCharsets.UTF_8), (_, last) -> last, LinkedHashMap::new));
    }

    private Serve() {}
}
