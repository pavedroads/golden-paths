# Spec Delta

## Purpose

What a team gets when it writes `type:` at a component: api, web, worker, job or custom. The words themselves stand in `company-specs/app-file`.

## ADDED Requirements

### Requirement: Healthy means what the type promises

Each type SHALL have its own meaning of healthy. An `api` or a `web` answers in time, and a public one opens from outside. A `worker` leaves no message waiting longer than its goal. A `job` ended well by its time: having started MUST NOT count.

#### Scenario: The payout file hangs

- **WHEN** `payout-file` may take 45 minutes, started at 02:30 and still runs at 03:15
- **THEN** the page of payouts says that it is not healthy

### Requirement: Every default is safe

A component with nothing but a type SHALL run closed and small. Nobody may call it, and it may call nobody. It has its own identity, no root and no extra powers. For each app in `calls` it gets a pass, good for that app and for one hour. It is `small`, with two copies in production and one elsewhere. A job has no copies.

#### Scenario: Leila accepts everything

- **WHEN** Leila runs `pave app create refunds --type api` and changes no line
- **THEN** refunds runs in development, and no rule says no
- **AND** a call from merchant-app, or to the internet, is refused

### Requirement: Nothing to set up

Each type SHALL bring lines, figures, traces, the alarm for its goal and a place on the app's page.

#### Scenario: Owen adds a worker

- **WHEN** Owen runs `pave app add mailer --type worker` in refunds, and it reaches development
- **THEN** the page of refunds shows `mailer` with its lines and its cost

### Requirement: A page for our own people signs them in

A `web` that is open to `staff` or to one team SHALL ask for the company sign-in before the app sees a request, and SHALL tell the app who is there.

#### Scenario: Leila opens the desk of payouts

- **WHEN** Leila from Checkout opens `desk`, which is open to `team/settlement`
- **THEN** Leila signs in and reads that this page is for Settlement
- **AND** payouts never saw the request

### Requirement: The clock starts a job in production only

The clock SHALL start a `job` in production and nowhere else, in the time of its place, and never while its last run is still going. Elsewhere Pave runs each new version, as `platform-cli/releases` says. With the schedule `by hand`, only a person starts it.

#### Scenario: Half past two

- **WHEN** it is 02:30 in London on a Tuesday
- **THEN** `payout-file` starts once in production, and not in staging

### Requirement: Custom leaves the path, never the rules

A component of type `custom` SHALL run one container from the team's own Dockerfile, once Security has said yes to that line. All ten rules stay on.

#### Scenario: An old program wants root

- **WHEN** Checkout brings an old program as `custom`, and it wants to run as root
- **THEN** it does not start, and the answer names rule SEC-07

### Requirement: A type is for good, its version is not

The type of a component SHALL never change. The type itself moves on in versions, and a changed default is a new version. An app SHALL get it only when its own `ci.yml` names a newer pipeline.

#### Scenario: A new version of api

- **WHEN** Platform publishes `api 3.2.0`, in which `small` has more memory
- **THEN** refunds stays on `api 3.1.0`
- **AND** once its pipeline moves, the next release shows Sofia both versions
