---
status: accepted
date: 2026-02-03
decision-makers: project author
---

# Names that break the Quartz style get a warning with a suggestion

## Context and Problem Statement

Quartz names types in PascalCase and everything else in snake_case, and authors slip.

## Considered Options

1. A warning that shows the corrected name

Only this option is recorded.

## Decision Outcome

Chosen option: "A warning that shows the corrected name", because the changelog introduces it as a feature.

### Consequences

- Good, because an author sees the right spelling at once.
- Bad, because a file that keeps another style on purpose shows warnings.

### Confirmation

`Foo_Bar` is underlined as a warning that suggests `FooBar`, and the script still runs.

## More Information

- Confidence: Stated
- Evidence: CHANGELOG.md 0.1.4
