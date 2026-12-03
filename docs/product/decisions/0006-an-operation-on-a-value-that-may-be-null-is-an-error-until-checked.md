---
status: superseded by 0017
date: 2026-11-30
decision-makers: project author
---

# An operation on a value that may be null is an error until checked

## Context and Problem Statement

Calling an operation on a `Type?` value fails at run time when it is `null`, and the editor says nothing.

## Considered Options

1. An error that disappears after a null check
2. Only a remark

## Decision Outcome

Chosen option: "An error that disappears after a null check", because an error is wanted; which checks count waits for the ruling on `&` in Quartz.

### Consequences

- Good, because the mistake is seen before the script runs.
- Bad, because an author must write the check even where the value is known.

### Confirmation

After `if (s = null) return;` the error on `s.length()` is gone.

## More Information

- Confidence: Stated
- Evidence: agent memory (local)
