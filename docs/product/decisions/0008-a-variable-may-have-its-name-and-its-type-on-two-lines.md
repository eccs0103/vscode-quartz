---
status: accepted
date: 2026-11-30
decision-makers: project author
---

# A variable may have its name and its type on two lines

## Context and Problem Statement

[0007](0007-spaces-and-line-breaks-do-not-change-what-the-editor-understands-or-suggests.md) left one place open where spacing mattered: a variable was known only when its name and its type shared a line.

## Considered Options

1. Always allow it
2. Keep the one-line rule
3. Allow it only when the second word looks like a type

## Decision Outcome

Chosen option: "Always allow it", because spacing is layout, and layout is not meaning.

### Consequences

- Good, because [0007](0007-spaces-and-line-breaks-do-not-change-what-the-editor-understands-or-suggests.md) holds with no exception for variables.
- Bad, because an unfinished word above a function at the top of a script hides that function until the word is finished.

### Confirmation

Write a variable's name on one line and its type on the next: hovering the variable shows its type.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local); the one-line rule came with CHANGELOG.md 0.5.1
