---
status: accepted
date: 2026-12-01
decision-makers: project author
---

# Colours for an import from a type stay for the future

## Context and Problem Statement

Today's Quartz imports only from a module name in quotes, but the extension also colours `from Math use { pi }`.

## Considered Options

1. Keep the colours for the future
2. Remove them

## Decision Outcome

Chosen option: "Keep the colours for the future", because the author chose to keep them when asked.

### Consequences

- Good, because the colours are ready if Quartz gets this import.
- Bad, because an import that today's Quartz refuses looks valid.

### Confirmation

`from Math use { pi }` is coloured as an import.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
