package app;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import platform.App;
import platform.Started;

class ApiTest {
    @Test
    @DisplayName("Somebody asks what it is")
    void somebodyAsksWhatItIs() throws Exception {
        try (var api = Started.component("starter-type")) {
            var answer = api.get("/");
            assertEquals(200, answer.statusCode());
            assertEquals("starter-app", api.json(answer).path("name").asString());
            assertEquals(App.PURPOSE, api.json(answer).path("purpose").asString());
        }
    }
}
