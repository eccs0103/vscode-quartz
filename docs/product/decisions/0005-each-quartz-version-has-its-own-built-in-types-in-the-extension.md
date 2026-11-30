---
status: accepted
date: 2026-11-30
decision-makers: project author
---

# Each Quartz version has its own built-in types in the extension

## Context and Problem Statement

Built-in types differ between Quartz versions, and a new Quartz must not break the editor for an older script.

## Considered Options

1. The extension carries the types of several versions and the author picks one
2. Only the newest version
3. Types from a file in the opened folder

## Decision Outcome

Chosen option: "The extension carries the types of several versions and the author picks one", because an editor should not break when a new version arrives.

### Consequences

- Good, because a script keeps the suggestions and checks of the version it was written for.
- Bad, because a new Quartz reaches authors only with a new extension, and a types file in the folder is ignored.

### Confirmation

Changing the Quartz version setting changes the suggested types; a types file in the folder changes nothing.

## More Information

- Confidence: Stated
- Evidence: package.json (the version setting); agent memory (local)
