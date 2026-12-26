# Proposal

## Why

A team with an idea waits for days, and then sets up what every other team has set up before. A golden path ends that: it is the ready-made, safe way to do a task, with a promise, a way back and a test. What nobody tests gets old, so every path is run every night.

## What Changes

- Five component types and three resource types. Each has a promise, safe defaults and a version of its own
- Starter code in Java and in Node for each type but `custom`, with an `openspec/` folder from the first day
- Three paths as files: start an app, ship a change, connect a partner
- A night run of the tutorial and of all three paths, with practice names that open nothing real
- A page for each path with its last 100 runs, and each month how long they took, who went around them, and the hours won back
- A new version of this repository goes out like every tool of ours: `pave release promote platform-archetypes`, then a yes in Pave

## Capabilities

### New Capabilities

- `component-types`: what api, web, worker, job and custom promise, bring and may not do, and how a type gets a new version
- `resource-types`: what database, topic and files promise, what is copied, the sizes, and how one ends
- `starter-code`: what `pave app create` puts into a repository, in Java and in Node
- `paths`: the three paths with their promises, the night run, 99 of 100, the figures of each month, the next path, and when we stop
- `together`: the five apps of the demo on one laptop, and where each one comes from

### Modified Capabilities

None. This is the first change.

## Impact

- Owner: Platform. One person writes, another one from Platform agrees.
- Leans on `company-specs/app-file`, `company-specs/path-contract`, `platform-workflows/app-build`, `platform-images/copies`, `platform-clusters/three-clusters`, `platform-clusters/app-network` and `platform-clusters/signals`.
- Used by `platform-cli/apps`, `platform-cli/releases`, `company-handbook/pages`, and `security-guardrails/approval`, which compares the first files of an app with ours.
- The night run needs three others: `security-guardrails/approval` gives the practice yes, `platform-cli/apps` keeps the names with `practice-` for practice, and `platform-cli/clock` retires the forgotten ones.
