package platform;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.stream.Stream;
import tools.jackson.databind.json.JsonMapper;

/** Prints one line of JSON for each thing that happened. The platform collects them: pave app logs starter-app */
public final class Lines {
    // Only these fields leave the program, because a line must never hold personal data.
    // Before you add one, ask: could it ever say something about a person? A number of our own is fine. A name or an account never is.
    private static final Set<String> MAY_STAY = Set.of("level", "known", "method", "route", "status", "ms", "port", "caller", "called", "count", "key", "topic", "step", "error", "code", "at");
    private static final JsonMapper JSON = new JsonMapper();

    /** print("sent", "count", 3, "ms", 12) */
    public static void print(String event, Object... fields) {
        var line = JSON.createObjectNode().put("time", Instant.now().truncatedTo(ChronoUnit.MILLIS).toString()).put("level", "info").put("component", App.component).put("event", event);
        int hidden = 0;
        for (int i = 0; i < fields.length; i += 2) {
            String name = (String) fields[i];
            if (!MAY_STAY.contains(name)) hidden++;
            else if (fields[i + 1] != null) line.putPOJO(name, fields[i + 1]);
        }
        Traces.Place here = Traces.here();
        if (here != null) line.put("trace", here.trace()).put("span", here.span());
        if (hidden > 0) line.put("hidden", hidden);
        System.out.println(JSON.writeValueAsString(line));
    }

    /** The text of an error may repeat what somebody typed. So the line says which error it was and where, and not its text. */
    public static void printError(String event, Throwable error, Object... fields) {
        var ours = Stream.of(error.getStackTrace()).filter(place -> place.getClassName().matches("(app|platform)\\..*")).toList();
        var place = ours.stream().filter(one -> one.getClassName().startsWith("app.")).findFirst().or(() -> ours.stream().findFirst());
        print(event, Stream.concat(Stream.of("level", "error", "error", error.getClass().getSimpleName(), "code", error instanceof NoAnswer no ? no.code : null, "at", place.map(one -> one.getFileName() + ":" + one.getLineNumber()).orElse(null)), Stream.of(fields)).toArray());
        if (System.console() != null && System.console().isTerminal()) error.printStackTrace();      // somebody runs it on their own laptop
    }

    private Lines() {}
}
