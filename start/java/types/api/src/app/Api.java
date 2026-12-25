package app;

import java.util.Map;
import platform.App;
import platform.Component;
import platform.Serve;
import platform.Serve.Answer;
import platform.Serve.Route;

/** The component `starter-type`: it answers calls from other programs. Each route names the action that a caller needs in app.yaml. */
public class Api implements Component {
    record About(String name, String purpose) {}

    @Override
    public void start() throws Exception {
        Serve.serve(Map.of(
            "GET /", new Route("anybody", _ -> Answer.of(new About(App.NAME, App.PURPOSE)))
        ));
    }
}
