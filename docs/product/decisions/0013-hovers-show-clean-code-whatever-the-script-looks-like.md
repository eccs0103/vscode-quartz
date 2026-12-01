---
status: accepted
date: 2026-12-01
decision-makers: project author
---

# Hovers show clean code, whatever the script looks like

## Context and Problem Statement

A hover repeated the layout of the script, such as `Pair<A,B>` without a space after the comma.

## Considered Options

1. Hovers are always well formatted
2. Hovers repeat the script

## Decision Outcome

Chosen option: "Hovers are always well formatted", because an explanation must not repeat style errors.

### Consequences

- Good, because the same code looks the same in every hover, hint and suggestion.
- Bad, because a hover may differ from the text under the pointer.

### Confirmation

Format the code of any hover: nothing changes but the indentation, which is two spaces in a hover.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
