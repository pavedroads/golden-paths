# starter-app

Purpose of the app

It belongs to the team starter-team. What it uses stands in [app.yaml](app.yaml), and what it promises stands in [openspec/](openspec/).

## Try it

You need Node 26. The last command also needs Docker and [`pave`](https://github.com/pavedroads/platform-pave/blob/main/docs/install.md).

```sh
npm ci
npm test
pave app run
```

The last command starts the app on your laptop, with a small database and a topic of its own.

## Your first change

Let the app note who asked. It takes ten minutes, and you see every part once.

1. **Say what you want.** Add this to `openspec/specs/worker/spec.md`:

   ```md
   ### Requirement: It notes which app asked

   It SHALL keep the name of the app that asked, beside the work.

   #### Scenario: Yuki looks who asked

   - **WHEN** a message says `by: merchant-app`
   - **THEN** the row of that work says it too
   ```
2. **Write the step for the table** in `tables/0002-work-has-an-app.sql`. The version before still runs beside it, so it only adds:

   ```sql
   alter table work add column asked_by text;
   ```
3. **Write the test**, with the name of the scenario, in `tests/worker.test.ts`. It fails until the code in `src/worker.ts` takes `by` and writes it:

   ```ts
   test('Yuki looks who asked', async () => {
     await take({ id: 'two', by: 'merchant-app' }, 'key-2')
     assert.deepEqual(await query('select asked_by from work where id = $1', ['two']), [{ asked_by: 'merchant-app' }])
   })
   ```
4. **Send it.** Make a branch, push it, and open a pull request. Its page shows whether the step suits the version before.

## What next

| You want | Do this |
|---|---|
| Somebody has to send the messages | A component with `uses: [asked]`, then `sendLater(query, 'asked', id, { id })` beside the row it is about |
| Ask another app or a partner | `calls: [payments]` in `app.yaml`, then `call('payments', 'POST /holds', { key })`. While it gives no answer, the message waits. When it says 500, the message has failed and comes again later |
| Know what went wrong | A message that failed five times is put aside, and stands on the morning list of your team |
| Take from a second topic | One worker takes from one topic. `pave app add mailer --type worker` makes another. Two workers on one topic each get every message |
| Do work at night | `pave app add tidy --type job` |

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). What speaks with the platform: [src/platform/](src/platform/).
