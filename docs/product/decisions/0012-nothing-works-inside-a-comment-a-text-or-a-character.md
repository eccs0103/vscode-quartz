---
status: superseded by 0015
date: 2026-12-01
decision-makers: project author
---

# Nothing works inside a comment, a text or a character

## Context and Problem Statement

Words inside a comment, a text or a character look like code, and the editor sometimes treated them as code, above all while the comment or the quote was not closed yet.

## Considered Options

1. They are never code, closed or not
2. They are code until they are closed

## Decision Outcome

Chosen option: "They are never code, closed or not", because a comment is a comment from its first sign. A text and a character end with their line (Quartz decision 0019).

### Consequences

- Good, because no suggestion, warning or fold comes from words that do not run.
- Bad, because while a block comment is not closed, warnings, hovers and folds below it are gone.

### Confirmation

Inside a comment, a text or a character, closed or not, nothing is suggested and no name is checked. The one text with suggestions is the module name after `from`. An unclosed text or character is coloured to the end of its line, with its last character marked as an error.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
