---
status: accepted
date: 2026-12-01
decision-makers: project author
---

# Suggestions hold only what Quartz allows at the cursor

## Context and Problem Statement

Quartz gives each level of a program its own kind of thing (Quartz decision 0014), but the editor offered one full list almost everywhere, such as `if` where only a declaration may stand.

## Considered Options

1. Only what may stand at the cursor
2. One full list everywhere

## Decision Outcome

Chosen option: "Only what may stand at the cursor", because the extension helps and never suggests wrong code.

- **Module** (the top of a file): `from`, before anything else.
- **Type body** (today the top level of a script): nothing, because a declaration starts with a new name. After the name: types.
- **Operation body:** instructions, data, operations and types. `break` and `continue` only in a loop, `else` only after the instruction of an `if`.
- **A value:** data, operations, types, `true`, `false`, `null`.
- Words reserved for later ([0004](0004-words-reserved-for-later-are-already-suggested.md)) follow the same rule: `this` where a value may stand, `to`, `as` and `is` after a value.

### Consequences

- Good, because every suggestion may be accepted.
- Bad, because a forgotten `;` makes the next line its continuation, so instructions are not offered there.
- Bad, because a new name gets no list at all.

### Confirmation

Write any suggestion at the cursor, finish the line: Quartz reads it without an error about that word. Every word of a valid script is in the list at its own place.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
