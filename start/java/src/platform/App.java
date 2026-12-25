package platform;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/** What app.yaml says. The file lies in the image, so the program and the platform read the same words. */
public final class App {
    /** The folder with app.yaml and tables/: the repository on a laptop, /app in the image. */
    public static final Path HOME = home();
    private static final JsonNode FILE = new YAMLMapper().readTree(HOME.resolve("app.yaml").toFile());
    public static final String NAME = FILE.path("name").asString();
    public static final String OWNER = FILE.path("owner").asString();
    public static final String PURPOSE = FILE.path("purpose").asString();
    /** The one that runs in this program. Main sets it. */
    public static String component = "none";

    public static List<String> components() {
        return List.copyOf(FILE.path("components").propertyNames());
    }

    /** What stands at this component under a key, such as `openTo` or `uses`. */
    public static JsonNode mine(String key) {
        return FILE.path("components").path(component).path(key);
    }

    public static String typeOfResource(String name) {
        return FILE.path("resources").path(name).path("type").asString("");
    }

    /** payout-file is PayoutFile in Java, and PAYOUT_FILE in the environment. */
    public static String className(String name) {
        return Arrays.stream(name.split("-")).map(part -> part.substring(0, 1).toUpperCase() + part.substring(1)).collect(Collectors.joining());
    }

    public static String variable(String name) {
        return name.toUpperCase().replace('-', '_') + "_URL";
    }

    private static Path home() {
        try {
            Path place = Path.of(App.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            while (!Files.exists(place.resolve("app.yaml"))) place = place.getParent();
            return place;
        } catch (Exception error) {
            throw new IllegalStateException("There is no app.yaml beside this program.", error);
        }
    }

    private App() {}
}
