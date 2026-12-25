package platform;

/** Reads what stands under `settings` and `secrets` in app.yaml. The platform hands both over as words of the environment. */
public final class Settings {
    /** setting("REFUND_WINDOW_DAYS"). The program does not start without it, so nobody finds out at night. */
    public static String setting(String name) {
        String value = System.getenv(name);
        if (value == null) value = System.getProperty(name);          // tests
        if (value == null) throw new IllegalStateException(name + " is missing. Write it in app.yaml under \"settings\", or under \"secrets\" and then run: pave secret set");
        return value;
    }

    public static String settingOr(String name, String other) {
        return has(name) ? setting(name) : other;
    }

    public static boolean has(String name) {
        return System.getenv(name) != null || System.getProperty(name) != null;
    }

    private Settings() {}
}
