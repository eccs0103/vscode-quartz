"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { TokenType } from "../src/models/token.js";
import { Lexer } from "../src/services/lexer.js";
import { Quartz } from "./quartz.js";

//#region Lexer probe
class LexerProbe {
	static tokens(code: string, number: string = "0.9.0"): string[] {
		return new Lexer(code).tokenize(Quartz.version(number)).map(({ type, value }) => `${type} ${value}`);
	}

	static issues(code: string, number: string = "0.9.0"): string[] {
		const lexer = new Lexer(code);
		lexer.tokenize(Quartz.version(number));
		return lexer.issues.map(({ message, span }) => `${message} @${span.start}-${span.end}`);
	}
}
//#endregion

describe("Lexer code", () => {
	it("reads every kind of code token", () => {
		expect(LexerProbe.tokens("value Number : (1.5 + 2) * [a][0];")).toEqual([
			"Identifier value", "Identifier Number", "Operator :", "Bracket (", "Number 1.5", "Operator +", "Number 2", "Bracket )", "Operator *", "Bracket [", "Identifier a", "Bracket ]", "Bracket [", "Number 0", "Bracket ]", "Separator ;"
		]);
	});

	it.each(["=", "!=", "<", "<=", ">", ">=", "!", "+", "-", "*", "/", "%", ":", "?", "."])("reads the operator %s whole", (operator) => {
		expect(LexerProbe.tokens(`a${operator}b`)).toEqual(["Identifier a", `Operator ${operator}`, "Identifier b"]);
	});

	it("reads == as two signs", () => {
		expect(LexerProbe.tokens("a==b")).toEqual(["Identifier a", "Operator =", "Operator =", "Identifier b"]);
	});

	it("reads a number with a dot but no digits as a number and a dot", () => {
		expect(LexerProbe.tokens("1.x")).toEqual(["Number 1", "Operator .", "Identifier x"]);
	});

	it.each([["0.9.0", ["Keyword if", "Keyword and", "Keyword nan", "Keyword from"]], ["0.8.0", ["Keyword if", "Identifier and", "Identifier nan", "Keyword from"]], ["0.7.0", ["Keyword if", "Identifier and", "Identifier nan", "Identifier from"]]])("%s reads keywords by version", (number, expected) => {
		expect(LexerProbe.tokens("if and nan from", number)).toEqual(expected);
	});

	it("reads reserved words as names", () => {
		expect(LexerProbe.tokens("this to as is")).toEqual(["Identifier this", "Identifier to", "Identifier as", "Identifier is"]);
	});

	it("reads an empty text", () => {
		expect([LexerProbe.tokens(String.empty), LexerProbe.issues(String.empty)]).toEqual([[], []]);
	});

	it("skips every kind of space", () => {
		expect(LexerProbe.tokens(" \ta\r\n\tb\rc\n")).toEqual(["Identifier a", "Identifier b", "Identifier c"]);
	});
});

describe("Lexer names and digits by version", () => {
	it("reads Unicode names and digits before 0.9.0", () => {
		expect(LexerProbe.tokens("café ٣", "0.8.1")).toEqual(["Identifier café", "Number ٣"]);
	});

	it("refuses Unicode names and digits from 0.9.0", () => {
		expect([LexerProbe.tokens("café"), LexerProbe.issues("café ٣")]).toEqual([["Identifier caf"], ["Unexpected character 'é' @3-4", "Unexpected character '٣' @5-6"]]);
	});

	it("refuses & and | only from 0.9.0", () => {
		expect([LexerProbe.issues("a & b | c"), LexerProbe.issues("a & b | c", "0.8.1")]).toEqual([["Unexpected character '&' @2-3", "Unexpected character '|' @6-7"], []]);
	});

	it("refuses an unknown character and goes on", () => {
		expect([LexerProbe.tokens("a # b"), LexerProbe.issues("a # b")]).toEqual([["Identifier a", "Identifier b"], ["Unexpected character '#' @2-3"]]);
	});
});

describe("Lexer comments", () => {
	it.each([
		["// line\na", ["Comment // line", "Identifier a"]],
		["/* block */a", ["Comment /* block */", "Identifier a"]],
		["/* two\nlines */a", ["Comment /* two\nlines */", "Identifier a"]],
		["/* open", ["Comment /* open"]],
		["a // tail", ["Identifier a", "Comment // tail"]],
		["a/b", ["Identifier a", "Operator /", "Identifier b"]],
		["/**/", ["Comment /**/"]]
	])("reads %j", (code, expected) => {
		expect(LexerProbe.tokens(code)).toEqual(expected);
	});
});

describe("Lexer characters", () => {
	it.each(["'a'", "'\\n'", "'\\t'", "'\\r'", "'\\0'", "'\\\\'", "'\\\"'", "'\\''", "'\\{'", "'\\}'", "' '"])("accepts %s", (code) => {
		expect([LexerProbe.tokens(code), LexerProbe.issues(code)]).toEqual([[`Character ${code}`], []]);
	});

	it.each([["''", 0], ["'ab'", 0], ["'\\q'", 0], ["'a", 0]])("refuses %s at its quote", (code, start) => {
		expect(LexerProbe.issues(code)).toEqual([`Unexpected character ''' @${start}-${start + 1}`]);
	});

	it("accepts any escape before 0.9.0", () => {
		expect(LexerProbe.issues("'\\q'", "0.8.1")).toEqual([]);
	});

	it("ends an unclosed character at the line end", () => {
		expect(LexerProbe.tokens("'a\nb")).toEqual(["Character 'a", "Identifier b"]);
	});
});

describe("Lexer texts", () => {
	it("reads a plain text", () => {
		expect(LexerProbe.tokens("\"Hello\"")).toEqual(["Opening \"", "Literal Hello", "Closing \""]);
	});

	it("reads an empty text", () => {
		expect(LexerProbe.tokens("\"\"")).toEqual(["Opening \"", "Closing \""]);
	});

	it("reads code in braces from 0.9.0", () => {
		expect(LexerProbe.tokens("\"Hi {user.name}!\"")).toEqual(["Opening \"", "Literal Hi ", "Hole {", "Identifier user", "Operator .", "Identifier name", "Hole }", "Literal !", "Closing \""]);
	});

	it("reads braces as text before 0.9.0", () => {
		expect(LexerProbe.tokens("\"Hi {name}\"", "0.8.1")).toEqual(["Opening \"", "Literal Hi {name}", "Closing \""]);
	});

	it("reads a block and a text inside a hole", () => {
		expect(LexerProbe.tokens("\"{ f({ }) + \"in{x}\" }\"")).toEqual(["Opening \"", "Hole {", "Identifier f", "Bracket (", "Bracket {", "Bracket }", "Bracket )", "Operator +", "Opening \"", "Literal in", "Hole {", "Identifier x", "Hole }", "Closing \"", "Hole }", "Closing \""]);
	});

	it("keeps escaped quotes and braces in the literal", () => {
		expect(LexerProbe.tokens("\"a\\\"b\\{c\"")).toEqual(["Opening \"", "Literal a\\\"b\\{c", "Closing \""]);
	});

	it("refuses an unknown escape from 0.9.0 only", () => {
		expect([LexerProbe.issues("\"a\\qb\\n\""), LexerProbe.issues("\"a\\qb\"", "0.8.1")]).toEqual([["Unexpected character '\\' @2-3"], []]);
	});

	it("ends an unclosed text at the line end and refuses its quote", () => {
		expect([LexerProbe.tokens("\"abc\nx"), LexerProbe.issues("\"abc\nx")]).toEqual([["Opening \"", "Literal abc", "Identifier x"], ["Unexpected character '\"' @0-1"]]);
	});

	it("refuses an unclosed text at the end of the file", () => {
		expect(LexerProbe.issues("\"abc")).toEqual(["Unexpected character '\"' @0-1"]);
	});

	it("refuses an unclosed hole by its brace", () => {
		expect(LexerProbe.issues("\"a{b\nc")).toEqual(["Unmatched bracket '{' @2-3"]);
	});

	it("refuses an unclosed hole with a CRLF line end", () => {
		expect(LexerProbe.issues("\"a{b\r\nc")).toEqual(["Unmatched bracket '{' @2-3"]);
	});

	it("refuses the outer hole of nested unclosed texts", () => {
		expect(LexerProbe.issues("\"{\"{x\n")).toEqual(["Unmatched bracket '{' @1-2"]);
	});

	it("lets a hole go on over code until the line ends", () => {
		expect(LexerProbe.tokens("\"{a\nb")).toEqual(["Opening \"", "Hole {", "Identifier a", "Identifier b"]);
	});

	it("reads a closing brace outside text as a bracket", () => {
		expect(LexerProbe.tokens("{ \"a\" }")).toEqual(["Bracket {", "Opening \"", "Literal a", "Closing \"", "Bracket }"]);
	});
});

describe("Lexer offsets", () => {
	it("keeps the source position of every token", () => {
		const code = "ab \"c{d}\" // e";
		const tokens = new Lexer(code).tokenize(Quartz.version("0.9.0"));
		expect(tokens.every(({ start, end, value }) => code.slice(start, end) === value)).toBe(true);
	});

	it.each(Quartz.versions)("%s keeps positions on a mixed script", (number) => {
		const code = "from \"system\" use { Math };\n/* c */ main() Null {\n\tx Number : Math.pi() * 2 % 3;\n\tif (x >= 1 and x != 2 or !true) { Console.write(\"{x}\\n\"); }\n}\n";
		const tokens = new Lexer(code).tokenize(Quartz.version(number));
		expect(tokens.every(({ start, end, value }) => code.slice(start, end) === value)).toBe(true);
	});

	it("never classes a hole token as a bracket", () => {
		const tokens = new Lexer("\"{a}\" {b}").tokenize(Quartz.version("0.9.0"));
		expect(tokens.filter(({ type }) => type === TokenType.hole).map(({ start }) => start)).toEqual([1, 3]);
	});
});
