"use strict";

import "adaptive-extender/node";
import { Nullable } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType } from "../src/models/generic-type.js";
import { type FunctionDefinition } from "../src/models/symbol-definitions.js";
import { HoverService } from "../src/services/hover-service.js";
import { type Script } from "../src/services/script.js";
import { Quartz } from "./quartz.js";

//#region Hover probe
class HoverProbe {
	static #system: string = "from \"system\" use { Random, Console };\n";

	static text(source: string, number: string = "latest"): string | null {
		const { script, position } = Quartz.at(source, number);
		const hover = HoverService.getHover(script, position);
		if (hover === null) return null;
		const { contents } = hover;
		if (typeof contents === "string" || Array.isArray(contents) || !("kind" in contents)) throw new TypeError("Hover is not markup");
		return contents.value;
	}

	static code(source: string, number: string = "latest"): string | null {
		return Nullable.map(HoverProbe.text(source, number), value => value.split("```")[1].replace(/^quartz\n|\n$/g, String.empty));
	}

	static system(source: string): string | null {
		return HoverProbe.code(`${HoverProbe.#system}main() Null {\n${source}\n}`);
	}
}
//#endregion

describe("HoverService overloads by argument types", () => {
	it.each([
		["words Array<String> : [\"a\"];\nRandom.shared().it‸em(words);", "Random.item(values ImmutableArray<String>) String"],
		["numbers Array<Number> : [1];\nRandom.shared().it‸em(numbers);", "Random.item(values ImmutableArray<Number>) Number"],
		["flags Array<Boolean> : [true];\nRandom.shared().it‸em(flags);", "Random.item(values ImmutableArray<Boolean>) Boolean"],
		["letters Array<Character> : ['a'];\nRandom.shared().it‸em(letters);", "Random.item(values ImmutableArray<Character>) Character"],
		["Random.shared().it‸em(\"abc\");", "Random.item(values ImmutableArray<Character>) Character"],
		["Random.shared().it‸em([1, 2]);", "Random.item(values ImmutableArray<Number>) Number"]
	])("Random.item in %j", (source, expected) => {
		expect(HoverProbe.system(source)).toBe(expected);
	});

	it.each([
		["words Array<String> : [\"a\"];\nString.jo‸in(\"+\", words);", "String.join(separator String, values ImmutableArray<String>) String"],
		["words Array<String> : [\"a\"];\nString.jo‸in('+', words);", "String.join(separator Character, values ImmutableArray<String>) String"],
		["String.jo‸in(\", \", [1, 2]);", "String.join(separator String, values ImmutableArray<Number>) String"],
		["String.jo‸in('-', [true]);", "String.join(separator Character, values ImmutableArray<Boolean>) String"],
		["String.jo‸in(\"\", ['a']);", "String.join(separator String, values ImmutableArray<Character>) String"]
	])("String.join in %j", (source, expected) => {
		expect(HoverProbe.system(source)).toBe(expected);
	});
});

describe("HoverService and / or", () => {
	it("explains and as an operation of Boolean", () => {
		expect(HoverProbe.text("a Boolean : true;\nb Boolean : a an‸d false;")).toBe("```quartz\nBoolean.[and](other Boolean) Boolean\n```\n_Stops early: the right side runs only when the left side is `true`._");
	});

	it("explains or as an operation of Boolean", () => {
		expect(HoverProbe.text("a Boolean : true;\nb Boolean : a o‸r false;")).toBe("```quartz\nBoolean.[or](other Boolean) Boolean\n```\n_Stops early: the right side runs only when the left side is `false`._");
	});
});

describe("HoverService kinds", () => {
	it.each([
		["x : 1‸2;", "Number"],
		["x : '‸a';", "Character"],
		["x : \"a‸b\";", "String"],
		["x : ‸\"ab\";", "String"],
		["x : \"ab‸\";", "String"],
		["x : tr‸ue;", "Boolean"],
		["x : nu‸ll;", "Null"],
		["x : na‸n;", "Number"],
		["x : infin‸ity;", "Number"],
		["i‸f (true) { }", null],
		["re‸turn;", null],
		["count Number : 1;\nx : cou‸nt;", "count Number"],
		["count Number : 1;\n{ count String : \"\"; x : cou‸nt; }", "count String"],
		["x : Rand‸om;", "Random"],
		["x : Num‸ber;", "Number"],
		["x : Arr‸ay;", "Array<Content>"],
		["x Number‸? : null;", "Nullable<Content>"],
		["x Nul‸lable<Number> : null;", "Nullable<Content>"],
		["x : Str‸ing;", "String"],
		["x : ma‸in;", "@Workspace.main() Null"],
		["x : \"a\".len‸gth();", "String.length() Number"],
		["x : \"a\".tri‸m();", "String.trim() String"],
		["x : \"a\".tri‸m('b');", "String.trim(value Character) String"],
		["x : \"a\".tri‸m;", "String.trim() String"],
		["x : \"a\".is_eq‸ual(1);", "Any.is_equal(other Any) Boolean"],
		["x : [1].fi‸ll(2, 0);", "Array<Number>.fill(value Number, start Number) Null"],
		["x : \"a\".index_o‸f('a');", "ImmutableArray<Character>.index_of(value Character) Nullable<Number>"],
		["x : 1 ‸+ 2;", "Number.[+](other Number) Number"],
		["x : 1 ‸+ (2);", "Number.[+](other Number) Number"],
		["x : ‸-1;", "Number.[-]() Number"],
		["x : ‸!true;", "Boolean.[!]() Boolean"],
		["x : 1 <‸= 2;", "Number.[<=](other Number) Boolean"],
		["x : 1 ‸= 2;", "Number.[=](other Any) Boolean"],
		["x : 1 !‸= 2;", "Number.[!=](other Any) Boolean"],
		["x : 1 <‸= 2;", "Number.[<=](other Number) Boolean"],
		["x : \"a\" >‸= \"b\";", "String.[>=](other String) Boolean"],
		["x : 3 <‸= true;", null],
		["x : 'a' ‸+ \"b\";", "Character.[+](other String) String"],
		["x : 'a' ‸+ 1;", "Character.[+](offset Number) Character"],
		["x : [1] ‸+ 2;", null],
		["x : \"a\" ‸.length();", null],
		["x : tru‸e + 1;", "Boolean"],
		["x : true ‸+ 1;", null],
		["x : mis‸sing;", null],
		["x : \"a\".miss‸ing();", null]
	])("%s shows %s", (source, expected) => {
		expect(HoverProbe.system(source)).toBe(expected);
	});

	it("names the module of an imported type", () => {
		expect(HoverProbe.text("from \"system\" use { Random };\nx : Rand‸om;")).toBe("```quartz\nRandom\n```\n_from \"system\"_");
	});

	it.each(["‸\"system\"", "\"sys‸tem\"", "\"system‸\""])("shows the module's types on %s of an import", (source) => {
		expect(HoverProbe.code(`from ${source} use { Random };`)).toBe("\"system\" {\n  Console\n  Random\n}");
	});

	it("shows nothing for an unknown module", () => {
		expect(HoverProbe.code("from \"fil‸es\" use { Reader };")).toBe(null);
	});

	it("counts the other overloads", () => {
		expect([HoverProbe.text("main() Null { x Number : 1;\ny : x.rou‸nd(); }"), HoverProbe.text("main() Null { x : Number.p‸i(); }"), HoverProbe.text("main() Null { x : \"a\".spl‸it(','); }")]).toEqual([
			"```quartz\nNumber.round() Number\n```\n_+1 overload_",
			"```quartz\nNumber.pi() Number\n```",
			"```quartz\nString.split(separator Character) Array<String>\n```\n_+3 overloads_"
		]);
	});

	it("shows workspace functions and variables before 0.8.0", () => {
		expect([HoverProbe.code("main() Null { wri‸te(1); }", "0.7.0"), HoverProbe.code("main() Null { x : p‸i; }", "0.7.0")]).toEqual(["@Workspace.write(arg_1 Any) Null", "pi Number"]);
	});

	it("shows != of a version that declares it", () => {
		expect(HoverProbe.code("main() Null { x : 1 !‸= 2; }", "0.8.1")).toBe("Number.[!=](arg_1 Any) Boolean");
	});

	it.each(["// a‸b", "/* a‸b */", "main() Null { } ‸ ", "main() Null { x : 1;‸ }"])("shows nothing at %j", (source) => {
		expect(HoverProbe.text(source)).toBe(null);
	});

	it("highlights exactly the word or sign it explains", () => {
		const source = "main() Null { x : 1 !‸= 2; }";
		const { script, position } = Quartz.at(source);
		const hover = HoverService.getHover(script, position);
		const range = hover?.range;
		if (range === undefined) throw new ReferenceError("Hover has no range");
		const { document } = script;
		expect(script.text.slice(document.offsetAt(range.start), document.offsetAt(range.end))).toBe("!=");
	});

	it.each(Quartz.versions)("%s gives a hover or nothing at every offset, never an error", (number) => {
		const text = "from \"system\" use { Math };\nmain(a Number) Null {\n\tx Array<Number?> : [1, 2];\n\tif (a >= 1 and !(a = 2) or a != 3) { y : \"v{a + 1}\".length() * -Number.pi(); }\n\tfor (i Number in Iterator.range(3)) Console.write(x[i]);\n}\n";
		const script = Quartz.open(text, number);
		const { document } = script;
		expect(() => Array.from({ length: text.length + 1 }, (item, offset) => HoverService.getHover(script, document.positionAt(offset)))).not.toThrow();
	});
});

//#region Header calls
class HeaderCalls {
	static #skipped: readonly string[] = ["Nullable"];

	static list(number: string): [string, string, string][] {
		const version = Quartz.version(number);
		const imports = Array.from(version.modules, module => `from "${module}" use { ${version.findTypes(module)?.join(", ")} };\n`).join(String.empty);
		const calls: [string, string, string][] = [];
		for (const name of version.types) {
			const definition = version.findType(name);
			if (definition === null || HeaderCalls.#skipped.includes(name)) continue;
			const type = new GenericType(name, definition.generics.map(generic => new GenericType("Number")));
			const receiver = definition.isTemplate ? "receiver" : name;
			const declaration = definition.isTemplate ? `\treceiver ${type};\n` : String.empty;
			for (const method of version.findMembers(type)?.operations ?? []) calls.push(HeaderCalls.#call(imports, declaration, `${receiver}.`, method));
		}
		for (const method of version.functions) calls.push(HeaderCalls.#call(imports, String.empty, String.empty, method));
		return calls;
	}

	static #call(imports: string, declaration: string, receiver: string, method: FunctionDefinition): [string, string, string] {
		const { name, parameters } = method;
		const declarations = parameters.map(({ type }, index) => `\targument${index} ${type};\n`).join(String.empty);
		const list = parameters.map((parameter, index) => `argument${index}`).join(", ");
		return [method.format(), `${imports}main() Null {\n${declaration}${declarations}\tx : ${receiver}‸${name}(${list});\n}`, method.format()];
	}
}
//#endregion

describe("HoverService on every built-in overload", () => {
	describe.each(Quartz.versions)("%s", (number) => {
		it.each(HeaderCalls.list(number))("%s", (label, source, expected) => {
			expect(HoverProbe.code(source, number)).toBe(expected);
		});
	});
});

describe("HoverService spacing (decision 0007)", () => {
	const fixtures: [string, string][] = [
		["0.9.0", "from \"system\" use { Random };\nmain(a Number, words Array<String>) Null {\n\tx Array<Number?> : [1, 2];\n\tif (a >= 1 and !(a = 2) or a != 3) { y : \"v\".length() * -Number.pi(); } else { z : 'a'; }\n\tfor (i Number in Iterator.range(3)) w : Random.shared().item(words).length() + x[i];\n\ts : String.join(\"+\", words);\n\treturn;\n}"],
		["0.7.0", "main(a Number) Null {\n\twrite(a + pi);\n\tx : range(1, 2);\n\tif (a != 1) { y : a.to_string(); }\n}"]
	];

	describe.each(fixtures)("%s", (number, fixture) => {
		it.each(Quartz.separators)("gives the same hover at every token with the separator %j", (separator) => {
			const [base, starts] = Quartz.respace(fixture, " ", number);
			const [variant, offsets] = Quartz.respace(fixture, separator, number);
			const original = Quartz.open(base, number);
			const spaced = Quartz.open(variant, number);
			const hover = (script: Script, offset: number) => Nullable.map(HoverService.getHover(script, script.document.positionAt(offset)), ({ contents }) => JSON.stringify(contents));
			expect(offsets.map(offset => hover(spaced, offset))).toEqual(starts.map(offset => hover(original, offset)));
		});
	});
});
