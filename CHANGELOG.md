## 0.8.0 (15.12.2026)
- Added Quartz `0.9.0` to the setting `quartz.version`; it is now the latest.
- Added code in the braces of a text, such as `"Hello {user.name}"`: it gets colours, suggestions, hovers and checks like any code. A comment, the rest of a text and a character are never code.
- Added colours for escapes in texts and characters, such as `\n` and `\{`. An unknown escape is marked as an error.
- Added errors for what Quartz refuses to read: `Unexpected character '…'` and `Unmatched bracket '{'`.
- `repeat` is no longer coloured as a keyword.
- Added types for arrays written in brackets, as Quartz gives them: `[1, 2]` is `Array<Number>`, while `[]` and mixed items such as `[1, "x"]` are `Array<Any>`. Hovers, suggestions and parameter hints now work after them, such as `[1, 2].length()`.
- Added `to_string(digits)` to the suggestions for numbers in Quartz `0.9.0`, such as `Math.mean(numbers).to_string(2)`.
- A hover on a type now shows only its declaration, such as `Math from Any` or `Array<Content> from Any`, instead of every member.
- `!=` now follows Quartz `0.9.0`: `a != b` is `!(a = b)`. Its hover shows both operations, such as `Number.[=](other Any) Boolean` and `Boolean.[!]() Boolean`.
- An operation now reads its two sides in Quartz's order: `and` before `or`, comparisons before `and`, `+` `-` after `*` `/` `%`, and one level from left to right. In `a != 2 != t` the second `!=` works on a `Boolean`, and `(a = 1 + 2).` suggests the members of `Boolean`.
- `=` now has a hover, and so does `!=` before Quartz `0.9.0`: an operation is found when its parameter takes the value's type or one of its parent types, such as `Any`.
- Added the built-in types of the released Quartz `0.9.0`: operations called on a number, such as `16.square_root()` and `3.minimum(7)`, constants such as `Number.pi()` and `Number.epsilon()`, `minimum`, `maximum` and `clamp` on `Character`, `Random.shared()`, `Array<Type>.filled(length, value)` and `ImmutableArray<Type>`, the read-only array that texts and arrays share. Suggestions, hovers and parameter hints know them all, such as `"abc".index_of('b')` and `Random.shared().item(words)`.
- Added marks for the same thing when the cursor is on a word: a name marks the uses of the same declaration, with the places that give it a value marked apart; `while` and `for` mark their `break` and `continue`, `if` and `else` their whole chain, and `return` the other returns of the operation.
- Added colours for data and fields, in the same way as operations.
- A hover on a type now shows only its name, such as `Number` or `Array<Content>`. A hover on `?` in `Number?` shows `Nullable<Content>`, like a hover on `Nullable`.
- A hover on `and` and `or` now shows the operation of `Boolean`, such as `Boolean.[and](other Boolean) Boolean`. In Quartz `0.9.0`, `!=`, `<=` and `>=` show one line, such as `Number.[<=](other Number) Boolean`.
- In Quartz `0.9.0`, `&` and `|` are now marked as `Unexpected character`, as Quartz reports them.
- **Breaking:** In Quartz `0.9.0`, `Math` is no longer known and `from "system" use { Math };` is an error, as in Quartz. Write `Number.pi()` instead of `Math.pi()` and `value.round()` instead of `Math.round(value)`, or set `quartz.version` to `0.8.1` for an older script.
- **Breaking:** In Quartz `0.9.0`, a text is an `ImmutableArray<Character>`, an array has no `+` and no `resize`, and `Random.item` no longer takes a text on its own overload. Use `ImmutableArray<Character>` for a parameter that takes texts, and `Array<Type>.filled(length, value)` for an array of any length.

## 0.7.0 (02.12.2026)
- Added the setting `quartz.version`: choose the Quartz version a script is written for (`latest`, `0.8.1`, `0.8.0`, `0.7.1`, `0.7.0`). It decides the built-in types and the rules the editor checks.
- Added support for imports: `from "system" use { Console };` gets colours, suggestions of modules and types, hovers, and errors for an unknown module, an unknown type, an import in the wrong place and an unfinished import.
- Added an error for a type that is used without its import. Accepting such a type from the suggestions also adds its import.
- Added colours for operations that are not called, such as `Math.e`, and for data that holds an operation (`action Function`).
- Added `<` `>` as a surrounding pair: select a word and press `<`.
- Suggestions now hold only what Quartz allows at the cursor. `break` and `continue` are offered only in a loop, `else` only after an `if`, and only types after a new name. Words of the file are no longer suggested.
- Suggestions, hovers and parameter hints no longer depend on spaces and line breaks: a variable may have its name and its type on two lines.
- An inner variable now hides an outer one of the same name.
- Nothing is suggested, checked or folded inside a comment, a text or a character, closed or not. An unclosed text or character is coloured to the end of its line, with its last character marked as an error.
- Hovers now highlight exactly the word or sign they explain. A type shows the module it comes from.
- Formatting now spaces `%`, leaves the lines inside block comments as they are and keeps CRLF line endings.
- Folding now keeps the lines of `} else {` as two blocks, and nested blocks on one line no longer break it.
- Naming warnings disappear when a file is closed.
- Performance: hovers are much faster on large files (about 27 ms → 0.5 ms in a file of 10,000 lines), and the checks while typing are about a quarter faster.
- **Breaking:** The built-in types now come only from the extension. `system.header.qrz` in the opened folder is no longer read. Choose the Quartz version with `quartz.version` instead.
- **Breaking:** The latest Quartz is the default, so `read`, `write`, `range`, `pi` and `e` are no longer known. Import `Console`, `Iterator` or `Math`, or set `quartz.version` to `0.7.1` or `0.7.0` for an older script.

## 0.6.4 (07.11.2026)
- Internal refactoring and build tooling updates — no user-facing changes.
- The extension is now bundled: the package is smaller (1.23 MB → 725 KB) and the language server starts about twice as fast.

## 0.6.2 (07.11.2026)
- Updated build tooling and dependencies — no user-facing changes.

## 0.6.0 (12.05.2026)
- Internal architecture full refactoring — no user-facing changes.

## 0.5.2 (11.05.2026)
- Hovering over an operator (`+`, `-`, `*`, `/`, `!`, etc.) now shows the operator method signature and result type (e.g. `Number.[+](Number) Number`).
- Hovering over a string, number, or character literal now shows its type (`String`, `Number`, `Character`).
- Hover for `true`, `false`, and `null` now shows `Boolean` and `Null` instead of verbose keyword descriptions.
- Hover highlight now covers only the hovered token, not the whole word.
- Fixed: type inference for parenthesized binary expressions — e.g. `(a + b).method()` now correctly identifies the left-hand type.
- Performance: document symbol tables are now cached per document version; type member sets are cached — the editor is more responsive on larger files.

## 0.5.1 (07.05.2026)
- **Breaking:** Built-in definitions are now read from `system.header.qrz` (renamed from `runtime.header.qrz`). Rename the file in the project root.
- **Breaking:** The special workspace type in the header file must now be named `@Workspace` (PascalCase, was `workspace`).
- Fixed: variable declarations spanning multiple lines were incorrectly recognised — now detected only within a single line.
- Completion: global variables from `@Workspace` now show their declaring type in the hint detail (e.g. `@Workspace.name String`).

## 0.5.0 (27.04.2026)
- Added function signature hints: when calling a function, a tooltip shows the expected parameter list and highlights the active one.
- Auto-completion after `.` now shows only the methods and fields of the actual type, instead of all available symbols.
- Hover tooltips greatly improved: show full type definitions with fields and methods, resolve generic type parameters correctly, and display overload count where applicable.
- Formatting engine rewritten: more consistent and reliable indentation and spacing across all code patterns.

## 0.4.3 (09.03.2026)
- Auto-completion now includes symbols defined in the current file — functions, variables, and types you wrote.
- Auto-completion also reads built-in definitions from `runtime.header.qrz` in the project root.
- Hover tooltips now show information for user-defined symbols, not only for built-in constructs.
- Improved code folding: blocks fold correctly based on brace pairing.
- Code snippets removed in favour of the new context-aware completion.

## 0.4.0 (25.02.2026)
- Improved auto-completion: more relevant and contextual suggestions, expanded built-ins and types.
- Richer hover tooltips: clearer descriptions and examples for functions, types and constants.
- Formatting fixes and improvements: smarter spacing around operators, better generic/type formatting, and more stable expression formatting.
- Syntax highlighting updates: improved keyword/operator/token highlighting and bracket handling.
- Language configuration tweaks: better comment, folding and indentation behaviour.
- Package and metadata updates: small dependency and packaging fixes.
- Misc: several bug fixes and stability improvements.

## 0.3.2 (14.02.2026)
- Reorganized codebase following clean architecture patterns (moved code into `models/`, `services/`, `providers/`).
- Split language data and behavior into dedicated modules (keywords, hover data, completion items, naming conventions).
- Improved formatting logic and fixes for spacing around unary/binary operators and generic type brackets.
- Added providers for diagnostics, formatting, completion and hover.
- Added "use strict" across modules and improved TypeScript patterns and JSDoc regions.

## 0.3.1 (14.02.2026)
- Updated minimum required VS Code version to 1.82.

## 0.3.0 (14.02.2026)
- Fixed formatting: unary operators (`!`, `-`, `+`) no longer get unwanted spaces added after them.
- Fixed formatting: no spaces are inserted inside generic type brackets (e.g. `Array<Number>`).

## 0.2.0 (14.02.2026)
- Added document formatting provider with automatic indentation and spacing.
- Added auto-completion for keywords, types, constants, and built-in functions.
- Added hover tooltips with information about language constructs.
- Added code snippets for common patterns and comment support (`//`, `/* */`).
- Improved syntax highlighting (including `null`), operator highlighting, indentation rules and region folding (`#region`).
- Updated language server capabilities and enhanced language configuration and README.

## 0.1.4 (03.02.2026)
- Added naming convention validation (PascalCase for types, snake_case for variables).
- Warning diagnostics for naming convention violations.

## 0.1.3 (18.11.2025)
- Added `while`, `repeat`, `for`, `in`, `break`, `continue` highlighting.

## 0.1.2 (17.11.2025)
- Added `[`, `]`.
- Fixed `true` / `false` highlighting.

## 0.1.1 (15.11.2025)
*Initial release*
