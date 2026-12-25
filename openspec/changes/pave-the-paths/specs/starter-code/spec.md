# Spec Delta

## Purpose

What `pave app create` and `pave app add` put into a repository.

## ADDED Requirements

### Requirement: A new repository works unchanged

It SHALL hold `app.yaml`, code with tests, exact tool versions, a Dockerfile of three lines, a `ci.yml` of 13 lines, `CODEOWNERS`, `docs/`, `openspec/`, `AGENTS.md`, `README.md` and `LICENSE`. Unchanged, it SHALL build, pass every check and run in development. The same answers SHALL give the same files, letter for letter, because these need no yes (`security-guardrails/approval`).

#### Scenario: Leila changes nothing

- **WHEN** Leila runs `pave app create refunds --type api` and only waits
- **THEN** the first version runs in development, and no rule says no

### Requirement: One language and one image for each app

Each type but `custom` SHALL have starter code in Java 25 and in Node 26 that does the same. Without `--language`, an app that begins with a `web` SHALL start in Node, every other in Java. A component added later comes in the language of its app. Each component SHALL start that image with nothing but its own name.

#### Scenario: Marta adds a job

- **WHEN** Marta runs `pave app add payout-file --type job` in payouts, which is in Node
- **THEN** the job is in Node too, and payouts is still one image

### Requirement: What it must do, and how to run it

`openspec/` SHALL begin with one requirement and one scenario, and `tests/` with a test that plays it. `docs/` SHALL hold two pages: how to run the app, and what to do when it fails at 3 am. `AGENTS.md` SHALL tell an agent how to build and test, and what to leave alone.

#### Scenario: What must refunds do?

- **WHEN** Owen opens `openspec/` in refunds
- **THEN** each requirement has its scenario, and a test of the same name

### Requirement: An app makes its own tables

The steps that make its tables SHALL stand in the app's repository, beside test data. The app SHALL run each new step once, however many copies start.

#### Scenario: Yuki tries refunds

- **WHEN** Yuki types `pave app run` in refunds
- **THEN** a database on Yuki's laptop has the tables and the test data of refunds

### Requirement: It speaks with the platform

Starter code SHALL print lines that the platform can read, send traces, say when it is ready, and finish its work before it stops. An `api` that is open to `agents` SHALL speak MCP.

#### Scenario: The first call

- **WHEN** refunds gets its first call in development
- **THEN** its page shows that call, its time and its trace

### Requirement: It asks who calls, and for what

An `api` SHALL know the calling app by the pass that the cluster gave it. Each route SHALL name its action, and answer only an app that has it under `openTo`, in the `app.yaml` inside the image.

#### Scenario: Refunds wants to read

- **WHEN** refunds, which may only write in ledger, asks ledger for a balance
- **THEN** ledger answers 403, and names the line that would open it

### Requirement: A no leads to a page that is there

When an app says no, the answer SHALL say what happened, and lead to the first page of the app's own repository, which is called `product-<type>-<name>`.

#### Scenario: Merchant-app calls an address that refunds does not have

- **WHEN** merchant-app calls an address at refunds where nothing is
- **THEN** the answer says so, and leads to the README of `product-api-refunds`

### Requirement: Twice is as good as once

A `worker` SHALL do the work of a message once, also when it comes twice. A `job` SHALL change nothing when it runs a second time.

#### Scenario: The same refund, twice

- **WHEN** `sender` gets the message for a refund a second time
- **THEN** the card processor is not asked again

### Requirement: After the first day the code is the team's

Newer starter code SHALL never change an app that exists. The release notes say what is new, and how to take it over.

#### Scenario: Better code for an api

- **WHEN** Platform publishes better starter code for `api`
- **THEN** refunds stays as it is, and only the next app begins with it
