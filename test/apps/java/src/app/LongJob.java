package app;

import platform.Component;
import platform.Run;

public class LongJob implements Component {
    @Override
    public void start() throws Exception {
        Run.once(() -> Thread.sleep(60_000));
    }
}
