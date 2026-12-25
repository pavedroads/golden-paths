# How to run starter-app

## On your laptop

| Command | What it does |
|---|---|
| `npm ci` | Fetches the packages, exactly as they stand in `package-lock.json` |
| `npm test` | Checks the types and runs every test. It takes seconds and needs nothing else |
| `npm run build` | Puts everything the image needs into `build/` |
| `pave app run` | Starts the app with a small database of its own and made-up secrets |
| `pave app check` | The same checks as on a pull request, and a plan of what would change |

## In our environments

A merge into `main` runs in development by itself, and then in staging. For production somebody asks, and an approver says yes: `pave release promote starter-app`.

| What you want to know | Where |
|---|---|
| Does it run, and which version? | `pave app status starter-app` |
| What does it print? | `pave app logs starter-app` |
| Everything on one page | `pave app open starter-app` |

## How it starts and stops

The platform starts the image with the name of a component from `app.yaml`. The program makes the tables that are missing, answers `/health`, and prints `ready`. When it has to stop, it takes nothing new, finishes what it began, and ends.

Settings and secrets stand in `app.yaml`. The program reads them with `setting('NAME')`.
