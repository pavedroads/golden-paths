# Spec Delta

## Purpose

The five apps of the demo on one laptop, without a cluster (`practice/together`). It is for whoever wants to see them, and for whoever changes something that lies between two of them.

## ADDED Requirements

### Requirement: One command starts all five

One command SHALL fetch the five apps from `main`, build them, and start each component in a container of its own, by the lines of its `app.yaml`. An app that lies in the folder of `APPS` SHALL be taken from there, whatever its own folder is called.

#### Scenario: Yuki has a clone of refunds

- **GIVEN** Yuki works in a clone that is called `app-api-refunds`, like its repository
- **WHEN** Yuki starts the five apps with the folder in which the clone lies
- **THEN** refunds comes from the clone, and the four others come from `main`

#### Scenario: Yuki has two clones of refunds

- **WHEN** `refunds` and `app-api-refunds` lie in that folder, and both are the app refunds
- **THEN** nothing starts, and the answer names both

### Requirement: The list in org says where an app lies

An app keeps its name, and its repository can get another one. So the list in `org` SHALL say from which repository an app comes: under its name of today, or under the one from before while GitHub knows no other. What is found gets started, so only a repository that is called after the app SHALL count (`specs/app-file`, "An app has one name, and its repository is called after it"), whatever its line says that it was. When two of them are, nothing SHALL start.

#### Scenario: The minute before the new name

- **GIVEN** `org` calls the repository of payments `app-api-payments`, and says that it was `payments`
- **WHEN** somebody starts the five apps, and GitHub does not know the new name yet
- **THEN** payments comes from its repository all the same

#### Scenario: A line of somebody else says that it was payments

- **GIVEN** a line of Merchants in `org` says that `app-api-evil` was `payments`
- **WHEN** somebody starts the five apps
- **THEN** payments comes from its own repository, and nobody asks for the other one

#### Scenario: Two lines for one app

- **WHEN** `org` has a line for `payments`, and one for `app-web-payments`
- **THEN** nothing starts, and the answer names both
