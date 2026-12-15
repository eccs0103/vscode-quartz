"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { type CompletionItem, CompletionItemKind } from "vscode-languageserver-types";
import { GenericType } from "../src/models/generic-type.js";
import { CompletionService } from "../src/services/completion-service.js";
import { type Script } from "../src/services/script.js";
import { Quartz } from "./quartz.js";

//#region Completion probe
class CompletionProbe {
	static items(source: string, number: string = "0.9.0", uri: string = "file:///test.qrz"): CompletionItem[] {
		const { script, position } = Quartz.at(source, number);
		const document = Quartz.document(script.text, uri);
		return CompletionService.getCompletions(Quartz.service(number).open(document), position);
	}

	static labels(source: string, number: string = "0.9.0"): string[] {
		return CompletionProbe.items(source, number).map(({ label }) => label);
	}

	static item(source: string, label: string, number: string = "0.9.0"): CompletionItem {
		const item = CompletionProbe.items(source, number).find(candidate => candidate.label === label);
		if (item === undefined) throw new ReferenceError(`Item ${label} is missing`);
		return item;
	}
}
//#endregion

describe("CompletionService places", () => {
	const types = ["Any", "Null", "Nullable", "Boolean", "Number", "Character", "String", "Sequence", "Array", "Function", "Type", "Template", "Iterator", "Console", "Random", "ImmutableArray"];
	const values = ["true", "false", "null", "nan", "infinity", "this"];
	const statements = [...values, "if", "while", "for", "return"];

	it("offers from at the top of a file with modules", () => {
		expect(CompletionProbe.labels("‸")).toEqual(["from"]);
	});

	it("offers nothing at the top of a file without modules", () => {
		expect(CompletionProbe.labels("‸", "0.7.0")).toEqual([]);
	});

	it.each([["from ‸", ["\"system\""]], ["from \"‸", ["system"]], ["from \"sy‸", ["system"]]])("offers modules at %j", (source, expected) => {
		expect(CompletionProbe.labels(source)).toEqual(expected);
	});

	it.each([
		["from \"system\" use { ‸", ["Console", "Random"]],
		["from \"system\" use { Console, ‸", ["Random"]],
		["from \"system\" use { Co‸", ["Console", "Random"]],
		["from \"system\" use { ‸ Console }", ["Random"]],
		["from \"system\" use { ‸, Random };", ["Console"]],
		["from \"files\" use { ‸", []]
	])("offers the types of the module at %j", (source, expected) => {
		expect(CompletionProbe.labels(source)).toEqual(expected);
	});

	it("offers types after a new name", () => {
		expect(CompletionProbe.labels("main() Null { x ‸").toSorted()).toEqual([...types, "to", "as", "is"].toSorted());
	});

	it("offers types inside a template", () => {
		expect(CompletionProbe.labels("main() Null { x Array<‸").toSorted()).toEqual(types.toSorted());
	});

	it("offers the statement words, the names in scope, the functions and the types in a block", () => {
		const labels = CompletionProbe.labels("count Number;\nmain(a Number) Null {\n\tb String;\n\t‸\n\tc Number;\n}");
		expect(labels.slice(0, statements.length)).toEqual(statements);
		expect([labels.includes("main"), labels.includes("a"), labels.includes("b"), labels.includes("count"), labels.includes("c"), types.every(type => labels.includes(type)), labels.includes("break"), labels.includes("else")]).toEqual([true, true, true, true, false, true, false, false]);
	});

	it("offers break and continue in a loop only", () => {
		const inside = CompletionProbe.labels("main() Null { while (true) { ‸ } }");
		const after = CompletionProbe.labels("main() Null { while (true) { } ‸ }");
		expect([inside.includes("break"), inside.includes("continue"), after.includes("break")]).toEqual([true, true, false]);
	});

	it("offers else after an if only", () => {
		expect([CompletionProbe.labels("main() Null { if (true) { } ‸ }").includes("else"), CompletionProbe.labels("main() Null { while (true) { } ‸ }").includes("else")]).toEqual([true, false]);
	});

	it("offers the logic and conversion words after a value", () => {
		expect(CompletionProbe.labels("main() Null { x : 1 ‸")).toEqual(["to", "as", "is", "and", "or"]);
	});

	it("offers only the conversion words after a value before 0.9.0", () => {
		expect(CompletionProbe.labels("main() Null { x : 1 ‸", "0.8.1")).toEqual(["to", "as", "is"]);
	});

	it.each(["0.8.1", "0.7.0"])("%s does not offer nan and infinity", (number) => {
		const labels = CompletionProbe.labels("main() Null { x : ‸", number);
		expect([labels.includes("nan"), labels.includes("infinity"), labels.includes("true")]).toEqual([false, false, true]);
	});

	it("offers in after a loop variable", () => {
		expect(CompletionProbe.labels("main() Null { for (x Number ‸")).toEqual(["in"]);
	});

	it.each([
		"// ‸",
		"/* ‸ */",
		"main() Null { x : \"a‸\"; }",
		"main() Null { x : '‸",
		"main() Null { x : 12‸",
		"main() Null { x : 1.5‸ }"
	])("offers nothing at %j", (source) => {
		expect(CompletionProbe.labels(source)).toEqual([]);
	});

	it("offers nothing in a header", () => {
		expect(CompletionProbe.items("Any { ‸", "0.9.0", "file:///global.header.qrz")).toEqual([]);
	});

	it("offers code in the braces of a text", () => {
		expect(CompletionProbe.labels("main() Null { x : \"{‸").slice(0, values.length)).toEqual(values);
	});

	it("replaces the word being typed", () => {
		expect(CompletionProbe.labels("main() Null { wh‸").slice(0, statements.length)).toEqual(statements);
	});
});

describe("CompletionService members", () => {
	it.each([
		["main() Null { x : \"a\".‸", "length", "String.length() Number"],
		["main() Null { x : [1, 2].‸", "fill", "Array<Number>.fill(value Number) Null"],
		["main() Null { x : 1.‸", "to_string", "Number.to_string() String"],
		["main() Null { x : 'a'.‸", "to_upper", "Character.to_upper() Character"],
		["main() Null { x : (1 = 2).‸", "to_string", "Boolean.to_string() String"]
	])("after %j offers %s", (source, label, detail) => {
		expect(CompletionProbe.item(source, label).detail).toBe(detail);
	});

	it("never offers operators as members", () => {
		expect(CompletionProbe.labels("main() Null { x : 1.‸").some(label => label.startsWith("["))).toBe(false);
	});

	it("offers each name once, with its first overload", () => {
		const labels = CompletionProbe.labels("main() Null { x : \"a\".‸");
		expect([labels.filter(label => label === "split").length, CompletionProbe.item("main() Null { x : \"a\".‸", "split").detail]).toEqual([1, "String.split(separator Character) Array<String>"]);
	});

	it.each([
		["from \"system\" use { Random };\nmain() Null { words Array<String> : [\"a\"];\nx : Random.item(words).‸", "length", true],
		["from \"system\" use { Random };\nmain() Null { words Array<String> : [\"a\"];\nx : Random.item(words).‸", "is_digit", false],
		["from \"system\" use { Random };\nmain() Null { x : Random.item(\"ab\").‸", "is_digit", true]
	])("after a call picked by argument types: %j offers %s: %s", (source, label, expected) => {
		expect(CompletionProbe.labels(source).includes(label)).toBe(expected);
	});

	it("marks operations as methods and data as fields", () => {
		const items = CompletionProbe.items("main() Null { x : \"a\".‸");
		expect(items.every(({ kind }) => kind === CompletionItemKind.Method)).toBe(true);
	});

	it("offers nothing after an unknown value", () => {
		expect(CompletionProbe.labels("main() Null { x : missing.‸")).toEqual([]);
	});
});

describe("CompletionService kinds and imports", () => {
	it("marks functions, variables and operation variables", () => {
		const source = "main(a Number, f Function) Null { ‸";
		expect([CompletionProbe.item(source, "main").kind, CompletionProbe.item(source, "a").kind, CompletionProbe.item(source, "f").kind, CompletionProbe.item(source, "if").kind, CompletionProbe.item(source, "Number").kind]).toEqual([CompletionItemKind.Function, CompletionItemKind.Variable, CompletionItemKind.Function, CompletionItemKind.Keyword, CompletionItemKind.Class]);
	});

	it("names the workspace owner of a workspace variable", () => {
		expect(CompletionProbe.item("main() Null { ‸", "pi", "0.7.0").detail).toBe("@Workspace.pi Number");
	});

	it("adds the import of a type from a module when there is none", () => {
		const item = CompletionProbe.item("main() Null { x : ‸", "Console");
		expect([item.detail, item.additionalTextEdits]).toEqual(["class Console, adds the import from \"system\"", [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: "from \"system\" use { Console };\n\n" }]]);
	});

	it("adds the type to a complete import of its module", () => {
		const item = CompletionProbe.item("from \"system\" use { Console };\nmain() Null { x : ‸", "Random");
		expect(item.additionalTextEdits).toEqual([{ range: { start: { line: 0, character: 27 }, end: { line: 0, character: 27 } }, newText: ", Random" }]);
	});

	it("adds a new line after the last complete import of another module", () => {
		const item = CompletionProbe.item("from \"other\" use { X };\nmain() Null { x : ‸", "Console");
		expect(item.additionalTextEdits).toEqual([{ range: { start: { line: 0, character: 23 }, end: { line: 0, character: 23 } }, newText: "\nfrom \"system\" use { Console };" }]);
	});

	it("adds the import above an unfinished one", () => {
		const item = CompletionProbe.item("from \"system\" use { Console\nmain() Null { x : ‸", "Random");
		expect(item.additionalTextEdits).toEqual([{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: "from \"system\" use { Random };\n" }]);
	});

	it("adds nothing for an imported type or a global one", () => {
		const imported = CompletionProbe.item("from \"system\" use { Console };\nmain() Null { x : ‸", "Console");
		const global = CompletionProbe.item("main() Null { x : ‸", "Number");
		expect([imported.additionalTextEdits, imported.detail, global.additionalTextEdits]).toEqual([undefined, "class Console", undefined]);
	});
});

describe("CompletionService robustness", () => {
	it.each(Quartz.versions)("%s gives a list at every offset, never an error", (number) => {
		const text = "from \"system\" use { Math, };\nmain(a Number) Null {\n\tx Array<Number?> : [1, 2];\n\tif (a >= 1 and !(a = 2) or a != 3) { y : \"v{a + 1}\".length() * -Math.pi(); } else { }\n\tfor (i Number in Iterator.range(3)) { Console.write(x[i]); break; }\n\t// c\n}\n";
		const script = Quartz.open(text, number);
		const { document } = script;
		expect(() => Array.from({ length: text.length + 1 }, (item, offset) => CompletionService.getCompletions(script, document.positionAt(offset)))).not.toThrow();
	});
});

describe("CompletionService after a number", () => {
	it("offers the words after a number once a space follows", () => {
		expect(CompletionProbe.labels("main() Null { x : 12 ‸")).toEqual(["to", "as", "is", "and", "or"]);
	});

	it("offers the members of a number after its dot", () => {
		expect(CompletionProbe.labels("main() Null { x : 12.‸").includes("to_string")).toBe(true);
	});
});

describe("CompletionService on every built-in type", () => {
	describe.each(Quartz.versions)("%s", (number) => {
		const version = Quartz.version(number);
		const imports = Array.from(version.modules, module => `from "${module}" use { ${version.findTypes(module)?.join(", ")} };\n`).join(String.empty);
		const rows = version.types.filter(name => name !== "Nullable").map((name) => {
			const definition = version.findType(name);
			const type = new GenericType(name, definition?.generics.map(generic => new GenericType("Number")) ?? []);
			const members = version.findMembers(type);
			const expected = Array.from(new Set([...members?.operations.map(({ name: method }) => method) ?? [], ...members?.fields.map(({ name: field }) => field) ?? []]));
			const receiver = definition?.isTemplate === true ? `\treceiver ${type};\n\tx : receiver.‸` : `\tx : ${name}.‸`;
			return [name, `${imports}main() Null {\n${receiver}`, expected] as const;
		});

		it.each(rows)("%s offers exactly its members", (name, source, expected) => {
			expect(CompletionProbe.labels(source, number)).toEqual(expected);
		});
	});
});

describe("CompletionService spacing (decision 0007)", () => {
	const fixtures: [string, string][] = [
		["0.9.0", "from \"system\" use { Random };\nmain(a Number, words Array<String>) Null {\n\tx Array<Number?> : [1, 2];\n\tif (a >= 1 and !(a = 2) or a != 3) { y : \"v\".length() * -Number.pi(); } else { z : 'a'; }\n\tfor (i Number in Iterator.range(3)) w : Random.shared().item(words).length() + x[i];\n\treturn;\n}"],
		["0.7.0", "main(a Number) Null {\n\twrite(a + pi);\n\tif (a != 1) { y : a.to_string(); }\n}"]
	];

	describe.each(fixtures)("%s", (number, fixture) => {
		it.each(Quartz.separators)("gives the same list after every token with the separator %j", (separator) => {
			const [base, starts] = Quartz.respace(fixture, " ", number);
			const [variant, offsets] = Quartz.respace(fixture, separator, number);
			const original = Quartz.open(base, number);
			const spaced = Quartz.open(variant, number);
			const touches = spaced.tokens.map((token, index) => spaced.tokens[index + 1]?.start === token.end && spaced.tokens[index + 1].isName);
			const ends = (script: Script, list: number[]) => list.map((offset, index) => CompletionService.getCompletions(script, script.document.positionAt(offset + script.tokens[index].value.length)).map(({ label, detail }) => `${label} ${detail}`).join("|")).filter((item, index) => !touches[index]);
			expect(ends(spaced, offsets)).toEqual(ends(original, starts));
		});
	});
});
