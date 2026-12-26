# platform-archetypes

The archetypes of Paved Roads: what new apps are made from. The three golden paths lie here too, with a promise each. What it promises, and how far it is: [the spec](openspec/changes/pave-the-paths/proposal.md), and [what is done and what is not](openspec/changes/pave-the-paths/tasks.md).

**An archetype** is what a new app of one type is made from: its starter code, with tests, and the type behind it. You say `api`, `web`, `worker` or `job`, and get an app that runs, in a repository of its own. From that one word our clusters know how to run it.

**A golden path** is the ready-made, safe way to do a task: start an app, ship a change, connect a partner. Each one says what it promises, how to undo it, and how it fails.

| Folder | What is in it | Who reads it |
|---|---|---|
| `paths/` | the three paths: what each one asks, promises, and how it is undone. `walk.ts` walks one and holds it against its promise | every team |
| `start/` | the first files of an app, in Node 26 and in Java 25: a repository with a component that runs, a test for each scenario, and `src/platform/`, the short code that speaks with the platform | whoever runs `pave app create` |
| `types/` | what stands behind the words `api`, `web`, `worker`, `job`, `custom`, `database`, `topic` and `files` of an `app.yaml`, one file for each version | the cell maker of Pave |
| `versions.yaml` | which version of each type an app gets. It follows the shared build that its `ci.yml` names | Pave |
| `practice/` | three small apps that we practise on: `practice-app` misbehaves when a setting says so, `practice-caller` calls it all day, `practice-partner` plays another company | whoever tries the clusters |
| `practice/shoppers/` | plays the customers of three invented cafés, with one payment a second at most: [how to use it](practice/shoppers/) | whoever wants a release to see real calls |
| `practice/together/` | all five apps of the demo on one laptop, with one command and without a cluster: [try it](practice/together/) | whoever wants to see them, or changes something between two of them |

## Try it

You need Node 26. This makes an app, runs its tests and starts it. No cluster is needed.

```sh
npm ci
node start/make.js /tmp/refunds name=refunds owner=checkout "purpose=Gives a customer their money back" tier=critical data=confidential type=api language=node
cd /tmp/refunds && npm ci && npm test
PORT=8080 node src/main.ts api
```

The `README.md` in the new folder has a first change for you. It takes ten minutes. With `language=java` you need Java 25 and Maven, and the command is `mvn verify`.

**Our own tests:** `npm ci && npm test`, with Docker. They play every scene twice, once in each language, against a real PostgreSQL and a real NATS. Without Java 25 and Maven on your computer, the Java half is skipped, and says so. The tests of `practice/together/` start five apps and take minutes, so they have [a command of their own](practice/together/README.md#the-tests).

**Walk a path:** `node paths/walk.ts start-an-app practice-2027-01 --plan`. It types what a person would type, with the command `pave`, and only for names that begin with `practice-`. It needs [`pave`](https://github.com/pavedroads/platform-cli/blob/main/docs/install.md) and a sign-in to a platform that runs. Without them it says BROKEN, and why.

**Not there yet:** a run that walks the three paths each night. A page in Java, and MCP for agents in the starter code. A build for `custom`: the type is here, and the shared build refuses it. And no app in Java has run in the clusters yet.

**Practice by hand.** `practice/cells/` holds cell files for the first proof. Put in the digest of your own image. Then change `VERSION` for the next version, or add `FAIL: 4` and see how it goes back.

## How it is released

One version for all of it. A person brought out the first one by hand. Every later one is made by Pave, from `main`, after a yes. Each version of the shared build (`platform-workflows`) that apps use has a line in `versions.yaml`, and that line says which types belong to it. An app moves when its team takes the new line in its `ci.yml`, and not before. The clusters read `types/` and `versions.yaml` from `main`. We never change a published file. A correction gets a new file with the next version number, and a new line in `versions.yaml`. A test compares every file and every line that is there with `main`.

**Start with the spec.** [Why and what](openspec/changes/pave-the-paths/proposal.md), [how](openspec/changes/pave-the-paths/design.md), [what is done and what is not](openspec/changes/pave-the-paths/tasks.md). It was written first, and it is what we build against.

This repository belongs to Platform. It is one of several that make up [Paved Roads](https://github.com/pavedroads), a small and complete example of a developer platform. Licence: [MIT](LICENSE).
