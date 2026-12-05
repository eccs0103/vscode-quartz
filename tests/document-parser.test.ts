"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { DocumentParser } from "../src/services/document-parser.js";
import { Quartz } from "./quartz.js";

//#region Parser probe
class ParserProbe {
	static place(source: string, number: string = "0.9.0"): string {
		const { script, position } = Quartz.at(source, number);
		const parser = new DocumentParser(script.tokensBefore(script.document.offsetAt(position)), script.text);
		parser.parse(script.version);
		const { kind, keywords } = parser.place;
		return [kind, ...keywords].join(" ");
	}

	static variables(source: string, number: string = "0.9.0"): string[] {
		const { script, position } = Quartz.at(source, number);
		return script.table.findVariables(script.document.offsetAt(position)).map(variable => variable.format());
	}
}
//#endregion

describe("DocumentParser table", () => {
	it("reads functions with and without a block", () => {
		const { table } = Quartz.open("main() Null { }\nsquare(x Number) Number return x * x;\npair(a Number, b String?) Null;");
		expect(table.functions.map(definition => definition.format())).toEqual(["@Workspace.main() Null", "@Workspace.square(x Number) Number", "@Workspace.pair(a Number, b Nullable<String>) Null"]);
	});

	it("reads global variables", () => {
		const { table } = Quartz.open("count Number : 1;\nname String;\nmain() Null { }");
		expect([table.globals.map(({ value }) => value), table.findVariables(Infinity).map(variable => variable.format())]).toEqual([["count", "name"], ["name String", "count Number"]]);
	});

	it.each([
		["main(x Number) Null {\n\t‸\n}", ["x Number"]],
		["main(x Number) Null { }\n‸", []],
		["main(x Number) Null return ‸x;", ["x Number"]],
		["main(x Number) Null return x;\n‸", []],
		["main() Null {\n\ta Number;\n\t‸\n}", ["a Number"]],
		["main() Null {\n\t‸\n\ta Number;\n}", []],
		["main() Null {\n\t{ a Number; }\n\t‸\n}", []],
		["main() Null {\n\tfor (item Number in list) { ‸ }\n}", ["item Number"]],
		["main() Null {\n\tfor (item Number in list) { }\n\t‸\n}", []],
		["main() Null {\n\tfor (item Number in list) item.‸;\n}", ["item Number"]],
		["main() Null {\n\ta Number;\n\tif (true) { a String; ‸ }\n}", ["a String", "a Number"]],
		["main() Null {\n\ta\n\tNumber;\n\t‸\n}", ["a Number"]]
	])("in %j the variables in scope are %j", (source, expected) => {
		expect(ParserProbe.variables(source)).toEqual(expected);
	});

	it("reads imports at the top and marks a late one", () => {
		const { table } = Quartz.open("from \"system\" use { Math };\nmain() Null { }\nfrom \"system\" use { Random };", "0.9.0");
		expect(table.imports.map(definition => [definition.members.map(({ value }) => value), definition.isComplete])).toEqual([[["Math"], true], [["Random"], false]]);
	});

	it.each(Quartz.versions)("%s never throws on broken code", (number) => {
		const sources = ["(", ")", "{", "}", "main(", "main() {", "a b c d", "if", "for (", "for (x", "for (x Number in", "from", "from \"", "else", "break;", ";;;", "main() Null { if (a) else { } }", "x Array<"];
		expect(() => sources.forEach(source => Quartz.open(source, number))).not.toThrow();
	});
});

describe("DocumentParser place", () => {
	it.each([
		["‸", "None from"],
		["from ‸", "Module"],
		["from \"‸", "Module"],
		["from \"system\" ‸", "None use"],
		["from \"system\" use ‸", "None"],
		["from \"system\" use { ‸", "Import"],
		["from \"system\" use { Math, ‸", "Import"],
		["from \"system\" use { Math } ‸", "None"],
		["from \"system\" use { Math };\n‸", "None from"],
		["main() Null {}\n‸", "None"],
		["count ‸", "Type"],
		["main(x ‸", "Type"],
		["main(x Number) ‸", "Type"],
		["main() Null { ‸", "Value true false null nan infinity this if while for return"],
		["main() Null { x ‸", "Type to as is"],
		["main() Null { x Number ‸", "None"],
		["main() Null { x Array<‸", "Type"],
		["main() Null { x Map<Number, ‸", "Type"],
		["main() Null { x Number : ‸", "Value true false null nan infinity this"],
		["main() Null { x Number : 1 ‸", "None to as is and or"],
		["main() Null { x Number : a ‸", "None to as is and or"],
		["main() Null { x Number : a + ‸", "Value true false null nan infinity this"],
		["main() Null { f(‸", "Value true false null nan infinity this"],
		["main() Null { f(a, ‸", "Value true false null nan infinity this"],
		["main() Null { x : [‸", "Value true false null nan infinity this"],
		["main() Null { a.‸", "Member"],
		["main() Null { \"{‸", "Value true false null nan infinity this"],
		["main() Null { if (‸", "Value true false null nan infinity this"],
		["main() Null { if (a) ‸", "Value true false null nan infinity this if while for return"],
		["main() Null { if (a) { } ‸", "Value true false null nan infinity this if while for return else"],
		["main() Null { if (a) b; ‸", "Value true false null nan infinity this if while for return else"],
		["main() Null { if (a) { } else ‸", "Value true false null nan infinity this if while for return"],
		["main() Null { while (a) { ‸", "Value true false null nan infinity this if while for return break continue"],
		["main() Null { while (a) ‸", "Value true false null nan infinity this if while for return break continue"],
		["main() Null { while (a) { } ‸", "Value true false null nan infinity this if while for return"],
		["main() Null { while (a) b; ‸", "Value true false null nan infinity this if while for return"],
		["main() Null { for (‸", "None"],
		["main() Null { for (x ‸", "Type"],
		["main() Null { for (x Number ‸", "None in"],
		["main() Null { for (x Number in ‸", "Value true false null nan infinity this"],
		["main() Null { for (x Number in a) { ‸", "Value true false null nan infinity this if while for return break continue"],
		["main() Null { return ‸", "Value true false null nan infinity this"],
		["main() Null { break ‸", "None"],
		["main() Null { x Number : a to ‸", "Type"],
		["main() Null { x : (a) ‸", "None to as is and or"],
		["main() Null { x : a.b() ‸", "None to as is and or"],
		["main() Null { x : \"t\" ‸", "None to as is and or"],
		["main() Null { x : a[0] ‸", "None to as is and or"],
		["main() Null { x : true ‸", "None to as is and or"],
		["main() Null { x : a > ‸", "Value true false null nan infinity this"],
		["main() Null { x Nullable<Number> ‸", "None"]
	])("at %j the place is %j", (source, expected) => {
		expect(ParserProbe.place(source)).toBe(expected);
	});

	it.each([
		["‸", "None"],
		["main() Null { ‸", "Value true false null nan infinity this if while for return"]
	])("before modules, at %j the place is %j", (source, expected) => {
		expect(ParserProbe.place(source, "0.7.0")).toBe(expected);
	});
});
