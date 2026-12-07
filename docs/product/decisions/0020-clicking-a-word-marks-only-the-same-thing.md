---
status: accepted
date: 2026-12-07
decision-makers: project author
---

# Clicking a word marks only the same thing

## Context and Problem Statement

Clicking a word marked every equal word in the file, also inside texts and comments: clicking `break` marked `"break"` too.

## Considered Options

1. Only the same thing, as TypeScript and C# do
2. Every equal word in the code, in any scope

## Decision Outcome

Chosen option: "Only the same thing, as TypeScript and C# do", because a mark should answer where this exact thing is used.

- A name marks the uses of the same declaration; a name of the same spelling in another scope is not marked. The places that give it a value are marked apart from the places that read it.
- A member marks the same member of the same type only.
- `while` and `for` mark their own `break` and `continue`; `if` and `else` mark their whole chain; `return` marks the other returns of the same operation.
- Nothing in a text, a comment or a character is ever marked.

### Consequences

- Good, because the marks show exactly what a change to the clicked thing would touch.
- Bad, because a word the editor cannot place, such as other keywords, marks nothing.

### Confirmation

Click `count` in a script that also has `"count"` in a text and `// count` in a comment: only the code `count` of the same declaration is marked, and its declaration and assignments look different. Click `break`: its loop's `while` lights up, a `break` of an inner loop does not.

## More Information

- Confidence: Stated
- Evidence: owner decision in conversation (local)
