---
status: accepted
date: 2026-12-03
decision-makers: project author
supersedes: 0012
---

# Code in the braces of a text works like any code

## Context and Problem Statement

Since Quartz 0.9.0 a text takes data in braces, such as `"Hello {user.name}"` (Quartz decision 0022). The braces hold real code, while the rule before this one said nothing works inside a text ([0012](0012-nothing-works-inside-a-comment-a-text-or-a-character.md)).

## Considered Options

1. The braces of a text work like any code: colours, suggestions, hovers, hints and checks
2. The braces only get code colours

## Decision Outcome

Chosen option: "The braces of a text work like any code", because the braces run like any other code, so the author needs the same help there.

### Consequences

- Good, because a mistake in the braces is found before the script runs, and suggestions know the values in scope.
- Good, because the rest of the earlier rule stays: words in a comment, in the plain part of a text and in a character are never code, closed or not.
- Bad, because a script written for a Quartz version before 0.9.0 still has braces coloured as code, although the editor reads them there as plain text.

### Confirmation

With Quartz 0.9.0 chosen, typing `"Hi {user.` suggests the members of `user`, and a hover inside the braces explains the word under it. With an earlier version chosen, the braces are part of the text. Outside the braces, a text, a comment and a character still get no suggestion and no check.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local); Quartz decision 0022
