# What speaks with the platform

This code is yours. Read it, use it, change it when you have to. Newer starter code never touches it.

| File | You use it for |
|---|---|
| `Serve.java` | Answering calls, for apps, people and partners. `/health`, `/ready` and a clean stop come with it |
| `Callers.java`, `Refused.java` | Who calls, and what may they do. `throw new Refused(422, "What happened, and what to do now.")` |
| `Keys.java` | `answerOnce`: a call that comes twice does its work once |
| `Calls.java`, `NoAnswer.java` | `Calls.to(...)`: asking another app or a partner |
| `Database.java` | `query`, `together`, `once`, and the steps in `tables/` |
| `Outbox.java` | `sendLater`: a message that must not get lost |
| `Topic.java` | `work`: taking messages. `publish`: sending one that may get lost |
| `Run.java` | `Run.once`: a job that ends well, or says that it did not |
| `Settings.java` | `setting`: a setting or a secret from `app.yaml` |
| `Lines.java` | `print`: one line for what happened. A field that is not on its list is hidden, and so is the text of an error. The name of its class and its place in the code are not |
| `Traces.java` | `trace`: how long a piece of work took |
| `Stop.java` | `before`: what has to end well before the program does |
| `App.java`, `Component.java` | What `app.yaml` says, and what the platform can start |
| `tables.sql` | The four small tables behind `steps`, `once`, `answerOnce` and `sendLater` |
