package platform;

/** The other side gave no answer, or said that it can't work right now. Asking again later may help. A no is something else: that is an answer. */
public class NoAnswer extends Exception {
    NoAnswer(String message) {
        super(message);
    }
}
