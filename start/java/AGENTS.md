# For agents that work on starter-app

- What the app must do stands in `openspec/`. A change begins there: a requirement with a scenario, then a test with the name of that scenario, then the code.
- `mvn verify`. All tests have to pass before you open a pull request. A test must be able to fail: see it fail once.
- `src/Main.java` starts one component by its name. The component `payout-file` is the class `src/app/PayoutFile.java`. `src/platform/` speaks with the platform: use it, and change it only when the task says so.
- `app.yaml` says who may call the app, whom it calls, and what it keeps. Propose a change there in the pull request and say why. A person decides.
- Leave alone: `.github/`, the first line of the `Dockerfile`, and each step in `tables/` that is already on `main`.
- Never write a real name, an account or a secret into code, tests or lines. `print` drops every field that is not on its list. Don't widen the list on your own.
- No new package without a good reason in the pull request. Versions are exact.
- Write short sentences and plain words. Say app, component, alarm.
