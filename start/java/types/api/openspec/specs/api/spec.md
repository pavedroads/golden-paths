# starter-type Specification

## Purpose

What starter-app promises to every program and every person that calls it.

## Requirements

### Requirement: It says what it is for

`GET /` SHALL answer with the name of the app and its purpose.

#### Scenario: Somebody asks what it is

- **WHEN** somebody calls `GET /`
- **THEN** the answer holds the name of the app and the purpose that stands in `app.yaml`
