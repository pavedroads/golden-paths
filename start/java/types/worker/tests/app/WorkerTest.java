package app;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import platform.Database;
import platform.WithDatabase;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(WithDatabase.class)
class WorkerTest {
    @Test
    @DisplayName("The same message, twice")
    void theSameMessageTwice() throws Exception {
        var message = new JsonMapper().readTree("{\"id\": \"one\"}");
        assertTrue(Worker.take(message, "key-1"));
        assertFalse(Worker.take(message, "key-1"));
        assertEquals(List.of(Map.of("id", "one")), Database.query("select id from work"));
    }
}
