# Spec Delta

## Purpose

What each golden path (`company-specs/path-contract`) promises, and how we know it holds.

## ADDED Requirements

### Requirement: Start an app in ten minutes

Whoever gives name, type, purpose, data and tier SHALL have an app running in development within 10 minutes, with repository, owner, pipeline, page and logs, and ask nobody. To undo it: `pave app retire`.

#### Scenario: Leila has an idea

- **WHEN** Leila runs `pave app create refunds --type api`
- **THEN** refunds runs in development within 10 minutes

### Requirement: Ship a change in an hour

Every automatic check SHALL answer within 10 minutes of a push. From 50 calls a minute on, a release SHALL reach all customers within an hour of the yes. With fewer it takes longer (`platform-cli/releases`). One that does worse SHALL be back within 5 minutes. To undo it: `pave release rollback`.

#### Scenario: Refunds v1.1.0

- **WHEN** refunds has 60 calls a minute, and Sofia says yes at 14:00
- **THEN** v1.1.0 answers every customer by 15:00

### Requirement: Connect a partner the same day

For a company that Security has checked, a person SHALL decide the same working day (`security-guardrails/partners`). To undo it: remove the line from `app.yaml`.

#### Scenario: The identity check

- **WHEN** Ines asks for it in the morning
- **THEN** Daniel answers the same day, and only merchant-app may call it

### Requirement: Every path is run every night

Each night the tutorial and all three paths SHALL be run with the versions that teams use, on one practice app that stays, in Java and Node in turn. A start is only planned (`--plan`), but once a month one SHALL be made from nothing and undone. A failed run waits for Platform at nine.

#### Scenario: A slow start

- **WHEN** `practice-2027-01`, made from nothing, takes 14 minutes
- **THEN** the promise counts as broken, and Tom sees which step was slow

### Requirement: Practice opens nothing real

Only an app called `practice-...` SHALL get its yes by itself, but never to open to the outside, call a real partner, or bring an image into production that nobody has approved. It and a real app can't call each other.

#### Scenario: The night run is stolen

- **WHEN** somebody says yes with it to a release of refunds
- **THEN** the yes is refused, and Security hears of it

### Requirement: 99 of the last 100

Each path SHALL keep its promise in 99 of its last 100 runs, by night and by teams. A plan is no run. Below 99, Platform mends the path before building anything new.

#### Scenario: The registry is down

- **WHEN** Ravi starts fees, and its first version can't be built
- **THEN** the answer calls it our incident, and the run counts against the path

### Requirement: The teams decide how it goes on

Each month Platform SHALL publish, beside the target: the usual and the worst time of each path, and of each wait for a second person; tasks done without asking us; new repositories and `custom` components that went around the paths, and why; and the hours each person won back a week. The next path is whatever wins back the most. It opens to all once two teams finished it alone. When two of the three product teams would not choose the paths again after a quarter, we stop and ask why.

#### Scenario: A path for data exports

- **WHEN** it would win back 20 hours a year, and another one 108
- **THEN** the other one is built
