package app;

import platform.Component;
import platform.Database;
import platform.Topic;

public class Mailer implements Component {
    @Override
    public void start() throws Exception {
        Topic.work("asked", (message, key) -> Database.once(key, query -> {
            query.run("insert into work (component, id) values (?, ?)", "mailer", message.path("id").asString());
        }));
    }
}
