# shoppers

Plays the customers of three invented cafés. They pay, the owners look at their money, and sometimes a coffee was cold and the money goes back.

It is for whoever brings a new version to people: a release watches the calls that come in, and without customers there are none. It is also for whoever tries the apps on a laptop.

## How to use it

You need Node 26, and nothing else.

```sh
node shoppers.ts --at <address> --minutes 15
```

`<address>` is where merchant-app answers, such as `http://merchant-app.production.pavedroads.localhost:7080`. Ctrl+C stops it earlier. Each minute it says how many calls were answered so far, and at the end in one line how it went. After a minute with [all five apps on a laptop](../together/):

> 60 payments and 2 refunds in 60 seconds. merchant-app.staging.pavedroads.localhost:33757: 71 sent, 71 answered, 0 failed. payments.staging.pavedroads.localhost:33757: 60 sent, 60 answered, 0 failed.

**It never plays more than one payment a second.** The clusters of the demo are one small machine, and three cafés have no more customers than that. It refuses a higher `--rate`.

| Option | What it says | If you say nothing |
|---|---|---|
| `--at` | The address of merchant-app. Where to pay stands on its page | it does not start |
| `--minutes` | How long it plays | 10 |
| `--rate` | Payments in a second, at most 1 | 1 |
| `--press-again` | How many of those who give money back press the button a second time | 0.2, which is every fifth |

## What it does

- It comes from outside, as everybody does: it uses the same pages and forms as a browser.
- Each run signs up three cafés with `(invented)` in their names.
- One card of twelve is declined, and one of twenty is slow. After each payment the owner opens a page.
- One payment of thirty goes back. Every seventh of these ends in 13 pence, and the bank of that card says no.
- **It never sends a call again because it failed.** A call that fails is what you want to see. Failed means that no answer came within 20 seconds, or a number from 500 on. A card that is declined is an answer.
- Whoever presses twice does so one second after the first answer, and both presses count.

## Its tests

`npm test` plays against a small shop on your own computer, in a few seconds. The tests of the whole repository run them too.
