package platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** What src/platform/ promises to the rest of the app. */
class PlatformTest {
    private static final JsonMapper JSON = new JsonMapper();
    private static final KeyPair CLUSTER = pair(), STRANGER = pair();
    private static final long IN_AN_HOUR = System.currentTimeMillis() / 1000 + 3600;
    private static final String CELL = "dp-pavedroads-merchant-app-production-0a1b2c3d";

    @Test
    @DisplayName("a line hides every field that could be about a person")
    void hides() {
        var out = System.out;
        var seen = new ByteArrayOutputStream();
        System.setOut(new PrintStream(seen, true, StandardCharsets.UTF_8));
        try {
            Lines.print("paid", "count", 1, "customer", "an invented name", "account", "00-00-00");
        } finally {
            System.setOut(out);
        }
        JsonNode line = JSON.readTree(seen.toString(StandardCharsets.UTF_8));
        assertEquals(1, line.path("count").asInt());
        assertEquals(2, line.path("hidden").asInt());
        assertFalse(line.toString().contains("invented"));
    }

    @Test
    @DisplayName("a setting that is missing stops the program and says where to write it")
    void missing() {
        assertTrue(assertThrows(IllegalStateException.class, () -> Settings.setting("NOBODY_WROTE_THIS")).getMessage().contains("NOBODY_WROTE_THIS is missing. Write it in app.yaml"));
    }

    @Test
    @DisplayName("each step in tables/ suits the version before it")
    void steps() throws Exception {
        try (var files = Files.list(Path.of("tables"))) {
            for (Path step : files.filter(file -> file.getFileName().toString().matches("\\d{4}-.+\\.sql")).toList()) {
                String sql = Files.readString(step);
                if (sql.matches("(?s)-- Nobody uses this since v\\d+\\.\\d+\\.\\d+.*")) continue;          // a person looked, and says so in the first line
                assertNull(breaks(sql), step + " breaks the version before, which still runs beside this one. Add first, and take away one release later. Then the first line is: -- Nobody uses this since v1.4.0");
            }
        }
    }

    /** The first statement that the version before may trip over. It reads the words and knows nothing about the code: tables/README.md says what it can't see. */
    private static String breaks(String sql) {
        String plain = sql.replaceAll("(?m)--.*$|/\\*[\\s\\S]*?\\*/", " ").replaceAll("'(?:[^']|'')*'", "''").toLowerCase().replaceAll("\\s+", " ");
        while (Pattern.compile("\\([^()]*\\)").matcher(plain).find()) plain = plain.replaceAll("\\([^()]*\\)", " ");
        var made = Pattern.compile("create table (?:if not exists )?([\\w.\"]+)").matcher(plain).results().map(found -> found.group(1)).toList();
        return Stream.of(plain.split(";")).map(String::strip).filter(statement -> {
            var table = Pattern.compile("^alter table (?:if exists )?(?:only )?([\\w.\"]+)|^create unique index .*?\\bon (?:only )?([\\w.\"]+)").matcher(statement);
            String altered = null, indexed = null;
            if (table.find()) {
                altered = table.group(1);
                indexed = table.group(2);
            }
            if (made.contains(altered == null ? String.valueOf(indexed) : altered)) return false;          // nobody uses it yet
            if (altered == null) return says(statement, "^(truncate|create unique index)\\b|^drop (?!index|function|trigger|policy)|^alter .*\\brename\\b");
            return Stream.of(statement.replaceFirst("^alter table (if exists )?(only )?\\S+ ", "").split(",")).map(String::strip).anyMatch(part ->
                says(part, "^(rename|drop (?!constraint)|alter .*( type |set not null)|add (constraint|unique|primary|foreign|check|exclude))") || (says(part, "^add .*not null") && !says(part + " ", " (default|generated) ")));
        }).findFirst().orElse(null);
    }

    private static boolean says(String text, String words) {
        return Pattern.compile(words).matcher(text).find();
    }

    @Test
    @DisplayName("the check of the steps sees what the version before would trip over")
    void seesWhatBreaks() {
        for (String bad : List.of(
            "drop table work",
            "alter table work drop at",
            "ALTER TABLE work DROP COLUMN IF EXISTS at",
            "alter table work add column by text not null",
            "alter table work add a text default 1, add b numeric(10, 2) not null",
            "alter table work alter id type bigint",
            "alter table work alter column id set data type bigint",
            "alter table work alter id set not null",
            "alter table work rename id to number",
            "alter table work add unique (id)",
            "truncate work",
            "create unique index one on work (id)",
            "drop schema public cascade",
            "create table new (id text); drop view old",
            "alter type state rename value 1 to 2"
        )) assertNotNull(breaks("-- a step\n" + bad + ";"), bad);
        for (String good : List.of(
            "create table new (id text primary key, at timestamptz not null); alter table new add unique (id); create unique index two on new (id)",
            "alter table work add column by text not null default 'drop table'",
            "alter table work add column by text",
            "alter table work alter by drop not null",
            "alter table work drop constraint one",
            "create index two on work (id)",
            "revoke update, delete, truncate on payments from current_user",
            "-- drop table work"
        )) assertNull(breaks(good + ";"), good);
    }

    @Test
    @DisplayName("a good pass gives the name of the calling app, and no pass gives public")
    void goodPass() throws Exception {
        assertEquals("merchant-app", callerOf(pass("starter-app", IN_AN_HOUR, CELL, "merchant-app.web", CLUSTER)));
        assertEquals("merchant-app", callerOf(pass("starter-app", IN_AN_HOUR, CELL, "merchant-app-pr-41.web.next", CLUSTER)));
        assertEquals("public", callerOf(null));
    }

    @Test
    @DisplayName("a pass for another app, an old one, one from a stranger and nonsense are refused")
    void badPasses() throws Exception {
        for (String bad : List.of(
            pass("another-app", IN_AN_HOUR, CELL, "merchant-app.web", CLUSTER), pass("starter-app", IN_AN_HOUR - 7200, CELL, "merchant-app.web", CLUSTER),
            pass("starter-app", IN_AN_HOUR, CELL, "merchant-app.web", STRANGER), pass("starter-app", IN_AN_HOUR, "kube-system", "merchant-app.web", CLUSTER), "Bearer nonsense"
        )) assertEquals(401, assertThrows(Refused.class, () -> callerOf(bad)).status);
        String good = pass("starter-app", IN_AN_HOUR, CELL, "merchant-app.web", CLUSTER);
        assertEquals(401, assertThrows(Refused.class, () -> Callers.callerOf(good, "")).status, "without the keys of the cluster");
    }

    @Test
    @DisplayName("an agent from outside gets in with a key that the app knows, and with no other")
    void agents() throws Exception {
        Callers.AgentOf agentOf = key -> key.equals("a-key-of-ours") ? "biz-1" : null;
        JsonNode agents = open("{\"agents\": [\"read\"]}"), everybody = open("{\"public\": [\"read\"]}");
        assertEquals(new Callers.Who("agents", null, "biz-1"), Callers.whoCalls("Bearer a-key-of-ours", null, agentOf, keys(), agents));
        assertEquals(401, assertThrows(Refused.class, () -> Callers.whoCalls("Bearer anything", null, agentOf, keys(), agents)).status);
        assertEquals(401, assertThrows(Refused.class, () -> Callers.whoCalls("Bearer a-key-of-ours", null, agentOf, keys(), everybody)).status);
        assertEquals("public", Callers.whoCalls(null, null, agentOf, keys(), agents).caller());
        assertTrue(Callers.openByMistake(null, agents).contains("nobody looks at their keys"));
        assertNull(Callers.openByMistake(agentOf, agents));
    }

    @Test
    @DisplayName("a person of ours comes in through the sign-in, and does what every group in app.yaml may do")
    void people() throws Exception {
        JsonNode open = open("{\"team/settlement\": [\"read\", \"pay\"], \"staff\": [\"read\"]}");
        assertEquals(new Callers.Who("staff", "invented.person", null), Callers.whoCalls(null, "invented.person", null, keys(), open));
        assertEquals("public", Callers.whoCalls(null, "invented.person", null, keys(), open("{\"public\": [\"read\"]}")).caller(), "where nobody of ours is let in, the header says nothing");
        Callers.mayDo("staff", "read", open);
        assertEquals(403, assertThrows(Refused.class, () -> Callers.mayDo("staff", "pay", open)).status);
        assertTrue(Callers.openByMistake(null, open("{\"staff\": [\"read\"], \"merchant-app\": [\"read\"]}")).contains("to our own people and to apps"));
    }

    @Test
    @DisplayName("a caller does only what stands behind its name in app.yaml")
    void actions() {
        JsonNode open = open("{\"some-app\": [\"ask\"]}");
        Callers.mayDo("some-app", "ask", open);
        Refused no = assertThrows(Refused.class, () -> Callers.mayDo("some-app", "read", open));
        assertEquals(403, no.status);
        assertTrue(no.getMessage().contains("openTo: {some-app: [read]}"));
        assertThrows(Refused.class, () -> Callers.mayDo("another-app", "ask", open));
        String without = assertThrows(Refused.class, () -> Callers.mayDo("public", "ask", open("{}"))).getMessage();
        assertTrue(without.contains("came without a pass") && !without.contains("openTo"));
        Callers.mayDo("starter-app", "anything", open("{}"));          // another component of this app
    }

    private static String callerOf(String pass) {
        return Callers.callerOf(pass, keys());
    }

    private static JsonNode open(String openTo) {
        return JSON.readTree(openTo);
    }

    /** A pass as the cluster signs it. */
    private static String pass(String audience, long end, String cell, String account, KeyPair key) throws Exception {
        String text = letters(JSON.writeValueAsBytes(Map.of("alg", "RS256", "kid", "one"))) + "." + letters(JSON.writeValueAsBytes(Map.of(
            "aud", List.of(audience), "exp", end, "kubernetes.io", Map.of("namespace", cell, "serviceaccount", Map.of("name", account)))));
        Signature seal = Signature.getInstance("SHA256withRSA");
        seal.initSign(key.getPrivate());
        seal.update(text.getBytes(StandardCharsets.US_ASCII));
        return "Bearer " + text + "." + letters(seal.sign());
    }

    private static String keys() {
        var key = (RSAPublicKey) CLUSTER.getPublic();
        return JSON.writeValueAsString(Map.of("keys", List.of(Map.of("kid", "one", "kty", "RSA", "n", letters(key.getModulus().toByteArray()), "e", letters(key.getPublicExponent().toByteArray())))));
    }

    private static String letters(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static KeyPair pair() {
        try {
            var maker = KeyPairGenerator.getInstance("RSA");
            maker.initialize(2048);
            return maker.generateKeyPair();
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }
}
