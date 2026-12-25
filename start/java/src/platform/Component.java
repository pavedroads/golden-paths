package platform;

/** What the platform can start. `start` comes back as soon as the component is ready, or ends the program when it is a job. */
public interface Component {
    void start() throws Exception;
}
