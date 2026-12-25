import platform.App;
import platform.Component;
import platform.Database;
import platform.Lines;
import platform.Outbox;
import platform.Stop;
import platform.Traces;

/** Starts one component. The platform calls this program with nothing but the component's name: api */
public class Main {
    public static void main(String[] words) {
        String name = words.length > 0 ? words[0] : "none";
        if (!App.components().contains(name)) {
            Lines.print("app.yaml has no such component", "level", "error", "known", String.join(", ", App.components()));
            System.exit(1);
        }
        App.component = name;
        try {
            Traces.start();
            Database.makeTables();
            Outbox.start();
            // The component payout-file is the class app.PayoutFile.
            var type = Class.forName("app." + App.className(name)).asSubclass(Component.class);
            type.getDeclaredConstructor().newInstance().start();
        } catch (Throwable error) {
            Lines.printError("failed", error);
            Stop.now(1);
        }
    }
}
