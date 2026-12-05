"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { Precedence, Token, TokenType } from "../src/models/token.js";

describe("Token shape", () => {
	it("spans its value from its start", () => {
		const token = new Token(TokenType.identifier, "name", 3);
		expect([token.start, token.end, token.type, token.value]).toEqual([3, 7, TokenType.identifier, "name"]);
	});

	it.each([
		[TokenType.identifier, "Number", true, true, true],
		[TokenType.identifier, "value", false, true, true],
		[TokenType.identifier, "_value", false, true, true],
		[TokenType.number, "12", false, false, true],
		[TokenType.operator, "+", false, false, false],
		[TokenType.literal, "Number", false, false, false],
		[TokenType.character, "'A'", false, false, false],
		[TokenType.opening, "\"", false, false, false],
		[TokenType.closing, "\"", false, false, false],
		[TokenType.hole, "{", false, false, false],
		[TokenType.keyword, "if", false, true, true]
	])("%s %j: type %s, name %s, word %s", (type, value, isType, isName, isWord) => {
		const token = new Token(type, value, 0);
		expect([token.isType, token.isName, token.isWord]).toEqual([isType, isName, isWord]);
	});

	it.each([
		[TokenType.comment, true],
		[TokenType.number, false],
		[TokenType.character, true],
		[TokenType.opening, true],
		[TokenType.literal, true],
		[TokenType.hole, true],
		[TokenType.closing, true],
		[TokenType.identifier, false],
		[TokenType.keyword, false],
		[TokenType.operator, false],
		[TokenType.bracket, false],
		[TokenType.separator, false]
	])("%s is text or comment: %s", (type, expected) => {
		const token = new Token(type, "x", 0);
		expect(token.isText || token.isComment).toBe(expected);
	});
});

describe("Token words", () => {
	it.each(["return", "in", "else", "and", "or"])("%s is a lead keyword", (value) => {
		expect(new Token(TokenType.keyword, value, 0).isLead).toBe(true);
	});

	it.each([[TokenType.keyword, "if"], [TokenType.keyword, "while"], [TokenType.identifier, "return"], [TokenType.keyword, "returns"]])("%s %s is not a lead", (type, value) => {
		expect(new Token(type, value, 0).isLead).toBe(false);
	});
});

describe("Token operators", () => {
	it.each([
		["|", Precedence.disjunction],
		["&", Precedence.conjunction],
		["=", Precedence.relation],
		["!=", Precedence.relation],
		["<", Precedence.relation],
		["<=", Precedence.relation],
		[">", Precedence.relation],
		[">=", Precedence.relation],
		["+", Precedence.additive],
		["-", Precedence.additive],
		["*", Precedence.multiplicative],
		["/", Precedence.multiplicative],
		["%", Precedence.multiplicative]
	])("%s has its level", (value, precedence) => {
		const token = new Token(TokenType.operator, value, 0);
		expect([token.isOperator, token.symbol, token.precedence]).toEqual([true, value, precedence]);
	});

	it.each(["!", ".", ":", "?"])("%s is an operator without a level", (value) => {
		const token = new Token(TokenType.operator, value, 0);
		expect([token.isOperator, token.precedence]).toEqual([true, null]);
	});

	it.each([["and", "&", Precedence.conjunction], ["or", "|", Precedence.disjunction]])("keyword %s works as %s", (value, symbol, precedence) => {
		const token = new Token(TokenType.keyword, value, 0);
		expect([token.isOperator, token.symbol, token.precedence]).toEqual([true, symbol, precedence]);
	});

	it.each(["and", "or"])("identifier %s is no operator", (value) => {
		const token = new Token(TokenType.identifier, value, 0);
		expect([token.isOperator, token.symbol, token.precedence]).toEqual([false, value, null]);
	});

	it.each([TokenType.literal, TokenType.character, TokenType.identifier])("a %s with an operator's text is no operator", (type) => {
		const token = new Token(type, "+", 0);
		expect([token.isOperator, token.precedence]).toEqual([false, null]);
	});
});

describe("Token brackets", () => {
	it.each([["{", 1], ["[", 1], ["}", -1], ["]", -1], ["(", 0], [")", 0]])("bracket %s has depth %i", (value, depth) => {
		expect(new Token(TokenType.bracket, value, 0).depth).toBe(depth);
	});

	it.each([TokenType.hole, TokenType.literal, TokenType.operator])("a %s brace has no depth", (type) => {
		expect(new Token(type, "{", 0).depth).toBe(0);
	});

	it("matches its value only outside text", () => {
		expect([new Token(TokenType.bracket, "{", 0).is("{"), new Token(TokenType.hole, "{", 0).is("{"), new Token(TokenType.literal, "{", 0).is("{"), new Token(TokenType.bracket, "{", 0).is("}")]).toEqual([true, false, false, false]);
	});
});

describe("Token.isOpenAt", () => {
	it("an opening quote is open right after it", () => {
		const token = new Token(TokenType.opening, "\"", 4);
		expect([3, 4, 5, 6].map(offset => token.isOpenAt(offset))).toEqual([false, false, true, false]);
	});

	it("a closing hole is open right after it, an opening hole never", () => {
		const closing = new Token(TokenType.hole, "}", 4);
		const opening = new Token(TokenType.hole, "{", 4);
		expect([closing.isOpenAt(5), closing.isOpenAt(4), opening.isOpenAt(5)]).toEqual([true, false, false]);
	});

	it("a literal is open inside and at its end", () => {
		const token = new Token(TokenType.literal, "abc", 4);
		expect([4, 5, 7, 8].map(offset => token.isOpenAt(offset))).toEqual([false, true, true, false]);
	});

	it("a closed comment is open inside only", () => {
		const token = new Token(TokenType.comment, "/* a */", 0);
		expect([0, 1, 6, 7].map(offset => token.isOpenAt(offset))).toEqual([false, true, true, false]);
	});

	it("an unclosed comment is open up to its end", () => {
		const token = new Token(TokenType.comment, "/* a", 0);
		expect([0, 1, 4, 5].map(offset => token.isOpenAt(offset))).toEqual([false, true, true, false]);
	});

	it("a line comment is open up to its end", () => {
		const token = new Token(TokenType.comment, "// a", 0);
		expect([0, 2, 4].map(offset => token.isOpenAt(offset))).toEqual([false, true, true]);
	});

	it("a closed character is open inside only, an unclosed one up to its end", () => {
		const closed = new Token(TokenType.character, "'a'", 0);
		const open = new Token(TokenType.character, "'a", 0);
		expect([closed.isOpenAt(2), closed.isOpenAt(3), open.isOpenAt(2)]).toEqual([true, false, true]);
	});

	it("a character with an escaped quote is closed", () => {
		const token = new Token(TokenType.character, "'\\''", 0);
		expect([token.isOpenAt(3), token.isOpenAt(4)]).toEqual([true, false]);
	});

	it.each([TokenType.identifier, TokenType.number, TokenType.bracket, TokenType.closing])("a %s is never open", (type) => {
		const token = new Token(type, "ab", 0);
		expect([0, 1, 2].some(offset => token.isOpenAt(offset))).toBe(false);
	});
});
