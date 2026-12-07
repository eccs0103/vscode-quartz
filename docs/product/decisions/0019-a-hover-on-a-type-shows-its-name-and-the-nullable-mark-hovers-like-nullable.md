---
status: accepted
date: 2026-12-07
decision-makers: project author
supersedes: 0018
---

# A hover on a type shows its name, and the nullable mark hovers like Nullable

## Context and Problem Statement

A hover on a type showed its declaration with its parent, such as `Math from Any` ([0018](0018-a-hover-on-a-type-shows-its-declaration-not-its-members.md)). The `?` that makes a type nullable, as in `Number?`, had no hover at all, and a hover on it had to agree with the hover on `Nullable`.

## Considered Options

1. The name with its template, such as `Nullable<Content>`, everywhere
2. The declaration with its parent, such as `Nullable<Content> from Any`
3. The declaration filled with the types at the cursor, such as `Nullable<Array<Number>> from Any`

## Decision Outcome

Chosen option: "The name with its template, everywhere", because one short form reads at a glance and every type shows the same shape.

- A hover on `?` in `X?` shows exactly what a hover on `Nullable` shows.
- The same form is used in the suggestion list.
- A type imported from a module still names its module under the line.

### Consequences

- Good, because a type, its nullable mark and its suggestion look the same everywhere.
- Bad, because the parent of a type is no longer shown in a hover.

### Confirmation

A hover on `Math` shows `Math` and `from "system"`; on `Array` it shows `Array<Content>`; on `?` in `Number?` and on `Nullable` in `Nullable<Number>` both show `Nullable<Content>`.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
