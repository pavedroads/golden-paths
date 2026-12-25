# starter-app

Purpose of the app

It belongs to the team starter-team. Who may open it stands in [app.yaml](app.yaml), and what it promises stands in [openspec/](openspec/).

## Try it

You need Node 26. The last command also needs Docker and [`pave`](https://github.com/pavedroads/platform-pave/blob/main/docs/install.md).

```sh
npm ci
npm test
pave app run
```

The last command starts the app on your laptop, and says where to open it.

## Your first change

Say on the first page when you are open. It takes ten minutes, and you see every part once.

1. **Say what you want.** Add this to `openspec/specs/web/spec.md`:

   ```md
   ### Requirement: It says when somebody answers

   The first page SHALL show the hours in which a person answers.

   #### Scenario: Yuki looks for the hours

   - **WHEN** somebody opens `/`
   - **THEN** the page shows `Open from 9 to 17`
   ```
2. **Write the test**, with the name of the scenario, in `tests/web.test.ts`:

   ```ts
   test('Yuki looks for the hours', async t => {
     const { address } = await start(t, 'web')
     assert.match(await (await fetch(address)).text(), /Open from 9 to 17/)
   })
   ```
   `npm test` fails now. That is right.
3. **Write the code**: one more line in the page in `src/web.ts`, below the purpose:

   ```html
   <p>Open from ${9} to ${17}</p>
   ```
4. **Send it.** Make a branch, push it, and open a pull request. Its page has the address of a preview.

## What next

| You want | Do this |
|---|---|
| Customers may open it | `openTo: [public]` in `app.yaml` |
| Only our own people | `openTo: [staff]`, or one team: `openTo: [team/settlement]`. They sign in before your page sees them |
| Ask another app | `calls: [payments]` in `app.yaml`, then `call('payments', 'GET /holds/r-17')` |
| Take a form | A route `POST /...`. `body` holds the fields. Answer with `status: 303` and a `location`. A name in it goes through `encodeURIComponent`: `/people/${encodeURIComponent(name)}` |
| Keep something | `pave app add db --type database`, a file in [tables/](tables/), then `query(...)` |

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). What speaks with the platform: [src/platform/](src/platform/).
