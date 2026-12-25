# When starter-app fails at 3 am

Nobody expects you to mend the code at night. Bring back what worked, then write down what you saw.

1. **Was there a release today?** `pave app status starter-app` says so. Then go back, that takes less than five minutes:

   ```sh
   pave release rollback starter-app --reason "what you saw"
   ```
2. **No release?** Look at the last lines: `pave app logs starter-app`.

   | You read | It means | Do this |
   |---|---|---|
   | `a call failed`, with `at` | A mistake in our code. `at` names the file and the line | Go back if it is new. Else leave it for the morning, if only a few calls fail |
   | `failed`, right after a start | The program can't start. `at` says where: a setting, a secret or the database | Compare `app.yaml` with the last version that ran |
   | `message failed`, or `message put aside` | A message could not be worked through. It comes again after 5 seconds, 30 seconds, 2 minutes and 10 minutes. After the fifth time it is put aside, and the others go on | One message can wait until the morning: "A message was put aside", below. If all fail, look at `at` and at what the worker calls |
   | `waits for an answer`, with `called` | The app or partner that stands there is away. The message waits, and nothing is lost | Look at the page of that app. A restart here does not help |
   | `waits for the database` | Our own database gives no answer. The work waits | `pave app status starter-app` shows it. After ten minutes call Platform |
   | `the outbox waits`, `waits for the topic` or `the topic does not answer` | The topic is away. What we want to send stands in our database, and goes out later | The same. Nothing is lost |
   | `a message can not go out` | It is too big for a topic. It stays in the table `outbox`, and the others go past it | Leave it for the morning |
   | `did not end well` | Something took too long when the program stopped. The platform starts the next one | Nothing, if the next one runs |
   | Nothing at all | It may not be this app | `pave app list` shows what else is down |
3. **It is not this app?** Its page shows whom it calls. The team of that app is on call too.
4. **It goes on hurting somebody?** `pave app pause starter-app` stops it and keeps its data. One person is enough for that.

**A message was put aside.** It is counted on the morning list of the team, and nothing sends it again by itself. No button does it yet either. So in the morning:

1. Mend why it failed, and release that.
2. Send it once more from the app that it came from. A statement in the next file of its `tables/` puts it into the table `outbox` again, with the same key, and the next version of that app runs the statement once. A second person reads it, like every change.
3. Nobody needs it any more? Then write down why.

In the morning the team reads what you wrote, and adds a line to this table.
