package app;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import platform.Database;
import platform.WithDatabase;

@ExtendWith(WithDatabase.class)
class JobTest {
    @Test
    @DisplayName("Started twice")
    void startedTwice() throws Exception {
        var day = LocalDate.parse("2026-12-25");
        assertTrue(Job.workOf(day));
        var before = Database.query("select * from days");
        assertFalse(Job.workOf(day));
        assertEquals(before, Database.query("select * from days"));
    }
}
