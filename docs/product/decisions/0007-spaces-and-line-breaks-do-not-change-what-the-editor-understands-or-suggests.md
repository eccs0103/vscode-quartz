---
status: accepted
date: 2026-11-30
decision-makers: project author
---

# Spaces and line breaks do not change what the editor understands or suggests

## Context and Problem Statement

The same code on one line or over several got different suggestions, hovers and hints.

## Considered Options

1. Spacing almost never matters
2. Some features work only on one line

## Decision Outcome

Chosen option: "Spacing almost never matters", because spacing is layout, and layout is not meaning.

### Consequences

- Good, because suggestions, hovers, hints and warnings are the same however the code is laid out.
- Bad, because after an unfinished `name.`, the next line is read as its continuation.

### Confirmation

Change only the spacing between the words of a script: every hover, hint, suggestion and warning stays. Exceptions: text inside strings, the end of a `//` comment, the space that separates two words, code that is not finished yet, and the layout that formatting itself produces. A variable with its name and type on two lines is still open (see the roadmap).

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
