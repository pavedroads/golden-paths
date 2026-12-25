# What speaks with the platform

This code is yours. Read it, use it, change it when you have to. Newer starter code never touches it.

| File | You use it for |
|---|---|
| `serve.ts` | Answering calls, for apps, people and partners. `/health`, `/ready` and a clean stop come with it |
| `callers.ts` | Who calls, and what may they do. `throw new Refused(422, 'What happened, and what to do now.')` |
| `keys.ts` | `answerOnce`: a call that comes twice does its work once |
| `calls.ts` | `call`: asking another app or a partner |
| `database.ts` | `query`, `together`, `once`, and the steps in `tables/` |
| `outbox.ts` | `sendLater`: a message that must not get lost |
| `topic.ts` | `work`: taking messages. `publish`: sending one that may get lost |
| `job.ts` | `run`: a job that ends well, or says that it did not |
| `page.ts` | `html`: values in a page, made harmless |
| `settings.ts` | `setting`: a setting or a secret from `app.yaml` |
| `lines.ts` | `print`: one line for what happened. A field that is not on its list is hidden. The text of an error is hidden too, so give yours a `code` that helps at night |
| `traces.ts` | `trace`: how long a piece of work took |
| `stop.ts` | `beforeStop`: what has to end well before the program does |
| `app.ts` | What `app.yaml` says |
| `tables.sql` | The four small tables behind `steps`, `once`, `answerOnce` and `sendLater` |
