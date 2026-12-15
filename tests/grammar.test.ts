"use strict";

import "adaptive-extender/node";
import { Field, Model, URI } from "adaptive-extender/node";
import FileSystem from "node:fs";
import Oniguruma from "vscode-oniguruma";
import TextMate from "vscode-textmate";
import { beforeAll, describe, expect, it } from "vitest";

//#region Manifest
export interface GrammarContributionScheme {
	tokenTypes: Record<string, string>;
}

export class GrammarContribution extends Model {
	@Field(Map.AsRecord(String), { name: "tokenTypes" })
	types: Map<string, string>;

	get selectors(): string[] {
		return Array.from(this.types.keys());
	}

	static matches(selector: string, scopes: readonly string[]): boolean {
		let index = 0;
		for (const part of selector.split(" ")) {
			while (index < scopes.length && scopes[index] !== part && !scopes[index].startsWith(`${part}.`)) index++;
			if (index === scopes.length) return false;
			index++;
		}
		return true;
	}

	kindOf(scopes: readonly string[]): string | null {
		const { types } = this;
		let best: string | null = null;
		for (const selector of types.keys()) {
			if (!GrammarContribution.matches(selector, scopes)) continue;
			if (best === null || selector.split(" ").length > best.split(" ").length) best = selector;
		}
		return best === null ? null : types.get(best) ?? null;
	}
}

export interface SemanticScopesScheme {
	scopes: Record<string, string[]>;
}

export class SemanticScopes extends Model {
	@Field(Map.AsRecord(Array.Of(String)), { name: "scopes" })
	scopes: Map<string, string[]>;

	get selectors(): string[] {
		return Array.from(this.scopes.values()).flat();
	}
}

export interface ContributionsScheme {
	grammars: GrammarContributionScheme[];
	semanticTokenScopes: SemanticScopesScheme[];
}

export class Contributions extends Model {
	@Field(Array.Of(GrammarContribution), { name: "grammars" })
	grammars: GrammarContribution[];

	@Field(Array.Of(SemanticScopes), { name: "semanticTokenScopes" })
	semantics: SemanticScopes[];

	get selectors(): string[] {
		return [...this.grammars.flatMap(grammar => grammar.selectors), ...this.semantics.flatMap(semantic => semantic.selectors)];
	}

	get grammar(): GrammarContribution {
		const [grammar] = this.grammars;
		if (grammar === undefined) throw new ReferenceError("package.json contributes no grammar");
		return grammar;
	}
}

export interface ManifestScheme {
	contributes: ContributionsScheme;
}

export class Manifest extends Model {
	@Field(Contributions, { name: "contributes" })
	contributions: Contributions;
}
//#endregion

//#region Grammar probe
class GrammarProbe {
	static #root: URI = new URI("../", import.meta.url);
	static #grammar: TextMate.IGrammar | null = null;

	static #read(path: string): string {
		return FileSystem.readFileSync(new URI(path, GrammarProbe.#root).toPath(), "utf8");
	}

	static async load(): Promise<void> {
		const root = GrammarProbe.#root;
		const wasm = FileSystem.readFileSync(new URI("node_modules/vscode-oniguruma/release/onig.wasm", root).toPath());
		await Oniguruma.loadWASM({ data: wasm });
		const library: TextMate.IOnigLib = {
			createOnigScanner: sources => new Oniguruma.OnigScanner(sources),
			createOnigString: text => new Oniguruma.OnigString(text)
		};
		const path = new URI("syntaxes/qrz.tmLanguage.json", root).toPath();
		const registry = new TextMate.Registry({
			onigLib: Promise.resolve(library),
			loadGrammar: async (scope) => {
				void scope;
				return TextMate.parseRawGrammar(GrammarProbe.#read("syntaxes/qrz.tmLanguage.json"), path);
			}
		});
		GrammarProbe.#grammar = await registry.loadGrammar("source.qrz");
	}

	static get manifest(): Manifest {
		return Manifest.import(JSON.parse(GrammarProbe.#read("package.json")), "package.json");
	}

	static tokens(text: string): TextMate.IToken[][] {
		const grammar = GrammarProbe.#grammar;
		if (grammar === null) throw new ReferenceError("Grammar is not loaded");
		let stack = TextMate.INITIAL;
		const lines: TextMate.IToken[][] = [];
		for (const line of text.split("\n")) {
			const { tokens, ruleStack } = grammar.tokenizeLine(line, stack);
			lines.push(tokens);
			stack = ruleStack;
		}
		return lines;
	}

	static scopes(text: string, piece: string, occurrence: number = 1): string[] | null {
		const lines = text.split("\n");
		const tokens = GrammarProbe.tokens(text);
		let found = 0;
		for (const [number, line] of lines.entries()) {
			for (const { startIndex, endIndex, scopes } of tokens[number]) {
				if (line.slice(startIndex, endIndex) !== piece) continue;
				found++;
				if (found === occurrence) return scopes;
			}
		}
		return null;
	}

	static scope(text: string, piece: string, occurrence: number = 1): string | null {
		return GrammarProbe.scopes(text, piece, occurrence)?.at(-1) ?? null;
	}

	static kinds(text: string): (string | null)[] {
		const { grammar } = GrammarProbe.manifest.contributions;
		const [tokens] = GrammarProbe.tokens(text);
		const open = text.indexOf("{");
		const close = text.lastIndexOf("}");
		return tokens.filter(({ startIndex }) => startIndex >= open && startIndex <= close).map(({ scopes }) => grammar.kindOf(scopes));
	}
}
//#endregion

describe("Grammar", () => {
	beforeAll(async () => {
		await GrammarProbe.load();
	});

	it.each([
		["// note", "// note", "comment.line.double-slash.qrz"],
		["/* a */ x", " a ", "comment.block.qrz"],
		["x : \"ab\";", "ab", "string.quoted.double.qrz"],
		["x : \"ab", "b", "invalid.illegal.newline.qrz"],
		["x : 'a';", "a", "string.quoted.single.qrz"],
		["x : \"a\\nb\";", "\\n", "constant.character.escape.qrz"],
		["x : \"a\\{b\";", "\\{", "constant.character.escape.qrz"],
		["x : \"a\\qb\";", "\\q", "invalid.illegal.escape.qrz"],
		["from \"system\" use { Console };", "from", "keyword.control.import.qrz"],
		["from \"system\" use { Console };", "\"system\"", "string.quoted.double.qrz"],
		["from \"system\" use { Console };", "use", "keyword.control.import.qrz"],
		["from \"system\" use { Console };", "Console", "entity.name.type.qrz"],
		["from \"system\" use { Console };", "{", "punctuation.brace.curly.qrz"],
		["from Math use { pi }", "pi", "entity.name.function.qrz"],
		["if (a) { } else { }", "else", "keyword.control.qrz"],
		["for (i Number in x) { break; continue; }", "in", "keyword.control.qrz"],
		["return x;", "return", "keyword.control.qrz"],
		["x to y", "to", "keyword.control.qrz"],
		["a and b or c", "or", "keyword.operator.expression.qrz"],
		["x : this;", "this", "variable.language.this.qrz"],
		["x : null;", "null", "constant.language.null.qrz"],
		["x : true;", "true", "constant.language.boolean.qrz"],
		["x : nan;", "nan", "constant.language.numeric.qrz"],
		["x Number;", "Number", "entity.name.type.qrz"],
		["x.length();", "length", "entity.name.function.method.qrz"],
		["x.size;", "size", "variable.other.readwrite.property.qrz"],
		["main();", "main", "entity.name.function.qrz"],
		["count;", "count", "variable.other.readwrite.qrz"],
		["x : 1.5;", "1.5", "constant.numeric.qrz"],
		["a <= b", "<=", "keyword.operator.comparison.qrz"],
		["!a", "!", "keyword.operator.logical.qrz"],
		["a % b", "%", "keyword.operator.arithmetic.qrz"],
		["x : 1, 2;", ":", "keyword.operator.assignment.qrz"],
		["x : 1, 2;", ",", "punctuation.separator.comma.qrz"],
		["x : 1;", ";", "punctuation.terminator.statement.qrz"]
	])("colours %j: %j is %s", (text, piece, expected) => {
		expect(GrammarProbe.scope(text, piece)).toBe(expected);
	});
});

describe("Grammar data in a text (decision 0015)", () => {
	beforeAll(async () => {
		await GrammarProbe.load();
	});

	it.each([
		["\"a{count}b\"", "{", 1, "punctuation.section.embedded.begin.qrz"],
		["\"a{count}b\"", "}", 1, "punctuation.section.embedded.end.qrz"],
		["\"a{count}b\"", "count", 1, "variable.other.readwrite.qrz"],
		["\"a{count}b\"", "b", 1, "string.quoted.double.qrz"],
		["\"{x + 1}\"", "1", 1, "constant.numeric.qrz"],
		["\"{a.b()}\"", "b", 1, "entity.name.function.method.qrz"],
		["\"{f(\"in\")}\"", "in", 1, "string.quoted.double.qrz"],
		["\"{x /* c */}\"", " c ", 1, "comment.block.qrz"],
		["\"{ {1} }x\"", "x", 1, "string.quoted.double.qrz"],
		["\"{ {1} }x\"", "}", 2, "punctuation.section.embedded.end.qrz"],
		["'{'", "{", 1, "string.quoted.single.qrz"]
	])("colours %j: %j number %i is %s", (text, piece, occurrence, expected) => {
		expect(GrammarProbe.scope(text, piece, occurrence)).toBe(expected);
	});

	it("puts the code in the braces inside an embedded scope", () => {
		expect(GrammarProbe.scopes("\"a{count}b\"", "count")).toEqual(["source.qrz", "string.quoted.double.qrz", "meta.interpolation.qrz", "meta.embedded.line.qrz", "variable.other.readwrite.qrz"]);
	});

	it("ends an unclosed brace with its line", () => {
		expect(GrammarProbe.scope("x : \"{a\ny : 1;", "y")).toBe("variable.other.readwrite.qrz");
	});
});

describe("Grammar and package.json", () => {
	beforeAll(async () => {
		await GrammarProbe.load();
	});

	it("produces every scope that package.json names", () => {
		const text = "from \"system\" use { Console };\nmain(a Number) Null {\n\tx : a.size + a.length() + count;\n\ty : \"v{a + 1} {f(\"s\") /* c */}\";\n}";
		const stacks = GrammarProbe.tokens(text).flat().map(({ scopes }) => scopes);
		const unmatched = GrammarProbe.manifest.contributions.selectors.filter(selector => !stacks.some(scopes => GrammarContribution.matches(selector, scopes)));
		expect(unmatched).toEqual([]);
	});

	it.each([
		["\"a{}b\"", ["other", "other"]],
		["\"a{x}b\"", ["other", "other", "other"]],
		["\"{f(\"s\")}\"", ["other", "other", "other", "string", "string", "string", "other", "other"]],
		["\"{x /* c */}\"", ["other", "other", "other", "comment", "comment", "comment", "other"]]
	])("tells VS Code that the braces of %j and the code in them are code", (text, expected) => {
		expect(GrammarProbe.kinds(text)).toEqual(expected);
	});
});
