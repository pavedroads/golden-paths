package app;

import java.util.LinkedHashMap;
import java.util.Map;
import platform.Component;
import platform.Keys;
import platform.Outbox;
import platform.Refused;
import platform.Serve;
import platform.Serve.Answer;
import platform.Serve.Route;

public class Api implements Component {
    @Override
    public void start() throws Exception {
        Serve.serve(Map.of(
            "GET /slow", new Route("anybody", _ -> { Thread.sleep(800); return Answer.of("done"); }),
            "POST /form", new Route("ask", call -> Answer.of(303, inOrder("amount", call.body().path("amount").asString(), "caller", call.caller())).with(Map.of("location", "/there"))),
            "GET /balances/{business}", new Route("read", call -> Answer.of(inOrder("business", call.path().get("business"), "day", call.query().get("day"), "caller", call.caller()))),
            "GET /hello/{name}", new Route("anybody", call -> Answer.of(call.path().get("name"))),
            "GET /far", new Route("anybody", _ -> Answer.of(303, null).with(Map.of("location", "/people/Łukasz"))),
            "POST /holds/{id}/release", new Route("ask", call -> Keys.answerOnce(call, _ -> Answer.of(201, call.path().get("id")))),
            "GET /broken", new Route("ask", _ -> { throw new IllegalStateException("an invented name"); }),
            "POST /refunds", new Route("ask", call -> Keys.answerOnce(call, query -> {
                String id = call.body().path("id").asString();
                Outbox.sendLater(query, "asked", id, Map.of("id", id));
                return Answer.of(201, Map.of("refund", id));
            }))
        ));
        Serve.servePartners(Map.of("POST /callbacks/card-processor", new Route("reply", call -> {
            if (call.raw().length == 0) throw new Refused(401, "This signature is not theirs.");          // plays a wrong one
            return Answer.of(inOrder("caller", call.caller(), "letters", call.raw().length));
        })));
    }

    private static Map<String, Object> inOrder(Object... words) {
        var map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < words.length; i += 2) map.put((String) words[i], words[i + 1]);
        return map;
    }
}
