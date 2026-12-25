package app;

import platform.Component;
import platform.Database;
import platform.Topic;
import tools.jackson.databind.JsonNode;

/** The component `starter-type`: it does the work behind each message of the topic `asked`. */
public class Worker implements Component {
    /** The same message can come twice. Its key is the same then, so the work is done once. */
    static boolean take(JsonNode message, String key) throws Exception {
        return Database.once(key, query -> {
            query.run("insert into work (component, id) values (?, ?)", "starter-type", message.path("id").asString());
        });
    }

    @Override
    public void start() throws Exception {
        Topic.work("asked", Worker::take);
    }
}
