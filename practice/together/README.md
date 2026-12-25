# together

Starts the five apps of Paved Roads on one laptop, as if it were one of our environments: `ledger`, `payments`, `refunds`, `payouts` and `merchant-app`, each component in a container of its own. The company is invented, and so are its businesses, cards and partners.

It is for whoever wants to see the apps without a cluster, and for whoever changes something that lies between two of them and wants to know today whether the books still match.

## Try it

You need Node 26, Docker 26 or newer with Compose, and about 600 MB of free memory. We tried it on Linux only. In this folder:

```sh
npm run up
```

It fetches the five apps from GitHub, as they stand on `main` ([ledger](https://github.com/pavedroads/app-api-ledger), [payments](https://github.com/pavedroads/app-api-payments), [refunds](https://github.com/pavedroads/app-api-refunds), [payouts](https://github.com/pavedroads/app-api-payouts), [merchant-app](https://github.com/pavedroads/app-web-merchant-app)), builds them, and prints the addresses that are open to the outside. The first time it also fetches the images of the databases, about 2 GB on your disk. After that a start takes less than a minute.

Open the address of merchant-app, sign a café up with a number such as `INV-00001`, open its till, and pay with a pretend card. Then:

| Command | What it does |
|---|---|
| `node ../shoppers/shoppers.ts --at <address of merchant-app> --minutes 15` | Lets [customers](../shoppers/) come |
| `node together.ts run payouts/payout-file` | Pays every café out, as the clock does at half past two |
| `node together.ts run ledger/daily-check` | Says in one sentence whether the books match, as at six in the morning |
| `docker logs together-payments-api` | Shows what one component says |
| `npm run down` | Takes everything away: containers, network, data and the images of the apps. Those of the databases stay for the next start |

## With your own copy of an app

An app that you change just now, or that is not ready on `main` yet: put your copy into a folder, and say where that folder is. What you call the copy does not matter, because its `app.yaml` says which app it is.

```sh
git clone --branch <branch> https://github.com/pavedroads/app-api-refunds ~/mine/app-api-refunds
APPS=~/mine npm run up
```

What lies in that folder is taken from there, and every other app from `main`. It prints which is which. Two copies of one app are one too many: then nothing starts, and it names both.

If an app has only its starter code on `main`, `npm run up` names it and starts nothing, because the others can't work without it. The code is then in an open pull request of that app: clone its branch, as above.

The fetched apps lie in `apps/`, which Git ignores. Each start fills it anew, so don't work in there.

| Setting | What for |
|---|---|
| `APPS=<folder>` | Your own copies of the apps, as above |
| `CLUSTERS=<folder>`, `GUARDRAILS=<folder>` | Your own clones of these two, for the partners |
| `COPIES=2` | Two copies of everything that answers or listens, as in production. That takes about 1 GB of memory |
| `TOGETHER=two` | A second set beside the first. Its containers begin with `together-two`. Say it for `down` too |

## What is real, and what is played

| Real | Played |
|---|---|
| The five apps: their code, their images, and a container without rights for each component | **The cluster.** One small program, [cluster/](cluster/), is the public door, gives each component a pass for the apps that it calls, and says who has which address |
| PostgreSQL, NATS and SeaweedFS, from the same images as in the clusters | **The three partners.** `outward` answers for the card processor, the bank and the identity check. It is the program that does so in the clusters too, fresh from `main` of [clusters](https://github.com/pavedroads/clusters), with the partner files of [guardrails](https://github.com/pavedroads/guardrails). So a word that Security did not allow is refused here too |
| The logins: one for each component, and it reaches only what its `app.yaml` names | **The sign-in of our own people.** The door says that Chloe Dubois is there, an invented person |
| How each app looks at who calls: the pass is signed, good for one app and one hour, and opens only what stands under `openTo` | **The clock.** You run the jobs yourself |

What else is different from a cluster:

- One PostgreSQL holds five databases, and one NATS every topic. In a cluster each app has its own.
- Each component runs once, if you don't say `COPIES=2`.
- There are no walls between the containers. An app gets the addresses that stand under its `calls`, and nothing stops it from trying another one.
- Passwords, secrets and the key behind the passes are made up at each start.

## The tests

```sh
npm test
```

They start everything anew three times and take about three minutes, so they are not part of `npm test` of the whole repository. That one only checks their types. Whoever changes something in this folder runs them by hand. `APPS` and the other settings work here too.

| Test | What happens |
|---|---|
| [A day in the life of Corner Café](tests/day.test.ts) | It signs up, takes payments (some declined, one slow), gives money back (once the bank of the customer says no), and is paid out |
| [The same day, and everything goes wrong](tests/storm.test.ts) | At least a thousand payments by twenty customers at a time, while each program, the databases and the topics are switched off once, and the partners fall silent. Then every message comes twice, and the payout job is switched off at its three worst moments and runs twice at once |
| [The apps keep their word](tests/contract.test.ts) | One app asks another one, with its real pass: what comes back, with which number the no comes, and who may not ask at all |

At the end of the day and of the storm, `daily-check` says that the bank has exactly what our book says. The tests do not take its word for it: [tests/books.ts](tests/books.ts) reads the books of payments, refunds, payouts, the ledger and the partners at their source, and compares them name by name and penny by penny.

## How it works

Nothing here says how the apps fit together, or where they lie. The [list of all our repositories](https://github.com/pavedroads/org/blob/main/repositories.yaml) says from which one each app comes. An app keeps its name for good, and its repository can get another one: then the list says both, and either is found. Everything else follows from the five files `app.yaml`, by the same rules as in the clusters: which component gets which address, setting, secret and login, and who may come in by which door. A line that is missing in an `app.yaml` is missing here too. [src/](src/) reads the five files, builds the images, and writes one file for Docker Compose. Which PostgreSQL, NATS and SeaweedFS it takes stands in our newest [types](../../types/).
