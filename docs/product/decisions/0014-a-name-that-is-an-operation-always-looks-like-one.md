---
status: accepted
date: 2026-12-01
decision-makers: project author
---

# A name that is an operation always looks like one

## Context and Problem Statement

An operation that is not called, such as `e` in `Math.e;`, had the colour of plain data, and nothing was suggested after it.

## Considered Options

1. An operation always looks like one
2. Only a called operation looks like one

## Decision Outcome

Chosen option: "An operation always looks like one", because a name that is data and an operation at the same time is still an operation.

- The colour, the style and the suggestions are the same with and without a call.
- Data that holds an operation (a variable, a parameter, a loop variable) follows the same rule.

### Consequences

- Good, because an author sees at once what may be called.
- Bad, because the colour comes a moment after the typing.

### Confirmation

Write `Math.e;` and `Math.e();`: `e` looks the same in both. Declare `action Function`: `action` looks like an operation, also in the suggestions.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
