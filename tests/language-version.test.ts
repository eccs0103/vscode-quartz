"use strict";

import "adaptive-extender/node";
import { Nullable, Version } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType } from "../src/models/generic-type.js";
import { LanguageVersion } from "../src/models/language-version.js";
import { Token, TokenType } from "../src/models/token.js";
import { HeaderParser } from "../src/services/header-parser.js";
import { Quartz } from "./quartz.js";

describe("LanguageVersion keywords", () => {
	const basics = ["if", "else", "while", "for", "in", "break", "continue", "return", "true", "false", "null"];

	it.each(Quartz.versions)("%s knows the basic words", (number) => {
		const version = Quartz.version(number);
		expect(basics.every(word => version.isKeyword(word) && version.offers(word))).toBe(true);
	});

	it.each([["0.7.0", false], ["0.7.1", false], ["0.8.0", true], ["0.8.1", true], ["0.9.0", true]])("%s has modular words: %s", (number, expected) => {
		const version = Quartz.version(number);
		expect([version.isKeyword("use"), version.isKeyword("from"), version.hasModules]).toEqual([expected, expected, expected]);
	});

	it.each([["0.7.0", false], ["0.8.1", false], ["0.9.0", true]])("%s has recent words: %s", (number, expected) => {
		const version = Quartz.version(number);
		expect(["nan", "infinity", "and", "or"].map(word => version.isKeyword(word))).toEqual([expected, expected, expected, expected]);
		expect(version.hasHoles).toBe(expected);
	});

	it.each(Quartz.versions)("%s offers the reserved words without reading them as keywords", (number) => {
		const version = Quartz.version(number);
		expect(["this", "to", "as", "is"].map(word => [version.isKeyword(word), version.offers(word)])).toEqual([[false, true], [false, true], [false, true], [false, true]]);
	});

	it("knows every word of the language and nothing else", () => {
		expect([LanguageVersion.knows("this"), LanguageVersion.knows("and"), LanguageVersion.knows("value"), Quartz.version().isKeyword("value"), Quartz.version().offers("value")]).toEqual([true, true, false, false, false]);
	});
});

describe("LanguageVersion literal types", () => {
	it.each([
		["true", "Boolean"],
		["false", "Boolean"],
		["null", "Null"],
		["0", "Number"],
		["12.5", "Number"],
		["nan", null],
		["value", null],
		["", null]
	])("the text %j is %s", (literal, expected) => {
		expect(Nullable.map(LanguageVersion.typeOf(literal), type => `${type}`)).toBe(expected);
	});

	it.each([
		[TokenType.opening, "\"", "String"],
		[TokenType.literal, "abc", "String"],
		[TokenType.closing, "\"", "String"],
		[TokenType.character, "'a'", "Character"],
		[TokenType.number, "3", "Number"],
		[TokenType.keyword, "nan", "Number"],
		[TokenType.keyword, "infinity", "Number"],
		[TokenType.keyword, "true", "Boolean"],
		[TokenType.keyword, "null", "Null"],
		[TokenType.keyword, "if", null],
		[TokenType.identifier, "value", null],
		[TokenType.hole, "{", null],
		[TokenType.operator, "+", null]
	])("a %s token %j is %s", (type, value, expected) => {
		expect(Nullable.map(LanguageVersion.typeOf(new Token(type, value, 0)), known => `${known}`)).toBe(expected);
	});

	it.each([
		[TokenType.closing, "\"", true],
		[TokenType.character, "'a'", true],
		[TokenType.keyword, "true", true],
		[TokenType.keyword, "return", false],
		[TokenType.identifier, "value", true],
		[TokenType.number, "1", true],
		[TokenType.bracket, ")", true],
		[TokenType.bracket, "]", true],
		[TokenType.bracket, "}", false],
		[TokenType.bracket, "(", false],
		[TokenType.operator, "+", false],
		[TokenType.opening, "\"", false],
		[TokenType.literal, "x", false],
		[TokenType.hole, "}", false]
	])("a %s token %j ends a value: %s", (type, value, expected) => {
		expect(LanguageVersion.endsValue(new Token(type, value, 0))).toBe(expected);
	});
});

describe("LanguageVersion types and modules", () => {
	it("lists every built-in type but the workspace", () => {
		const { types } = Quartz.version("0.7.0");
		expect([types.includes("Workspace"), types.includes("Number"), types.includes("Array")]).toEqual([false, true, true]);
	});

	it("maps types to their modules in 0.9.0", () => {
		const version = Quartz.version("0.9.0");
		expect([Array.from(version.modules), version.findModule("Console"), version.findModule("Number"), version.findTypes("system"), version.findTypes("global"), version.findTypes("missing")]).toEqual([["system"], "system", null, ["Console", "Random"], null, null]);
	});

	it.each(["0.7.0", "0.7.1"])("%s has no modules", (number) => {
		const version = Quartz.version(number);
		expect([Array.from(version.modules), version.hasModules]).toEqual([[], false]);
	});

	it("finds a type or nothing", () => {
		const version = Quartz.version();
		expect([version.findType("Console")?.format(), version.findType("Missing")]).toEqual(["Console", null]);
	});

	it("is empty when made without headers", () => {
		const version = new LanguageVersion();
		expect([version.types, version.hasModules, version.hasHoles, version.functions, version.findMembers(new GenericType("Number"))]).toEqual([[], false, false, [], null]);
	});
});

describe("LanguageVersion lineage", () => {
	it("walks String through ImmutableArray<Character> to Any", () => {
		expect(Quartz.version().lineage(new GenericType("String")).map(([type]) => `${type}`)).toEqual(["String", "ImmutableArray<Character>", "Any"]);
	});

	it("substitutes generic parents", () => {
		const version = new LanguageVersion(new Version(0, 9, 0), [["global", new HeaderParser("Any {}\nBox<Item> from List<Item> {}\nList<Element> from Any {}").parse()]]);
		expect(version.lineage(new GenericType("Box", [new GenericType("Number")])).map(([type]) => `${type}`)).toEqual(["Box<Number>", "List<Number>", "Any"]);
	});

	it("stops on a cycle", () => {
		const version = new LanguageVersion(new Version(0, 9, 0), [["global", new HeaderParser("A from B {}\nB from A {}").parse()]]);
		expect(version.lineage(new GenericType("A")).map(([type]) => `${type}`)).toEqual(["A", "B"]);
	});

	it("is empty for an unknown type", () => {
		expect(Quartz.version().lineage(new GenericType("Missing"))).toEqual([]);
	});
});

describe("LanguageVersion members", () => {
	it("names the owner of own and inherited members", () => {
		const members = Quartz.version().findMembers(new GenericType("String"));
		expect([members?.findMethods("length")[0].format(), members?.findMethods("is_equal")[0].format(), members?.findMethods("contains")[0].format()]).toEqual(["String.length() Number", "Any.is_equal(other Any) Boolean", "String.contains(value String) Boolean"]);
	});

	it("keeps the nearest member of the same shape", () => {
		const members = Quartz.version().findMembers(new GenericType("String"));
		expect(members?.findMethods("to_string").map(method => method.format())).toEqual(["String.to_string() String"]);
	});

	it("keeps inherited overloads of another shape", () => {
		const members = Quartz.version().findMembers(new GenericType("String"));
		expect(members?.findMethods("index_of").map(method => method.format())).toEqual(["String.index_of(value String) Nullable<Number>", "String.index_of(value String, start Number) Nullable<Number>", "ImmutableArray<Character>.index_of(value Character) Nullable<Number>", "ImmutableArray<Character>.index_of(value Character, start Number) Nullable<Number>"]);
	});

	it("hides an inherited member with the same parameters, whatever its result", () => {
		const members = Quartz.version().findMembers(new GenericType("String"));
		expect(members?.findMethods("slice").map(method => method.format())).toEqual(["String.slice(start Number) String", "String.slice(start Number, end Number) String"]);
	});

	it("substitutes the arguments of the asked type", () => {
		const members = Quartz.version().findMembers(new GenericType("Array", [new GenericType("Number")]));
		expect(members?.findIndexer()?.format()).toBe("ImmutableArray<Number>.[](index Number) Number");
	});

	it("gives nothing for an unknown type", () => {
		expect(Quartz.version().findMembers(new GenericType("Missing"))).toBe(null);
	});
});

describe("LanguageVersion workspace", () => {
	it("adds the workspace functions and variables of 0.7.0", () => {
		const version = Quartz.version("0.7.0");
		expect([version.findFunctions("write")[0].format(), `${version.findVariable("pi", 0)?.type}`, version.findVariable("pi", Number.MAX_SAFE_INTEGER) !== null]).toEqual(["@Workspace.write(arg_1 Any) Null", "Number", true]);
	});

	it("names the workspace owner", () => {
		expect(LanguageVersion.workspace).toBe("@Workspace");
	});
});
