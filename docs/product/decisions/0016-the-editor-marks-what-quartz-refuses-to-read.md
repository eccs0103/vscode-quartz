---
status: accepted
date: 2026-12-03
decision-makers: project author
---

# The editor marks what Quartz refuses to read

## Context and Problem Statement

Quartz refuses a script it cannot read at all: an unknown escape such as `\q`, a text or brace that is not closed, or a character outside its alphabet such as the `é` in `café`. The author learned about it only when the script ran.

## Considered Options

1. An error mark at the exact place, with the message Quartz gives
2. Colours only

## Decision Outcome

Chosen option: "An error mark at the exact place, with the message Quartz gives", because the author finds the mistake while typing, in the words Quartz itself will use.

### Consequences

- Good, because the error stands exactly where Quartz will stop, and the message is the one Quartz shows.
- Good, because each chosen Quartz version is read by its own rules: a name such as `café` is fine before 0.9.0.
- Bad, because a mark appears for every character Quartz cannot read, even in a script that is still being typed.

### Confirmation

With Quartz 0.9.0 chosen, `"a\qb"` gets "Unexpected character '\'" on the `\`, `"Hi {name"` gets "Unmatched bracket '{'" on the `{`, and `café` gets "Unexpected character 'é'" on the `é`.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local); Quartz decisions 0022 and 0023
