# Spec Delta

## Purpose

What a team gets with a database, a topic or files under `resources:`: who can reach it, what is copied, how much room it has, and how it ends.

## ADDED Requirements

### Requirement: Only its own app reaches it

A resource SHALL be open only to the components of its own app that name it under `uses`, each with a password of its own. No other app has a way in. A person has one only during the hour of `platform-pave/secrets-and-short-access`, and a laptop never.

#### Scenario: A neighbour in the same app

- **WHEN** a new component of refunds opens a connection to `db`, and its `uses` does not name it
- **THEN** the connection is refused

### Requirement: Every worker gets every message

Each worker that uses a topic SHALL get every message, and the copies of one worker share them. A message waits while its worker is down. A new worker starts with the next message. A message that nobody confirmed comes again, with the same key.

#### Scenario: The sender is down for ten minutes

- **WHEN** twelve customers ask for their money while `sender` is down
- **THEN** it gets all twelve messages once it is back

### Requirement: A broken message is put aside

After five failed tries a topic SHALL put a message aside and go on with the next one. It is not lost: it stands on the morning list of the team until somebody sends it again, or drops it with a reason.

#### Scenario: One broken message

- **WHEN** `sender` has failed five times on the same message
- **THEN** the next refund goes out without waiting
- **AND** Checkout finds the broken one on its morning list

### Requirement: At most five minutes are lost

In production a database and files SHALL be copied all the time, to the file store beside the clusters, so that at most five minutes are lost. Each month a copy is brought back and read (`platform-clusters/three-clusters`), and `pave why` names the day.

#### Scenario: The production cluster is lost at noon

- **WHEN** the database of refunds is brought back from its copy
- **THEN** it holds every refund up to 11:55 at least

### Requirement: What was promised to be kept is kept

A database and files SHALL keep what is in them for at least the time in `keep`, also in the copies. One that is taken out SHALL be locked first, and a copy stays until that time is over. Then it is deleted, and the record says so.

#### Scenario: The end of fees

- **WHEN** Ravi retired fees a year ago, and its database said `keep: 5 years`
- **THEN** nobody can write to it, and its record names the day of its deletion

### Requirement: Three sizes, and growing loses nothing

A database SHALL be `small`, `medium` or `large`. A new size SHALL keep everything that is in it, and one that is too small for that is refused. A topic and files have no size. If `large` is too small, Platform adds a bigger one to the type, once, for everybody.

#### Scenario: Refunds needs more room

- **WHEN** Leila writes `size: large` for production at `db`
- **THEN** the check says what it will cost each month
- **AND** after the release every refund is still there

#### Scenario: Too small

- **WHEN** Owen writes `size: small`, and what is in `db` needs more
- **THEN** Pave refuses with exit code 6 and names the smallest size that fits
