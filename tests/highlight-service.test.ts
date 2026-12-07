"use strict";

import "adaptive-extender/node";
import { Nullable } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { type Range } from "vscode-languageserver-types";
import { HighlightService, type Painter } from "../src/view/highlight-service.js";
import { Quartz } from "./quartz.js";

//#region Paint log
class PaintLog implements Painter {
	#lines: string[] = [];

	get lines(): readonly string[] { return this.#lines; }

	push(line: number, character: number, length: number, type: number, modifiers: number): void {
		this.#lines.push(`${line}:${character}+${length} ${HighlightService.types[type]}${modifiers !== 0 ? ` ${modifiers}` : String.empty}`);
	}

	static paint(text: string, range: Range | null = null, uri: string = "file:///test.qrz"): readonly string[] {
		const script = Quartz.service().open(Quartz.document(text, uri));
		const log = new PaintLog();
		HighlightService.paint(script, range ?? { start: { line: 0, character: 0 }, end: script.document.positionAt(text.length) }, log);
		return log.lines;
	}

	static kindOf(expression: string): string | null {
		const text = `main() Null { text String : "abc"; count Number : 1; action Function : main; x : ${expression}; }`;
		const start = text.indexOf(expression);
		const line = PaintLog.paint(text).findLast(entry => Number(entry.slice(2, entry.indexOf("+"))) >= start);
		return Nullable.map(line ?? null, entry => entry.slice(entry.indexOf(" ") + 1));
	}
}
//#endregion

describe("HighlightService", () => {
	it("declares the operation and data token types", () => {
		expect(HighlightService.types).toEqual(["function", "method", "variable", "property"]);
	});

	it("colours called and uncalled operations alike", () => {
		expect(PaintLog.paint("main() Null { x : main; main(); \"a\".length; \"a\".length(); }")).toEqual(["0:0+4 function", "0:18+4 function", "0:24+4 function", "0:36+6 method", "0:48+6 method"]);
	});

	it("colours data that holds an operation", () => {
		expect(PaintLog.paint("main(action Function) Null { action(); x Function? : main; x; }")).toEqual(["0:0+4 function", "0:5+6 function", "0:29+6 function", "0:39+1 function", "0:53+4 function", "0:59+1 function"]);
	});

	it("colours data and leaves types, keywords and unknown names alone", () => {
		expect(PaintLog.paint("count Number : 1;\nx : count + Number.maximum_value; y : missing; if (true) { }")).toEqual(["0:0+5 variable", "1:4+5 variable", "1:19+13 method"]);
	});

	it.each([
		["main", "function"],
		["action", "function"],
		["text.length", "method"],
		["text.length()", "method"],
		["count", "variable"],
		["Math", null],
		["missing", null]
	])("paints %s as %s", (expression, expected) => {
		expect(PaintLog.kindOf(expression)).toBe(expected);
	});

	it("colours called data as data", () => {
		expect(PaintLog.paint("main() Null { count Number : 1; count(); missing(); }")).toEqual(["0:0+4 function", "0:14+5 variable", "0:32+5 variable"]);
	});

	it("paints only inside the visible range", () => {
		const text = "main() Null { }\nmain() Null { }\nmain() Null { }";
		expect(PaintLog.paint(text, { start: { line: 1, character: 0 }, end: { line: 1, character: 15 } })).toEqual(["1:0+4 function"]);
	});

	it("paints nothing in a header", () => {
		expect(PaintLog.paint("main() Null { main; }", null, "file:///global.header.qrz")).toEqual([]);
	});

	it("paints code in the braces of a text, never the text itself", () => {
		expect(PaintLog.paint("main() Null { x : \"main {main} main\"; }")).toEqual(["0:0+4 function", "0:25+4 function"]);
	});
});
