package platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
        var breaks = Pattern.compile("\\b(drop\\s+(table|column|view)|rename|set\\s+not\\s+null|alter\\s+column\\s+\\w+\\s+(set\\s+data\\s+)?type)\\b", Pattern.CASE_INSENSITIVE);
        try (var files = Files.list(Path.of("tables"))) {
            for (Path step : files.filter(file -> file.getFileName().toString().matches("\\d{4}-.+\\.sql")).toList()) {
                String sql = Files.readString(step);
                if (sql.matches("(?s)-- Nobody uses this since v\\d+\\.\\d+\\.\\d+.*")) continue;          // a person looked, and says so in the first line
                assertFalse(breaks.matcher(sql).find(), step + " takes away something that the version before still uses. Add first, and take away one release later. Then the first line is: -- Nobody uses this since v1.4.0");
            }
        }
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
        assertEquals(401, assertThrows(Refused.class, () -> Callers.callerOf(good, "", open("{}"))).status, "without the keys of the cluster");
    }

    @Test
    @DisplayName("an agent from outside has a key and no pass, and is only let in where app.yaml says agents")
    void agents() {
        assertEquals("agents", Callers.callerOf("Bearer a-key-of-ours", keys(), open("{\"agents\": [\"read\"]}")));
        assertEquals(401, assertThrows(Refused.class, () -> Callers.callerOf("Bearer a-key-of-ours", keys(), open("{\"public\": [\"read\"]}"))).status);
    }

    @Test
    @DisplayName("a caller does only what stands behind its name in app.yaml")
    void actions() {
        JsonNode open = open("{\"merchant-app\": [\"ask\"]}");
        Callers.mayDo("merchant-app", "ask", open);
        Refused no = assertThrows(Refused.class, () -> Callers.mayDo("merchant-app", "read", open));
        assertEquals(403, no.status);
        assertTrue(no.getMessage().contains("openTo: {merchant-app: [read]}"));
        assertThrows(Refused.class, () -> Callers.mayDo("payouts", "ask", open));
        assertThrows(Refused.class, () -> Callers.mayDo("public", "ask", open("{}")));
    }

    private static String callerOf(String pass) {
        return Callers.callerOf(pass, keys(), open("{}"));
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
