package platform;

/** Runs a job once and ends the program. The number at the end tells the platform whether it went well. */
public final class Run {
    public interface Work { void go() throws Exception; }

    public static void once(Work work) throws Exception {
        long start = System.currentTimeMillis();
        Stop.endsWith(1);          // whoever stops us half way gets a failed run, and not a good one
        Lines.print("started");
        Traces.trace(App.component, Traces.Kind.INSIDE, null, () -> {
            work.go();
            return null;
        });
        Lines.print("ended", "ms", System.currentTimeMillis() - start);
        Stop.now(0);
    }

    private Run() {}
}
