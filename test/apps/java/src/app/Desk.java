package app;

import java.util.Map;
import platform.Component;
import platform.Serve;
import platform.Serve.Answer;
import platform.Serve.Route;

/** Open to agents, and nobody looks at their keys: it must not start. */
public class Desk implements Component {
    @Override
    public void start() throws Exception {
        Serve.serve(Map.of("GET /desk", new Route("read", _ -> Answer.of("in"))));
    }
}
