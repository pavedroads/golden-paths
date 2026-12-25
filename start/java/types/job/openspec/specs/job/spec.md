# starter-type Specification

## Purpose

What starter-app does each time its clock starts it, and what nobody has to fear when it starts twice.

## Requirements

### Requirement: A second run changes nothing

It SHALL do the work of one day once, however often it is started on that day.

#### Scenario: Started twice

- **WHEN** the job has done the work of a day, and somebody starts it again
- **THEN** it ends well and changes nothing
