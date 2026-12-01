---
status: accepted
date: 2026-12-01
decision-makers: project author
---

# A hover highlights exactly the word or sign it explains

## Context and Problem Statement

A hover on a text or a number marked what it explained, and a hover on a name or a sign such as `>=` left that to the editor.

## Considered Options

1. Every hover marks what it explains
2. Only texts and numbers are marked

## Decision Outcome

Chosen option: "Every hover marks what it explains", because an author sees at once what the explanation is about.

### Consequences

- Good, because a sign of two characters is marked whole, from either character.
- Bad, because nothing known.

### Confirmation

Point at each character of `>=`, of a name, of a number and of a text: the same whole word or sign is highlighted.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local); CHANGELOG 0.5.2
