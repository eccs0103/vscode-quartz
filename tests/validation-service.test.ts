"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { DiagnosticSeverity } from "vscode-languageserver-types";
import { ValidationService } from "../src/view/validation-service.js";
import { Quartz } from "./quartz.js";

//#region Diagnostic probe
class DiagnosticProbe {
	static list(text: string, number: string = "0.9.0", uri: string = "file:///test.qrz"): string[] {
		const script = Quartz.service(number).open(Quartz.document(text, uri));
		const { document } = script;
		return ValidationService.validate(script).map(({ severity, range, message, source }) => `${source} ${severity === DiagnosticSeverity.Error ? "error" : "warning"} "${text.slice(document.offsetAt(range.start), document.offsetAt(range.end))}" ${message}`);
	}
}
//#endregion

describe("ValidationService syntax", () => {
	it("passes on what Quartz refuses to read", () => {
		expect(DiagnosticProbe.list("main() Null { x : 1 # 2; y : \"a{b\n; }")).toEqual(["quartz-syntax error \"#\" Unexpected character '#'", "quartz-syntax error \"{\" Unmatched bracket '{'"]);
	});

	it("gives nothing for a clean script", () => {
		expect(DiagnosticProbe.list("from \"system\" use { Random };\nmain() Null {\n\tvalue Number : Random.shared().number() * Number.pi();\n}")).toEqual([]);
	});
});

describe("ValidationService naming", () => {
	it.each([
		["main() Null { myValue Number; }", "quartz-naming warning \"myValue\" Variable \"myValue\" must be in snake_case (e.g. my_value)"],
		["main() Null { x My_Type; }", "quartz-naming warning \"My_Type\" Type \"My_Type\" must be in PascalCase (e.g. MyType)"],
		["main() Null { my__Value Number; }", "quartz-naming warning \"my__Value\" Variable \"my__Value\" must be in snake_case (e.g. my_value)"],
		["main() Null { valueA Number; }", "quartz-naming warning \"valueA\" Variable \"valueA\" must be in snake_case (e.g. value_a)"]
	])("%s", (text, expected) => {
		expect(DiagnosticProbe.list(text)).toContain(expected);
	});

	it.each(["main() Null { my_value Number; }", "main() Null { x HTTPCode; }", "main() Null { x MyType; }", "main() Null { _x Number; }", "main() Null { x2 Number; }", "main() Null { x : \"myValue\"; }", "// myValue"])("accepts %s", (text) => {
		expect(DiagnosticProbe.list(text).filter(line => line.startsWith("quartz-naming"))).toEqual([]);
	});

	it("warns on an upper-case name used as a type with an underscore only", () => {
		expect(DiagnosticProbe.list("main() Null { x HTTP_Code; }").filter(line => line.startsWith("quartz-naming"))).toEqual(["quartz-naming warning \"HTTP_Code\" Type \"HTTP_Code\" must be in PascalCase (e.g. HttpCode)"]);
	});
});

describe("ValidationService imports", () => {
	it("reports a type used without its import, with the fix", () => {
		expect(DiagnosticProbe.list("main() Null { x : Random.shared(); }")).toEqual(["quartz-import error \"Random\" Type \"Random\" is not imported. Add: from \"system\" use { Random };"]);
	});

	it("reports each use", () => {
		expect(DiagnosticProbe.list("main() Null { x : Random.shared() + Console.read(); }").length).toBe(2);
	});

	it.each([
		"from \"system\" use { Random };\nmain() Null { x : Random.shared(); }",
		"main() Null { x : a.Random; }",
		"Random() Null { }",
		"main() Null { Random Number; x : Random; }"
	])("accepts %j", (text) => {
		expect(DiagnosticProbe.list(text).filter(line => line.startsWith("quartz-import"))).toEqual([]);
	});

	it("reports a global that repeats an imported name", () => {
		expect(DiagnosticProbe.list("from \"system\" use { Random };\nRandom Number;")).toContain("quartz-import error \"Random\" Symbol \"Random\" is already declared");
	});

	it("passes on the import's own issues", () => {
		expect(DiagnosticProbe.list("from \"system\" use { Clock };")).toEqual(["quartz-import error \"Clock\" Type \"Clock\" not found in module \"system\""]);
	});

	it("never asks for an import before modules exist", () => {
		expect(DiagnosticProbe.list("main() Null { x : Math; }", "0.7.0")).toEqual([]);
	});
});

describe("ValidationService headers", () => {
	it("gives nothing in a header but naming advice", () => {
		expect(DiagnosticProbe.list("@Workspace from Any {\n\tmyValue Number;\n\tx : Math;\n}", "0.9.0", "file:///global.header.qrz")).toEqual(["quartz-naming warning \"myValue\" Variable \"myValue\" must be in snake_case (e.g. my_value)"]);
	});
});
