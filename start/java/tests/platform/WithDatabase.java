package platform;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.extension.AfterAllCallback;
import org.junit.jupiter.api.extension.BeforeAllCallback;
import org.junit.jupiter.api.extension.ExtensionContext;

/** A small PostgreSQL for the tests of one class, with the tables of this app: @ExtendWith(WithDatabase.class) */
public final class WithDatabase implements BeforeAllCallback, AfterAllCallback {
    private EmbeddedPostgres server;

    @Override
    public void beforeAll(ExtensionContext context) throws Exception {
        server = EmbeddedPostgres.start();
        System.setProperty("DB_URL", "postgresql://postgres:none@127.0.0.1:" + server.getPort() + "/postgres");
        Database.makeTables();
    }

    @Override
    public void afterAll(ExtensionContext context) throws Exception {
        Database.close();
        System.clearProperty("DB_URL");
        server.close();
    }
}
