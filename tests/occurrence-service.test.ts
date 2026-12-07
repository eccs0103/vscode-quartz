"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { DocumentHighlightKind } from "vscode-languageserver-types";
import { OccurrenceService } from "../src/view/occurrence-service.js";
import { Quartz } from "./quartz.js";

//#region Mark probe
class MarkProbe {
	static #brackets: Map<number, string> = new Map([[DocumentHighlightKind.Text, "‹›"], [DocumentHighlightKind.Read, "«»"], [DocumentHighlightKind.Write, "⟦⟧"]]);

	static mark(source: string): string {
		const { script, position } = Quartz.at(source);
		const { document, text } = script;
		const highlights = OccurrenceService.getOccurrences(script, position).toSorted((left, right) => document.offsetAt(right.range.start) - document.offsetAt(left.range.start));
		let result = text;
		for (const { range, kind } of highlights) {
			const [open, close] = MarkProbe.#brackets.get(kind ?? DocumentHighlightKind.Text) ?? "‹›";
			const start = document.offsetAt(range.start);
			const end = document.offsetAt(range.end);
			result = `${result.slice(0, start)}${open}${result.slice(start, end)}${close}${result.slice(end)}`;
		}
		return result;
	}
}
//#endregion

describe("OccurrenceService names", () => {
	it("marks one declaration, never words in texts or comments", () => {
		expect(MarkProbe.mark("main() Null {\n\tcount Number : 0;\n\t// count\n\tConsole.write(\"count = {count}\");\n\tcou‸nt : count + 1;\n}")).toBe("main() Null {\n\t⟦count⟧ Number : 0;\n\t// count\n\tConsole.write(\"count = {«count»}\");\n\t⟦count⟧ : «count» + 1;\n}");
	});

	it("keeps a shadowing declaration apart", () => {
		expect(MarkProbe.mark("main() Null {\n\tx Number : 1;\n\t{ x String : \"\"; x‸; }\n\tx;\n}")).toBe("main() Null {\n\tx Number : 1;\n\t{ ⟦x⟧ String : \"\"; «x»; }\n\tx;\n}");
	});

	it("marks every use of an operation", () => {
		expect(MarkProbe.mark("ma‸in() Null { main(); }")).toBe("«main»() Null { «main»(); }");
	});

	it("marks a member only on the same type", () => {
		expect(MarkProbe.mark("main() Null {\n\ta String : \"\";\n\tb Array<Number> : [];\n\ta.len‸gth();\n\tb.length();\n\t\"x\".length();\n}")).toBe("main() Null {\n\ta String : \"\";\n\tb Array<Number> : [];\n\ta.«length»();\n\tb.length();\n\t\"x\".«length»();\n}");
	});

	it("marks nothing in a text or a comment", () => {
		expect([MarkProbe.mark("x : \"co‸unt\";"), MarkProbe.mark("// co‸unt")]).toEqual(["x : \"count\";", "// count"]);
	});
});

describe("OccurrenceService keywords", () => {
	it("marks a loop with its own break and continue", () => {
		expect(MarkProbe.mark("main() Null {\n\twhile (true) {\n\t\tif (true) brea‸k;\n\t\tfor (i Number in [1]) { break; }\n\t\tcontinue;\n\t}\n}")).toBe("main() Null {\n\t‹while› (true) {\n\t\tif (true) ‹break›;\n\t\tfor (i Number in [1]) { break; }\n\t\t‹continue›;\n\t}\n}");
	});

	it("marks a loop from its keyword, with a body without braces", () => {
		expect(MarkProbe.mark("main() Null {\n\twh‸ile (true) break;\n\tbreak;\n}")).toBe("main() Null {\n\t‹while› (true) ‹break›;\n\tbreak;\n}");
	});

	it("marks a whole if-else chain", () => {
		expect(MarkProbe.mark("main() Null {\n\tif (true) { } else if (false) x; el‸se { if (true) { } }\n}")).toBe("main() Null {\n\t‹if› (true) { } ‹else› ‹if› (false) x; ‹else› { if (true) { } }\n}");
	});

	it("marks the returns of one operation", () => {
		expect(MarkProbe.mark("a() Number { if (true) { return 1; } ret‸urn 2; }\nb() Number { return 3; }")).toBe("a() Number { if (true) { ‹return› 1; } ‹return› 2; }\nb() Number { return 3; }");
	});

	it("marks nothing for other keywords", () => {
		expect(MarkProbe.mark("x : tr‸ue;")).toBe("x : true;");
	});
});
