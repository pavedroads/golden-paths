# starter-app

Purpose of the app

It belongs to the team starter-team. Who may call it stands in [app.yaml](app.yaml), and what it promises stands in [openspec/](openspec/).

## Try it

You need Node 26. The last command also needs Docker and [`pave`](https://github.com/pavedroads/platform-pave/blob/main/docs/install.md).

```sh
npm ci
npm test
pave app run
```

The last command starts the app on your laptop, and says where it answers.

## Your first change

Let the app greet somebody. It takes ten minutes, and you see every part once.

1. **Say what you want.** Add this to `openspec/specs/api/spec.md`:

   ```md
   ### Requirement: It greets

   `GET /hello/<name>` SHALL greet whoever is named.

   #### Scenario: Yuki says hello

   - **WHEN** somebody calls `GET /hello/Yuki`
   - **THEN** the answer is `Hello, Yuki`
   ```
2. **Write the test**, with the name of the scenario, in `tests/api.test.ts`:

   ```ts
   test('Yuki says hello', async t => {
     const { address } = await start(t, 'api')
     const answer = await fetch(`${address}/hello/Yuki`)
     assert.deepEqual(await answer.json(), { message: 'Hello, Yuki' })
   })
   ```
   `npm test` fails now. That is right.
3. **Write the code**: one more route in `src/api.ts`:

   ```ts
   'GET /hello/:name': { action: 'anybody', answer: ({ path }) => ({ body: { message: `Hello, ${path.name}` } }) },
   ```
4. **Send it.** Make a branch, push it, and open a pull request. Its page has the address of a preview.

## What next

| You want | Do this |
|---|---|
| Another app may call you | Give the route an action, such as `read`, and write `openTo: {merchant-app: [read]}` in `app.yaml` |
| Agents from outside may call you | A component of its own with `openTo: {agents: [read]}`, and `serve(routes, { ...FRONT, agentOf: key => ... })`. The function looks at the key and gives back whose it is. Without it the app does not start |
| Call another app | `calls: [payments]` in `app.yaml`, then `call('payments', 'GET /holds/r-17')` |
| Keep something | `pave app add db --type database`, a file in [tables/](tables/), then `query(...)` |
| A call that comes twice does its work once | `answer: call => answerOnce(call, async query => { ... })` |
| Do work later, or at night | `pave app add sender --type worker`, or `pave app add tidy --type job` |

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). What speaks with the platform: [src/platform/](src/platform/).
