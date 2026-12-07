# Product vision

> For people who write [Quartz](https://github.com/eccs0103/quartz) scripts, Quartz language is a VS Code extension that colours, formats, checks and completes their code.

Updated 2026-12-07 · [Decisions](decisions/README.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

## Target users

- Script authors who write `.qrz` files in VS Code.

## Needs

- See what a value offers without leaving the editor.
- Find naming and import mistakes before running the script.

## Product

- Syntax colours, formatting and folding.
- Suggestions, hovers and parameter hints that know the types.
- Warnings for names, and errors for imports and for what Quartz cannot read.
- A choice of the Quartz version a script is written for.

## Business goals

- Free and open source under AGPL-3.0 ([0001](decisions/0001-the-extension-is-free-and-open-source-under-agpl-3-0.md)).

## Rules in force

1. The extension is free and open source under AGPL-3.0 ([0001](decisions/0001-the-extension-is-free-and-open-source-under-agpl-3-0.md)).
2. Names that break the Quartz style get a warning with a suggestion ([0002](decisions/0002-names-that-break-the-quartz-style-get-a-warning-with-a-suggestion.md)).
3. Words reserved for later are already suggested ([0004](decisions/0004-words-reserved-for-later-are-already-suggested.md)).
4. Each Quartz version has its own built-in types in the extension ([0005](decisions/0005-each-quartz-version-has-its-own-built-in-types-in-the-extension.md)).
5. Spaces and line breaks do not change what the editor understands or suggests ([0007](decisions/0007-spaces-and-line-breaks-do-not-change-what-the-editor-understands-or-suggests.md)).
6. A variable may have its name and its type on two lines ([0008](decisions/0008-a-variable-may-have-its-name-and-its-type-on-two-lines.md)).
7. A hover highlights exactly the word or sign it explains ([0009](decisions/0009-a-hover-highlights-exactly-the-word-or-sign-it-explains.md)).
8. Colours for an import from a type stay for the future ([0010](decisions/0010-colours-for-an-import-from-a-type-stay-for-the-future.md)).
9. Suggestions hold only what Quartz allows at the cursor ([0011](decisions/0011-suggestions-hold-only-what-quartz-allows-at-the-cursor.md)).
10. Code in the braces of a text works like any code; a comment, the rest of a text and a character are never code ([0015](decisions/0015-code-in-the-braces-of-a-text-works-like-any-code.md)).
11. Hovers show clean code, whatever the script looks like ([0013](decisions/0013-hovers-show-clean-code-whatever-the-script-looks-like.md)).
12. A name that is an operation always looks like one ([0014](decisions/0014-a-name-that-is-an-operation-always-looks-like-one.md)).
13. The editor marks what Quartz refuses to read ([0016](decisions/0016-the-editor-marks-what-quartz-refuses-to-read.md)).
14. A hover on a type shows its name, and the nullable mark hovers like Nullable ([0019](decisions/0019-a-hover-on-a-type-shows-its-name-and-the-nullable-mark-hovers-like-nullable.md)).
15. Clicking a word marks only the same thing ([0020](decisions/0020-clicking-a-word-marks-only-the-same-thing.md)).
