---
status: deprecated
date: 2026-12-03
decision-makers: project author
supersedes: 0006
---

# An operation on a value that may be null is an error until checked

## Context and Problem Statement

Calling an operation on a `Type?` value fails at run time when it is `null`, and the editor said nothing. [0006](0006-an-operation-on-a-value-that-may-be-null-is-an-error-until-checked.md) chose an error, but waited for Quartz to decide which checks are safe. Since Quartz 0.9.0, `and` and `or` always stop when the answer is known (Quartz decision 0030), so a check joined by them is safe.

## Considered Options

1. An error that disappears after a null check
2. Only a remark

## Decision Outcome

Chosen option: "An error that disappears after a null check", because the mistake is then seen where Quartz will stop. An operation that `null` has too, such as `=`, `!=` and `to_string`, needs no check.

A value counts as checked after:

| Check                                | Example                                            |
| ------------------------------------ | -------------------------------------------------- |
| leaving early                        | `if (s = null) return;` (also `break`, `continue`) |
| inside the `if` or `while` it guards | `if (s != null) { s.length(); }`                   |
| in the `else` of the opposite        | `if (s = null) { … } else { s.length(); }`         |
| after `and`                          | `s != null and s.length() > 0`                     |
| after `or`                           | `s = null or s.length() = 0`                       |

A new value given to the variable after the check cancels it.

### Consequences

- Good, because every error stands where Quartz will stop, and a checked script shows none.
- Bad, because an author must write the check even where the value is known, and a value that is not kept in a variable can only be checked by keeping it in one first.

### Confirmation

After `if (s = null) return;` the error on `s.length()` is gone; `s.to_string()` never gets one.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local); agent memory (local); Quartz decision 0030
- Ended 2026-12-04: the owner turned the check off; the code stays in the extension, unused (owner decision in conversation, local)
