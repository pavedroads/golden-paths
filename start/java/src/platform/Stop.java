package platform;

import java.util.Deque;
import java.util.concurrent.ConcurrentLinkedDeque;

/** Ends the program without leaving anything half done. The platform asks with SIGTERM, and then waits 45 seconds, for a worker 60. */
public final class Stop {
    private static final Deque<Runnable> TASKS = new ConcurrentLinkedDeque<>();
    private static volatile int code = 0;

    static {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            for (Runnable task : TASKS) task.run();
            System.out.flush();
            Runtime.getRuntime().halt(code);        // Java itself would say 143 after a SIGTERM, although all went well
        }));
    }

    /** What has to end well before the program does. The last one that was named goes first. */
    public static void before(Runnable task) {
        TASKS.addFirst(task);
    }

    /** With which number the program ends, when somebody else stops it. */
    static void endsWith(int number) {
        code = number;
    }

    public static void now(int number) {
        code = number;
        System.exit(number);
    }

    private Stop() {}
}
