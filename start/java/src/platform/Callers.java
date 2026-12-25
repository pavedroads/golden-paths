package platform;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;
import java.util.List;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who calls, and may they do this? The wall around the app lets only those in that stand under `openTo` in app.yaml.
 * Here we see which of them it is, and look at the actions behind its name.
 */
public final class Callers {
    private static final JsonMapper JSON = new JsonMapper();

    /** Looks at the key of an agent from outside, and gives back who it is. For a key that is not ours it gives back null. */
    public interface AgentOf { Object of(String key) throws Exception; }

    /**
     * @param caller the calling app, `staff`, `agents`, `public`, or partner/<name>
     * @param person for `staff`: the name of the person who is signed in
     * @param agent  for `agents`: what your AgentOf gave back
     */
    record Who(String caller, String person, Object agent) {}

    /** Who stands at the front door. A pass proves an app, a key an agent. The company sign-in in front of us writes down who is there. */
    static Who whoCalls(String authorization, String person, AgentOf agentOf, String keys, JsonNode openTo) throws Exception {
        if (authorization != null && openTo.has("agents")) {
            Object agent = agentOf == null ? null : agentOf.of(authorization.replace("Bearer ", ""));
            if (agent != null) return new Who("agents", null, agent);
            if (authorization.split("\\.").length < 3) throw new Refused(401, "This key is not good for " + App.NAME + ". Please look whether all of it is there, or ask " + App.OWNER + " for a new one.");
        }
        if (authorization == null && person != null && !groups(openTo).isEmpty()) return new Who("staff", person, null);
        return new Who(callerOf(authorization, keys), null, null);
    }

    /** What app.yaml opens although this program could not tell who comes in. Then it does not start. */
    static String openByMistake(AgentOf agentOf, JsonNode openTo) {
        if (openTo.has("agents") && agentOf == null) return "app.yaml opens this component to agents, and nobody looks at their keys. Write: Serve.serve(routes, key -> ...)";
        if (!groups(openTo).isEmpty() && openTo.propertyNames().stream().anyMatch(name -> !name.contains("/") && !List.of("public", "staff").contains(name)))
            return "app.yaml opens this component to our own people and to apps. An app could say that it is a person, so give each of them a component";
        return null;
    }

    private static List<String> groups(JsonNode openTo) {
        return openTo.propertyNames().stream().filter(name -> name.equals("staff") || name.startsWith("team/")).toList();
    }

    /** The name of the calling app, from the pass that the cluster signed for it. Without a pass: public. */
    static String callerOf(String authorization, String keys) {
        if (authorization == null) return "public";
        String[] parts = authorization.replace("Bearer ", "").split("\\.");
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
        if (caller.equals(App.NAME)) return;          // another component of this app, which says so under `uses`
        // The sign-in says who a person is, and not in which team. So they may do what every group of ours in app.yaml may do.
        List<String> who = caller.equals("staff") ? groups(openTo) : List.of(caller);
        if (!who.isEmpty() && who.stream().allMatch(name -> openTo.path(name).valueStream().anyMatch(one -> one.asString().equals(action)))) return;
        if (caller.equals("public")) throw new Refused(403, "This call came without a pass, so %s does not know who wants to \"%s\". An app of ours sends what stands in its file /run/passes/%s with each call.".formatted(App.NAME, action, App.NAME));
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
