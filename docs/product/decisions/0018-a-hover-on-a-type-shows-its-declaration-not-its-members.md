---
status: superseded by 0019
date: 2026-12-04
decision-makers: project author
---

# A hover on a type shows its declaration, not its members

## Context and Problem Statement

A hover on a type listed every member of the type. A type with many operations, such as `Math`, filled half the screen.

## Considered Options

1. The declaration only, such as `Math from Any`, with the module it comes from
2. The declaration and every member

## Decision Outcome

Chosen option: "The declaration only", because a hover answers what the word is; the members are one `.` away in the suggestions. TypeScript and C# show a type the same way.

### Consequences

- Good, because the hover stays one line, whatever the size of the type.
- Bad, because seeing the members takes a `.` and the suggestion list.

### Confirmation

A hover on `Math` shows `Math from Any` and `from "system"`; a hover on `Array` shows `Array<Content> from Any`.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
