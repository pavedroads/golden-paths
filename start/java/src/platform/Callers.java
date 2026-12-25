package platform;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who calls, and may they do this? The wall around the app lets only those in that stand under `openTo` in app.yaml.
 * Here we see which of them it is, and look at the actions behind its name.
 */
public final class Callers {
    private static final JsonMapper JSON = new JsonMapper();

    /**
     * The name of the calling app, from the pass that the cluster signed for it. Without a pass: public.
     * An agent from outside shows a key of ours and no pass. Then this says `agents`, and the route has to look at the key.
     */
    static String callerOf(String authorization, String keys, JsonNode openTo) {
        if (authorization == null) return "public";
        String[] parts = authorization.replace("Bearer ", "").split("\\.");
        if (parts.length < 3 && openTo.has("agents")) return "agents";
        try {
            JsonNode pass = read(parts[1]), from = pass.path("kubernetes.io");
            // The account of a program is called refunds.api, and it lives in a cell of ours.
            if (signed(parts, keys) && from.path("namespace").asString().startsWith("dp-pavedroads-")
                && pass.path("exp").asLong() * 1000 > System.currentTimeMillis() && isForUs(pass.path("aud")))
                return from.path("serviceaccount").path("name").asString().split("\\.")[0].replaceFirst("-pr-\\d+$", "");
        } catch (Exception noPass) {
            // No pass at all, or we have no keys of the cluster. It gets the same answer as a wrong one.
        }
        throw new Refused(401, "This pass is not good for " + App.NAME + ". Read the file /run/passes/" + App.NAME + " again for each call: a pass ends after an hour.");
    }

    static void mayDo(String caller, String action, JsonNode openTo) {
        if (openTo.path(caller).valueStream().noneMatch(one -> one.asString().equals(action)))
            throw new Refused(403, "%s may not \"%s\" at %s. This line in the app.yaml of %s would open it, under %s: openTo: {%s: [%s]}".formatted(caller, action, App.NAME, App.NAME, App.component, caller, action));
    }

    private static boolean signed(String[] parts, String keys) throws Exception {
        String name = read(parts[0]).path("kid").asString();
        JsonNode key = JSON.readTree(keys).path("keys").valueStream().filter(one -> one.path("kid").asString().equals(name)).findFirst().orElseThrow();
        Signature seal = Signature.getInstance("SHA256withRSA");
        seal.initVerify(KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(number(key.path("n")), number(key.path("e")))));
        seal.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        return seal.verify(Base64.getUrlDecoder().decode(parts[2]));
    }

    private static boolean isForUs(JsonNode audience) {
        return audience.isString() ? audience.asString().equals(App.NAME) : audience.valueStream().anyMatch(one -> one.asString().equals(App.NAME));
    }

    private static JsonNode read(String part) {
        return JSON.readTree(Base64.getUrlDecoder().decode(part));
    }

    private static BigInteger number(JsonNode part) {
        return new BigInteger(1, Base64.getUrlDecoder().decode(part.asString()));
    }

    private Callers() {}
}
