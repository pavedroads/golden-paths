# starter-type Specification

## Purpose

What starter-app does with each message of the topic `asked`, and what nobody has to fear when one comes again.

## Requirements

### Requirement: Twice is as good as once

It SHALL do the work behind a message once, also when the message comes twice.

#### Scenario: The same message, twice

- **WHEN** the message about one piece of work comes a second time
- **THEN** the work is not done again
