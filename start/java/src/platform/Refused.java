package platform;

/** A call that we refuse. The caller gets the number, the text, and a page that helps. Write for a person: what happened, what to do now. */
public class Refused extends RuntimeException {
    final int status;
    final String page;

    public Refused(int status, String message) {
        this(status, message, "https://github.com/pavedroads/product-starter-type-starter-app#readme");
    }

    public Refused(int status, String message, String page) {
        super(message);
        this.status = status;
        this.page = page;
    }
}
