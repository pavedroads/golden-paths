package platform;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The database of this app: a few connections, the steps that make the tables, and work that is done once.
 * The platform gives DB_URL to each component that has `uses: [db]` in app.yaml.
 */
public final class Database {
    /** query("select id from refunds where state = ?", "asked"). A value never stands in the text itself. */
    public interface Query { List<Map<String, Object>> run(String sql, Object... values) throws Exception; }
    public interface Work<T> { T with(Query query) throws Exception; }
    public interface Job { void with(Query query) throws Exception; }

    private static HikariDataSource pool;

    private static synchronized HikariDataSource open() {
        if (pool != null) return pool;
        if (!Settings.has("DB_URL")) throw new IllegalStateException("This component has no database. Write `uses: [db]` at it in app.yaml, and `db` under resources.");
        URI address = URI.create(Settings.setting("DB_URL"));
        String[] login = address.getUserInfo().split(":", 2);
        var config = new HikariConfig();
        // The address is written for every language. The driver of Java wants name and password apart from it, and knows no `uselibpqcompat`.
        config.setJdbcUrl("jdbc:postgresql://" + address.getHost() + ":" + address.getPort() + address.getPath() + (address.getRawQuery() == null ? "" : "?" + address.getRawQuery().replace("uselibpqcompat=true&", "")));
        config.setUsername(login[0]);
        config.setPassword(login[1]);
        // A component may hold 20 connections. During a release two versions with two copies each share them, so one copy takes 5.
        config.setMaximumPoolSize(5);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(5000);
        config.setInitializationFailTimeout(-1);          // a database that is not there yet is no reason to end
        pool = new HikariDataSource(config);
        Stop.before(Database::close);
        return pool;
    }

    public static synchronized void close() {
        if (pool != null) pool.close();
        pool = null;
    }

    public static List<Map<String, Object>> query(String sql, Object... values) throws Exception {
        try (Connection connection = open().getConnection()) {
            return on(connection).run(sql, values);
        }
    }

    /** Everything inside happens, or nothing of it. Never wait for somebody else in here: after a minute the database gives up. */
    public static <T> T together(Work<T> work) throws Exception {
        try (Connection connection = open().getConnection()) {
            connection.setAutoCommit(false);
            try {
                T result = work.with(on(connection));
                connection.commit();
                return result;
            } catch (Throwable error) {
                connection.rollback();
                throw error;
            }
        }
    }

    /**
     * Does the work behind a key once, also when it is asked twice. The note that it is done stands or falls together with the work.
     * Each component has notes of its own: two workers that get the same message each do their part.
     */
    public static boolean once(String key, Job work) throws Exception {
        return together(query -> {
            boolean first = !query.run("insert into done (key) values (?) on conflict do nothing returning key", App.component + " " + key).isEmpty();
            if (first) work.with(query);
            return first;
        });
    }

    /** Runs each new file in tables/ once, in the order of their numbers, however many copies start at the same moment. */
    public static void makeTables() throws Exception {
        if (!Settings.has("DB_URL")) return;
        while (!answers()) {                                              // a new database needs a minute or two until it answers
            Lines.print("waits for the database", "level", "warning");
            Wait.milliseconds(2000);
        }
        List<Path> steps;
        try (var files = Files.list(App.HOME.resolve("tables"))) {
            steps = files.filter(file -> file.getFileName().toString().matches("\\d{4}-.+\\.sql")).sorted().toList();
        }
        together(query -> {
            query.run("set local lock_timeout = 0");
            query.run("select pg_advisory_xact_lock(1)");                 // the other copies wait here until the first one is done
            query.run("set local lock_timeout = '10s'");                  // a step that would hold up the running version for longer fails instead
            query.run(new String(Database.class.getResourceAsStream("tables.sql").readAllBytes(), StandardCharsets.UTF_8));
            for (Path step : steps) {
                String name = step.getFileName().toString();
                if (!query.run("select 1 from steps where name = ?", name).isEmpty()) continue;
                query.run(Files.readString(step));
                query.run("insert into steps (name) values (?)", name);
                Lines.print("made a step in the database", "step", name);
            }
            return null;
        });
    }

    /** For GET /ready. An app without a database is always ready. */
    static boolean answers() {
        if (!Settings.has("DB_URL")) return true;
        try {
            query("select 1");
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    private static Query on(Connection connection) {
        return (sql, values) -> Traces.trace(sql.substring(0, Math.min(60, sql.length())), Traces.Kind.CALLS, null, () -> {
            try (PreparedStatement statement = connection.prepareStatement(sql)) {
                for (int i = 0; i < values.length; i++) statement.setObject(i + 1, values[i]);
                List<Map<String, Object>> rows = new ArrayList<>();
                if (statement.execute()) read(statement.getResultSet(), rows);
                return rows;
            }
        });
    }

    private static void read(ResultSet found, List<Map<String, Object>> rows) throws SQLException {
        var columns = found.getMetaData();
        while (found.next()) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (int i = 1; i <= columns.getColumnCount(); i++) row.put(columns.getColumnLabel(i), found.getObject(i));
            rows.add(row);
        }
    }

    private Database() {}
}
