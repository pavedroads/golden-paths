package app;

import java.util.List;
import platform.Calls;
import platform.Component;
import platform.Database;
import platform.Topic;

public class Worker implements Component {
    @Override
    public void start() throws Exception {
        Topic.work("asked", (message, key) -> Database.once(key, query -> {
            String id = message.path("id").asString();
            if (id.equals("broken")) throw new IllegalStateException("broken");
            if (id.startsWith("pay")) Calls.to("payments", "POST /holds").key(key).send();
            query.run("insert into work (component, id) values (?, ?)", "worker", id);
        }), List.of(1, 1, 1, 1));
    }
}
