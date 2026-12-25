package platform;

/** The other side gave no answer that we can use. Asking again later may help. A no is something else: that is an answer. */
public class NoAnswer extends Exception {
    final String called;
    final Integer code;          // what it said instead, such as 503

    NoAnswer(String message, String called, Integer code) {
        super(message);
        this.called = called;
        this.code = code;
    }

    /** It is there, and made a mistake with exactly this call. So it will probably make it again. */
    public boolean mistake() {
        return code != null && code != 502 && code != 503 && code != 504;
    }
}
