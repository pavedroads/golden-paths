package platform;

final class Wait {
    static void milliseconds(long time) {
        try {
            Thread.sleep(time);
        } catch (InterruptedException asked) {
            Thread.currentThread().interrupt();
        }
    }

    private Wait() {}
}
