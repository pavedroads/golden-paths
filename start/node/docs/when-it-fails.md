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
   | `message failed` | A message could not be worked through. It comes again, five times in all, and is then put aside | One message can wait. If all fail, look at what the worker calls |
   | `called payments: blocked` | `app.yaml` here or there does not allow this call | Nothing at night, unless it is new. Then go back |
   | Nothing at all | It may not be this app | `pave app list` shows what else is down |
3. **It is not this app?** Its page shows whom it calls. The team of that app is on call too.
4. **It goes on hurting somebody?** `pave app pause starter-app` stops it and keeps its data. One person is enough for that.

In the morning the team reads what you wrote, and adds a line to this table.
