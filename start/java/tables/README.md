# Tables

One file for each step, in the order of the numbers: `0001-refunds.sql`, `0002-refunds-have-a-reason.sql`. When the app starts, it runs each new step once, before it takes calls. It does nothing here as long as `app.yaml` has no database.

- **A step that ran is never changed.** Write the next one.
- **Each step has to suit the version before it too.** Both versions run side by side during a release, and the older one may come back. So add first. Take away what nobody uses any more one release later.
- **A step is quick.** One that waits longer than ten seconds for a table stops, and the new version does not start. The old one goes on.
- **A table that may only grow**, such as a list of payments, gets this in its step: `revoke update, delete, truncate on payments from current_user;`. Then no mistake in the code can change a row.
- `test-data.sql` is for your laptop only. `pave app run` puts it into a new database. Invent every name in it.

A test in `tests/platform/PlatformTest.java` reads each step, and stops one that takes something away or asks for more than the version before gives: `drop`, `truncate`, `rename`, another type, `not null` without a default, `unique`. It reads the words only. It does not see an `update` that changes what the values mean, a trigger, or what the older code expects. So ask yourself with each step: what does the version before do with this?
