package platform;

import java.time.Duration;
import java.util.Deque;
import java.util.concurrent.ConcurrentLinkedDeque;

/** Ends the program without leaving anything half done. The platform asks with SIGTERM. After that a worker has 60 seconds, and everybody else 35. */
public final class Stop {
    private static final Deque<Runnable> TASKS = new ConcurrentLinkedDeque<>();
    private static volatile int code = 0;

    static {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            long end = System.currentTimeMillis() + (App.mine("type").asString("").equals("worker") ? 50_000 : 28_000);
            for (Runnable task : TASKS) run(task, Duration.ofMillis(Math.max(end - System.currentTimeMillis(), 1000)));
            System.out.flush();
            Runtime.getRuntime().halt(code);        // Java itself would say 143 after a SIGTERM, although all went well
        }));
    }

    /** A database or a topic that is away does not hold us up: each task has its time, and then the next one has its turn. */
    private static void run(Runnable task, Duration within) {
        Thread running = Thread.ofVirtual().start(() -> {
            try {
                task.run();
            } catch (Throwable error) {
                Lines.printError("did not end well", error, "level", "warning");
            }
        });
        try {
            if (!running.join(within)) Lines.print("did not end well", "level", "warning");
        } catch (InterruptedException asked) {
            Thread.currentThread().interrupt();
        }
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
