package platform;

import static platform.Settings.settingOr;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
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
     * @param caller the calling app, `staff`, `agents`, `public`, or partner/<name>
     * @param person for `staff`: the name of the person who is signed in
     * @param agent  for `agents`: what your AgentOf gave back
     * @param what   method and address, as they came: POST /refunds?day=1
     * @param path   the route /refunds/{id} gives path.get("id")
     * @param body   what came as JSON, or as the form of a page
     * @param raw    the same, letter for letter
     */
    public record Call(String caller, String person, Object agent, String what, Map<String, String> path, Map<String, String> query, JsonNode body, byte[] raw, Headers headers) {}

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
        serve(routes, null, () -> true);
    }

    /** The same for agents: the second function looks at the key of each call, and the route finds in agent() what it gave back. */
    public static void serve(Map<String, Route> routes, Callers.AgentOf agentOf) throws IOException {
        serve(routes, agentOf, () -> true);
    }

    static void serve(Map<String, Route> routes, Callers.AgentOf agentOf, BooleanSupplier isWell) throws IOException {
        String mistake = Callers.openByMistake(agentOf, App.mine("openTo"));
        if (mistake != null) {
            Lines.print(mistake, "level", "error");
            Stop.now(1);
        }
        open(settingOr("PORT", "8080"), routes, isWell, exchange -> {
            Headers headers = exchange.getRequestHeaders();
            return Callers.whoCalls(headers.getFirst("Authorization"), headers.getFirst("X-Pavedroads-Person"), agentOf, settingOr("CALLER_KEYS", ""), App.mine("openTo"));
        });
    }

    /** Where partners answer, at /callbacks/<partner>. The address proves nothing: look at the signature in your route. */
    public static void servePartners(Map<String, Route> routes) throws IOException {
        open(settingOr("CALLBACK_PORT", "8082"), routes, () -> true, exchange -> new Callers.Who("partner/" + exchange.getRequestURI().getRawPath().split("/")[2], null, null));
    }

    private interface WhoCalls { Callers.Who are(HttpExchange exchange) throws Exception; }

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
                String path = exchange.getRequestURI().getRawPath();
                if (path.equals("/health")) send(exchange, isWell.getAsBoolean() ? Answer.of(Map.of("health", "well")) : Answer.of(503, Map.of("health", "ill")));
                else if (path.equals("/ready")) send(exchange, Database.answers() ? Answer.of(Map.of("ready", true)) : Answer.of(503, Map.of("ready", false)));
                else answer(exchange, path, known, whoCalls);
            }
        });
        server.start();
        Stop.before(() -> server.stop(15));          // every call that is under way still gets its answer. Somebody who sent half a call does not hold us up
        Lines.print("ready", "port", server.getAddress().getPort());
    }

    private static void answer(HttpExchange exchange, String address, List<Known> all, WhoCalls whoCalls) throws IOException {
        long start = System.currentTimeMillis();
        Known known = all.stream().filter(one -> one.method.equals(exchange.getRequestMethod()) && one.path.matcher(address).matches()).findFirst().orElse(null);
        try {
            Traces.trace(known == null ? "nothing here" : known.name, Traces.Kind.ANSWERS, exchange.getRequestHeaders().getFirst("traceparent"), () -> {
                String caller = "nobody";
                int status;
                try {
                    if (known == null) throw new Refused(404, "There is nothing at this address.");
                    Callers.Who who = whoCalls.are(exchange);
                    caller = who.caller();
                    if (!known.route.action.equals("anybody")) Callers.mayDo(caller, known.route.action, App.mine("openTo"));
                    var path = parts(known.path, address);
                    byte[] raw = read(exchange);
                    status = send(exchange, known.route.work.answer(new Call(caller, who.person(), who.agent(), exchange.getRequestMethod() + " " + exchange.getRequestURI(), path, form(exchange.getRequestURI().getRawQuery()), parse(raw, exchange.getRequestHeaders()), raw, exchange.getRequestHeaders())));
                } catch (Refused no) {
                    status = send(exchange, Answer.of(no.status, new No(no.getMessage(), no.page)));
                } catch (Exception error) {
                    if (exchange.getResponseCode() != -1) throw error;          // the caller did not wait for the answer
                    Refused no = sorry(error);
                    status = send(exchange, Answer.of(no.status, new No(no.getMessage(), no.page)));
                }
                // With 401 nobody has shown who they are, whatever name the address says.
                Lines.print("call", "method", exchange.getRequestMethod(), "route", known == null ? null : known.name, "status", status, "ms", System.currentTimeMillis() - start, "caller", status == 401 ? "nobody" : caller);
                return null;
            });
        } catch (IOException gone) {
            throw gone;          // the caller did not wait for the answer
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    /** What we say when it is our mistake, or when we wait for somebody ourselves. With 503 whoever called knows that asking again later helps. */
    private static Refused sorry(Exception error) {
        Lines.printError("a call failed", error);
        if ((error instanceof NoAnswer no && !no.mistake()) || !Database.answers()) return new Refused(503, "Something that we need gives no answer right now. Please try again in a minute.");
        return new Refused(500, "That did not work, and it is our mistake. Please try again in a minute.");
    }

    private static int send(HttpExchange exchange, Answer answer) throws IOException {
        for (String value : answer.headers.values())
            if (!StandardCharsets.ISO_8859_1.newEncoder().canEncode(value)) throw new IllegalArgumentException("HTTP knows no such letter in a header. Write it with URLEncoder.");
        byte[] text = answer.page != null ? answer.page.getBytes(StandardCharsets.UTF_8) : answer.body != null ? JSON.writeValueAsBytes(answer.body) : new byte[0];
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", answer.page != null ? "text/html; charset=utf-8" : "application/json");
        if (answer.page != null) headers.set("Content-Security-Policy", PAGE_RULES);
        headers.set("X-Content-Type-Options", "nosniff");
        answer.headers.forEach(headers::set);
        exchange.sendResponseHeaders(answer.status, text.length == 0 ? -1 : text.length);
        if (text.length > 0) exchange.getResponseBody().write(text);
        return answer.status;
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
        return pattern.namedGroups().keySet().stream().collect(Collectors.toMap(name -> name, name -> decode(found.group(name))));
    }

    /** A part of the address, as it was meant: J%C3%BCrgen is Jürgen. A plus stays a plus. */
    private static String decode(String part) {
        try {
            byte[] letters = URLDecoder.decode(part.replace("+", "%2B"), StandardCharsets.ISO_8859_1).getBytes(StandardCharsets.ISO_8859_1);
            return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(letters)).toString();
        } catch (IllegalArgumentException | CharacterCodingException error) {
            throw new Refused(400, "There is a % in this address that stands for no letter. Please write a real one as %25.");
        }
    }

    private static Map<String, String> form(String text) {
        if (text == null || text.isEmpty()) return Map.of();
        return Stream.of(text.split("&")).map(pair -> pair.split("=", 2)).collect(Collectors.toMap(
            pair -> URLDecoder.decode(pair[0], StandardCharsets.UTF_8), pair -> pair.length < 2 ? "" : URLDecoder.decode(pair[1], StandardCharsets.UTF_8), (_, last) -> last, LinkedHashMap::new));
    }

    private Serve() {}
}
