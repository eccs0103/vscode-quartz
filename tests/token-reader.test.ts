"use strict";

import "adaptive-extender/node";
import { Nullable } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { type Token } from "../src/models/token.js";
import { Lexer } from "../src/services/lexer.js";
import { BackwardReader, DeclarationReader, ForwardReader, TokenReader } from "../src/services/token-reader.js";
import { Quartz } from "./quartz.js";

//#region Reader fixture
class ReaderFixture {
	static tokens(code: string): Token[] {
		return new Lexer(code).tokenize(Quartz.version("0.9.0")).filter(({ isComment }) => !isComment);
	}

	static at(code: string, value: string, occurrence: number = 0): number {
		const tokens = ReaderFixture.tokens(code);
		const indices = tokens.flatMap(({ value: candidate }, index) => candidate === value ? [index] : []);
		const index = indices.at(occurrence);
		if (index === undefined) throw new ReferenceError(`Token ${value} is missing`);
		return index;
	}

	static rest(reader: TokenReader): string {
		return reader.tokens.slice(reader.cursor).map(({ value }) => value).join(" ");
	}
}
//#endregion

describe("TokenReader", () => {
	it("cannot be made directly", () => {
		expect(() => new TokenReader([], 0, 1)).toThrow(TypeError);
	});

	it("peeks, takes and advances", () => {
		const reader = new ForwardReader(ReaderFixture.tokens("a b ;"));
		expect([reader.peek()?.value, reader.peek(1)?.value, reader.peek(9), reader.take("b"), reader.take("a")?.value, reader.takeWord()?.value, reader.takeWord(), reader.advance()?.value, reader.advance(), reader.isEnd]).toEqual(["a", "b", null, null, "a", "b", null, ";", null, true]);
	});

	it("never takes a word from text", () => {
		const reader = new ForwardReader(ReaderFixture.tokens("\"a\""), 1);
		expect([reader.takeWord(), reader.isAt("a")]).toEqual([null, false]);
	});

	it.each([
		["f(a(b)c)d", "d"],
		["f(a(b c", null],
		["f()x", "x"]
	])("pairs brackets forward in %j", (code, expected) => {
		const reader = new ForwardReader(ReaderFixture.tokens(code), 1);
		const closing = reader.takePaired("(", ")");
		expect(closing === null ? null : reader.peek()?.value ?? null).toBe(expected);
	});

	it("pairs brackets backward", () => {
		const tokens = ReaderFixture.tokens("x f(a(b)c)");
		const reader = new BackwardReader(tokens, tokens.length - 1);
		reader.takePaired(")", "(");
		expect(reader.peek()?.value).toBe("f");
	});
});

describe("TokenReader.skipText", () => {
	it.each([
		["\"a\" x", "x"],
		["\"\" x", "x"],
		["\"a{b}c\" x", "x"],
		["\"a{\"b{c}d\"}e\" x", "x"],
		["\"a{f(\"}\")}b\" x", "x"]
	])("steps forward over %j", (code, expected) => {
		const reader = new ForwardReader(ReaderFixture.tokens(code));
		reader.skipText();
		expect(reader.peek()?.value).toBe(expected);
	});

	it("stops where an unclosed text ends", () => {
		const reader = new ForwardReader(ReaderFixture.tokens("\"abc\nx"));
		reader.skipText();
		expect(reader.peek()?.value).toBe("x");
	});

	it("reads to the end after a hole that never closes (invalid code, marked by the lexer)", () => {
		const reader = new ForwardReader(ReaderFixture.tokens("\"a{b\nx"));
		reader.skipText();
		expect(ReaderFixture.rest(reader)).toBe(String.empty);
	});

	it.each([
		["x \"a\"", "x"],
		["x \"a{b}c\"", "x"],
		["x \"a{\"b{c}d\"}e\"", "x"]
	])("steps backward over %j", (code, expected) => {
		const tokens = ReaderFixture.tokens(code);
		const reader = new BackwardReader(tokens, tokens.length - 1);
		reader.skipText();
		expect(reader.peek()?.value).toBe(expected);
	});

	it("does nothing but advance on code", () => {
		const reader = new ForwardReader(ReaderFixture.tokens("a b"));
		reader.skipText();
		expect(reader.peek()?.value).toBe("b");
	});
});

describe("ForwardReader", () => {
	it.each([
		["a.b(c)[d].e f", "f"],
		["(a + b).c f", "f"],
		["[1, 2].length() f", "f"],
		["\"t{x}\".length() f", "f"],
		["a + b", "+"],
		["a.", null],
		["+ a", "+"]
	])("skips the operand %j", (code, expected) => {
		const reader = new ForwardReader(ReaderFixture.tokens(code));
		reader.skipOperand();
		expect(reader.peek()?.value ?? null).toBe(expected);
	});

	it.each([
		["f", null],
		["()", 0],
		["(a)", 1],
		["(a, b)", 2],
		["(a, f(b, c), [d, e], \"x, y\")", 4],
		["(a, ", 2],
		["(,)", 2]
	])("counts the arguments of %j", (code, expected) => {
		expect(new ForwardReader(ReaderFixture.tokens(code)).countArguments()).toBe(expected);
	});

	it.each([
		["a b, c", 1, ", c"],
		["a(b, c) d)", 0, ")"],
		["\"a, b\" c", 0, ""],
		["[a, b], c", 1, ", c"]
	])("skips the item %j", (code, commas, rest) => {
		const reader = new ForwardReader(ReaderFixture.tokens(code));
		reader.skipItem();
		expect(ReaderFixture.rest(reader)).toBe(rest);
		void commas;
	});

	it("counts the commas of a list", () => {
		expect(new ForwardReader(ReaderFixture.tokens("a, b(c, d), [e, f], g)")).countCommas()).toBe(3);
	});
});

describe("DeclarationReader", () => {
	it.each([
		["Number", "Number"],
		["Number?", "Nullable<Number>"],
		["Array<Number?>?", "Nullable<Array<Nullable<Number>>>"],
		["Map<String, Array<Number>>", "Map<String, Array<Number>>"],
		["Array<", "Array"],
		["", ""],
		["123", ""]
	])("reads the type %j", (code, expected) => {
		expect(`${new DeclarationReader(ReaderFixture.tokens(code)).readType()}`).toBe(expected);
	});

	it("reads a declaration, or nothing without a name", () => {
		expect([new DeclarationReader(ReaderFixture.tokens("value Number")).readDeclaration()?.format(), new DeclarationReader(ReaderFixture.tokens("1 Number")).readDeclaration()]).toEqual(["value Number", null]);
	});

	it.each([
		["(a Number, b String?) x", ["a Number", "b Nullable<String>"], "x"],
		["() x", [], "x"],
		["(a, b) x", ["a", "b"], "x"],
		["(a Number", ["a Number"], ""],
		["x", [], "x"],
		["(1, a Number) x", ["a Number"], "x"]
	])("reads the parameters %j", (code, expected, rest) => {
		const reader = new DeclarationReader(ReaderFixture.tokens(code));
		expect([reader.readParameters().map(parameter => parameter.format()), ReaderFixture.rest(reader)]).toEqual([expected, rest]);
	});

	it("reads names and stops at a value", () => {
		const reader = new DeclarationReader(ReaderFixture.tokens("a ; b"));
		expect([reader.isName(), reader.isName(1), reader.takeName()?.value, reader.takeName(), reader.takeUntil("b").map(({ value }) => value), reader.isEnd]).toEqual([true, false, "a", null, [";"], true]);
	});

	it("finds the start of each closing brace, skipping holes", () => {
		const code = "{ \"{a}\" { } } {";
		const tokens = ReaderFixture.tokens(code);
		const offsets = [0, ReaderFixture.at(code, "{", 2), tokens.length - 1].map((cursor) => {
			const reader = new DeclarationReader(tokens, cursor);
			return reader.findClosing();
		});
		expect(offsets).toEqual([code.lastIndexOf("}"), code.indexOf("}", code.indexOf("{ }")), Infinity]);
	});
});

describe("BackwardReader", () => {
	it.each([
		["Array<Number>", "Array<Number>"],
		["Map<String, Array<Number?>>", "Map<String, Array<Nullable<Number>>>"],
		["1 > 2", null]
	])("reads the generic that ends %j", (code, expected) => {
		const tokens = ReaderFixture.tokens(code);
		const type = new BackwardReader(tokens, tokens.length - 1).readGeneric();
		expect(Nullable.map(type, known => `${known}`)).toBe(expected);
	});

	it.each([
		["x Array<Number, ", "Array"],
		["x Array<Map<A, B>, ", "Array"],
		["x Array<", "Array"],
		["a < b + ", null],
		["a <", "a"]
	])("finds the generic around the end of %j", (code, expected) => {
		const tokens = ReaderFixture.tokens(code);
		expect(new BackwardReader(tokens, tokens.length - 1).findGeneric()?.value ?? null).toBe(expected);
	});

	it("finds the template before a closing angle", () => {
		const tokens = ReaderFixture.tokens("x Array<Number>");
		expect(new BackwardReader(tokens, tokens.length - 1).findTemplate()?.value).toBe("Array");
	});

	it.each([
		["f(a, b", true, "f"],
		["f(a, g(b), [c, d], ", true, "f"],
		["f(a) b", false, null],
		["f(a, { b", false, null],
		["{ f(a } g", false, null],
		["f(\"(\", ", true, "f"],
		["f[a(", true, "a"],
		["a", false, null]
	])("finds the call around the end of %j", (code, found, name) => {
		const tokens = ReaderFixture.tokens(code);
		const reader = new BackwardReader(tokens, tokens.length - 1);
		const isCall = reader.skipToCall();
		expect([isCall, isCall ? reader.peek()?.value : null]).toEqual([found, name]);
	});
});
