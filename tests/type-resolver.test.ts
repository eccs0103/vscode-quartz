"use strict";

import "adaptive-extender/node";
import { Nullable } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType } from "../src/models/generic-type.js";
import { TypeResolver } from "../src/services/type-resolver.js";
import { Quartz } from "./quartz.js";

//#region Resolver probe
class ResolverProbe {
	static #header: string = "from \"system\" use { Random, Math, Console };\nmain() Null {\n\twords Array<String> : [\"a\"];\n\tnumbers Array<Number> : [1];\n\tletters Array<Character> : ['a'];\n\tflags Array<Boolean> : [true];\n\ttext String : \"abc\";\n\tcount Number : 1;\n\tflag Boolean : true;\n\tletter Character : 'a';\n\tmaybe Number? : null;\n\taction Function : main;\n";

	static resolver(source: string): [TypeResolver, number] {
		const { script, position } = Quartz.at(`${ResolverProbe.#header}${source}\n}`);
		const offset = script.document.offsetAt(position);
		const index = script.tokensBefore(offset).length - 1;
		return [new TypeResolver(script, script.tokens[index].end), index];
	}

	static type(source: string): string | null {
		const [resolver, index] = ResolverProbe.resolver(source);
		return Nullable.map(resolver.typeAt(index), type => `${type}`);
	}

	static operation(source: string): boolean {
		const [resolver, index] = ResolverProbe.resolver(source);
		return resolver.isOperation(index);
	}
}
//#endregion

describe("TypeResolver values", () => {
	it.each([
		["x : 1‸;", "Number"],
		["x : 1.5‸;", "Number"],
		["x : \"a\"‸;", "String"],
		["x : \"a{count}b\"‸;", "String"],
		["x : 'a'‸;", "Character"],
		["x : true‸;", "Boolean"],
		["x : null‸;", "Null"],
		["x : nan‸;", "Number"],
		["x : infinity‸;", "Number"],
		["x : count‸;", "Number"],
		["x : maybe‸;", "Number"],
		["x : missing‸;", null],
		["x : Math‸;", "Math"],
		["x : String‸;", "String"],
		["x : Array‸;", null],
		["x : main‸;", "Function"],
		["x : action‸;", "Function"]
	])("%s is %s", (source, expected) => {
		expect(ResolverProbe.type(source)).toBe(expected);
	});
});

describe("TypeResolver members and calls", () => {
	it.each([
		["x : text.length()‸;", "Number"],
		["x : text.length‸;", "Function"],
		["x : text.to_upper().length()‸;", "Number"],
		["x : Math.pi()‸;", "Number"],
		["x : Math.missing()‸;", null],
		["x : text.index_of(\"a\")‸;", "Number"],
		["x : words[0]‸;", "String"],
		["x : text[0]‸;", "Character"],
		["x : words[0].length()‸;", "Number"],
		["x : text.split(',')[0]‸;", "String"],
		["x : main()‸;", "Null"],
		["x : action()‸;", null],
		["x : count.to_string(2)‸;", "String"],
		["x : (count)‸;", "Number"],
		["x : (count + 1).to_string()‸;", "String"],
		["x : [1, 2]‸;", "Array<Number>"],
		["x : []‸;", "Array<Any>"],
		["x : [1, \"a\"]‸;", "Array<Any>"],
		["x : [[1], [2]]‸;", "Array<Array<Number>>"],
		["x : [1, 2].length()‸;", "Number"],
		["x : \"{count}\".length()‸;", "Number"],
		["x : Iterator.range(5)‸;", "Sequence<Number>"]
	])("%s is %s", (source, expected) => {
		expect(ResolverProbe.type(source)).toBe(expected);
	});
});

describe("TypeResolver calls by argument types", () => {
	it.each([
		["x : Random.item(words)‸;", "String"],
		["x : Random.item(numbers)‸;", "Number"],
		["x : Random.item(letters)‸;", "Character"],
		["x : Random.item(flags)‸;", "Boolean"],
		["x : Random.item(text)‸;", "Character"],
		["x : Random.item(\"abc\")‸;", "Character"],
		["x : Random.item([true, false])‸;", "Boolean"],
		["x : Random.item(words).length()‸;", "Number"],
		["x : Random.item(numbers).to_string(2)‸;", "String"],
		["x : Math.minimum('a', 'b')‸;", "Character"],
		["x : Math.minimum(1, 2)‸;", "Number"],
		["x : Math.clamp('b', 'a', 'z')‸;", "Character"],
		["x : Iterator.range('a', 'z')‸;", "Sequence<Character>"],
		["x : Iterator.range(1, 9)‸;", "Sequence<Number>"],
		["x : Iterator.range(1, 9, 2)‸;", "Sequence<Number>"],
		["x : Iterator.range('a', 'z', 2)‸;", "Sequence<Character>"],
		["x : String.join(\"+\", words)‸;", "String"],
		["x : text.split(\",\", 2)‸;", "Array<String>"],
		["x : count.to_string()‸;", "String"],
		["x : (letter + 1)‸;", "Character"],
		["x : (letter + 'b')‸;", "String"],
		["x : (letter - 'b')‸;", "Number"],
		["x : (words + \"b\")‸;", "Array<String>"],
		["x : (words + words)‸;", "Array<String>"]
	])("%s is %s", (source, expected) => {
		expect(ResolverProbe.type(source)).toBe(expected);
	});
});

describe("TypeResolver operators", () => {
	it.each([
		["x : (1 + 2)‸;", "Number"],
		["x : (1 < 2)‸;", "Boolean"],
		["x : (1 + 2 * 3 < 4)‸;", "Boolean"],
		["x : (count = 1)‸;", "Boolean"],
		["x : (count != 1)‸;", "Boolean"],
		["x : (count != 2 != flag)‸;", "Boolean"],
		["x : (1 < 2 and 3 > 4 or flag)‸;", "Boolean"],
		["x : (!flag)‸;", "Boolean"],
		["x : (-count)‸;", "Number"],
		["x : (- -count)‸;", "Number"],
		["x : (text + 'a')‸;", "String"],
		["x : ('a' + text)‸;", "String"],
		["x : (text < \"b\")‸;", "Boolean"],
		["x : (count % 2 = 0)‸;", "Boolean"],
		["x : (\"a\" = 'a')‸;", "Boolean"],
		["x : (flag + 1)‸;", null]
	])("%s is %s", (source, expected) => {
		expect(ResolverProbe.type(source)).toBe(expected);
	});

	it("reads both sides of an operator by level", () => {
		const [resolver, index] = ResolverProbe.resolver("x : 1 + 2 * 3 < 4 and flag‸;");
		const { tokens } = resolver.script;
		const plus = tokens.findLastIndex(({ value }) => value === "+");
		const and = tokens.findLastIndex(({ value }) => value === "and");
		expect([`${resolver.left(plus)}`, `${resolver.right(plus)}`, `${resolver.left(and)}`, `${resolver.right(and)}`]).toEqual(["Number", "Number", "Boolean", "Boolean"]);
		void index;
	});

	it("never reads a template sign as an operator", () => {
		const [resolver] = ResolverProbe.resolver("x Array<Number> : numbers‸;");
		const { tokens } = resolver.script;
		const less = tokens.findLastIndex(({ value }) => value === "<");
		expect([resolver.right(less), resolver.right(less + 2)]).toEqual([null, null]);
	});

	it("reads a minus after an if condition as a sign", () => {
		const [resolver] = ResolverProbe.resolver("if (flag) -count‸;");
		const { tokens } = resolver.script;
		const minus = tokens.findLastIndex(({ value }) => value === "-");
		expect([resolver.endsValue(minus - 1), `${resolver.right(minus)}`]).toEqual([false, "Number"]);
	});

	it("stops at two values side by side", () => {
		const [resolver] = ResolverProbe.resolver("x : count\ny : 1 + 2‸;");
		const { tokens } = resolver.script;
		const plus = tokens.findLastIndex(({ value }) => value === "+");
		expect(`${resolver.left(plus)}`).toBe("Number");
	});

	it("gives the two steps of != through = and !", () => {
		const [resolver] = ResolverProbe.resolver("x : count != 1‸;");
		const number = new GenericType("Number");
		expect(resolver.operations(number, "!=", number).map(step => step.format())).toEqual(["Any.[=](other Any) Boolean", "Boolean.[!]() Boolean"]);
	});

	it("gives no steps for an unknown operator or type", () => {
		const [resolver] = ResolverProbe.resolver("x : count‸;");
		expect([resolver.operations(new GenericType("Number"), "&", new GenericType("Number")), resolver.operations(new GenericType("Missing"), "+", new GenericType("Number")), resolver.operations(new GenericType("Number"), "+", null)]).toEqual([[], [], []]);
	});
});

describe("TypeResolver operations", () => {
	it.each([
		["x : main‸;", true],
		["x : action‸;", true],
		["x : text.length‸;", true],
		["x : text.length‸();", true],
		["x : count‸;", false],
		["x : Math‸;", false],
		["x : missing‸;", false]
	])("%s is an operation: %s", (source, expected) => {
		expect(ResolverProbe.operation(source)).toBe(expected);
	});
});

describe("TypeResolver functions", () => {
	it("finds built-in functions before the script's own", () => {
		const script = Quartz.open("write(x Number) Number { }\nmain() Null { }", "0.7.0");
		const resolver = new TypeResolver(script, 0);
		expect(resolver.findFunctions("write").map(definition => definition.format())).toEqual(["@Workspace.write(arg_1 Any) Null", "@Workspace.write(x Number) Number"]);
	});

	it("types a call of a script overload beside a built-in one", () => {
		const { script, position } = Quartz.at("write(x Number) Number { }\nmain() Null {\n\ty : write(1)‸;\n}", "0.7.0");
		const index = script.tokensBefore(script.document.offsetAt(position)).length - 1;
		expect(`${new TypeResolver(script, script.tokens[index].end).typeAt(index)}`).toBe("Number");
	});

	it("reads the argument types of a call", () => {
		const [resolver] = ResolverProbe.resolver("x : String.join(\"+\", words, missing, )‸;");
		const open = resolver.script.tokens.findLastIndex(({ value }) => value === "(");
		expect(resolver.arguments(open).map(type => Nullable.map(type, known => `${known}`))).toEqual(["String", "Array<String>", null, null]);
	});

	it("reads no arguments from an empty call", () => {
		const [resolver] = ResolverProbe.resolver("x : Math.pi()‸;");
		const open = resolver.script.tokens.findLastIndex(({ value }) => value === "(");
		expect(resolver.arguments(open)).toEqual([]);
	});
});
