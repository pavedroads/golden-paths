package app;

import java.time.LocalDate;
import java.time.ZoneId;
import platform.Component;
import platform.Database;
import platform.Lines;
import platform.Run;

/** The component `starter-type`: a job that does the work of one day, starts when app.yaml says so, and ends. */
public class Job implements Component {
    /** A second run on the same day changes nothing, whoever starts it. The platform tries exactly this in staging. */
    static boolean workOf(LocalDate day) throws Exception {
        return Database.once(day.toString(), query -> {
            query.run("insert into days (component, day) values (?, ?)", "starter-type", day);
        });
    }

    @Override
    public void start() throws Exception {
        Run.once(() -> {
            LocalDate day = LocalDate.now(ZoneId.of("Europe/London"));
            Lines.print(workOf(day) ? "the work of this day is done" : "this day was done before, so nothing changed");
        });
    }
}
