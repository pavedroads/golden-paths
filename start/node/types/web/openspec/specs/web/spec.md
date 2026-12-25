# starter-type Specification

## Purpose

What a person sees who opens starter-app in a browser, on a phone or at a desk.

## Requirements

### Requirement: It says what it is for

The first page SHALL show the name of the app and its purpose.

#### Scenario: Somebody opens the first page

- **WHEN** somebody opens `/` in a browser
- **THEN** the page shows the name of the app and the purpose that stands in `app.yaml`
