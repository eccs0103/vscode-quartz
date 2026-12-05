"use strict";

import "adaptive-extender/node";
import { Nullable } from "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType, Substitution } from "../src/models/generic-type.js";
import { Span } from "../src/models/span.js";
import { Declaration, FunctionDefinition, MemberSet, VariableDefinition } from "../src/models/symbol-definitions.js";
import { HeaderParser } from "../src/services/header-parser.js";
import { Quartz } from "./quartz.js";

//#region Overloads
class Overloads {
	static of(header: string, type: string, name: string): FunctionDefinition[] {
		const definition = new HeaderParser(header).parse().find(candidate => candidate.name === type);
		if (definition === undefined) throw new ReferenceError(`Type ${type} is missing`);
		return definition.members.findMethods(name);
	}

	static types(...names: (string | null)[]): (GenericType | null)[] {
		return names.map(name => Nullable.map(name, known => Overloads.#parse(known)));
	}

	static #parse(text: string): GenericType {
		const [base, inner] = text.split(/<(.*)>$/);
		return new GenericType(base, inner === undefined ? [] : [Overloads.#parse(inner)]);
	}
}
//#endregion

describe("Declaration", () => {
	it("formats its name and type", () => {
		expect(new Declaration("value", new GenericType("Number")).format()).toBe("value Number");
	});

	it("formats without a trailing space when the type is empty", () => {
		expect(new Declaration("value", new GenericType(String.empty)).format()).toBe("value");
	});

	it("maps its type through a substitution", () => {
		const declaration = new Declaration("value", new GenericType("Content")).map(new Substitution(["Content"], [new GenericType("String")]));
		expect(declaration.format()).toBe("value String");
	});
});

describe("VariableDefinition", () => {
	it("is in scope at both ends of its span", () => {
		const variable = new VariableDefinition(new Declaration("value", new GenericType("Number")), new Span(5, 10));
		expect([4, 5, 10, 11].map(offset => variable.isInScope(offset))).toEqual([false, true, true, false]);
	});
});

describe("FunctionDefinition", () => {
	it("formats with and without its owner", () => {
		const definition = new FunctionDefinition("power", [new Declaration("base", new GenericType("Number")), new Declaration("exponent", new GenericType("Number"))], new GenericType("Number"), "Math");
		expect([definition.format(), definition.format(null), definition.format("Other")]).toEqual(["Math.power(base Number, exponent Number) Number", "power(base Number, exponent Number) Number", "Other.power(base Number, exponent Number) Number"]);
	});

	it("formats without a trailing space when the result is empty", () => {
		expect(new FunctionDefinition("main", [], new GenericType(String.empty), null).format()).toBe("main()");
	});

	it("knows an operator by its bracket", () => {
		expect([new FunctionDefinition("[+]", [], new GenericType("Number"), null).isOperator, new FunctionDefinition("plus", [], new GenericType("Number"), null).isOperator]).toEqual([true, false]);
	});

	it("maps its parameters and result, with a new owner", () => {
		const substitution = new Substitution(["Content"], [new GenericType("Number")]);
		const definition = new FunctionDefinition("fill", [new Declaration("value", new GenericType("Content"))], new GenericType("Array", [new GenericType("Content")]), null).map(substitution, "Array<Number>");
		expect(definition.format()).toBe("Array<Number>.fill(value Number) Array<Number>");
	});
});

describe("FunctionDefinition overload choice", () => {
	const header = Quartz.open(String.empty).version;
	const system = "Random from Any {\n\titem(text String) Character;\n\titem(values Array<Boolean>) Boolean;\n\titem(values Array<Number>) Number;\n\titem(values Array<Character>) Character;\n\titem(values Array<String>) String;\n\tnumber() Number;\n\tnumber(maximum Number) Number;\n\tnumber(minimum Number, maximum Number) Number;\n\twrite(value Any) Null;\n}";
	const items = Overloads.of(system, "Random", "item");
	const numbers = Overloads.of(system, "Random", "number");

	it.each([
		["String", "item(text String) Character"],
		["Array<Boolean>", "item(values Array<Boolean>) Boolean"],
		["Array<Number>", "item(values Array<Number>) Number"],
		["Array<Character>", "item(values Array<Character>) Character"],
		["Array<String>", "item(values Array<String>) String"]
	])("picks item for %s exactly", (type, expected) => {
		expect(FunctionDefinition.pick(items, Overloads.types(type), header).format()).toBe(expected);
	});

	it("prefers an exact type over a parent type", () => {
		const overloads = Overloads.of("T from Any {\n\tf(values Array<Character>) Number;\n\tf(text String) Boolean;\n}", "T", "f");
		expect(FunctionDefinition.pick(overloads, Overloads.types("String"), header).format()).toBe("f(text String) Boolean");
	});

	it("takes a parent type when no exact one exists", () => {
		const overloads = Overloads.of("T from Any {\n\tf(value Number) Number;\n\tf(values Array<Character>) Boolean;\n}", "T", "f");
		expect(FunctionDefinition.pick(overloads, Overloads.types("String"), header).format()).toBe("f(values Array<Character>) Boolean");
	});

	it("takes Any for every type", () => {
		const overloads = Overloads.of(system, "Random", "write");
		expect(FunctionDefinition.pick(overloads, Overloads.types("Array<String>"), header).format()).toBe("write(value Any) Null");
	});

	it("falls back to the first overload of the count when an argument is unknown", () => {
		expect(FunctionDefinition.pick(items, Overloads.types(null), header).format()).toBe("item(text String) Character");
	});

	it("falls back to the first overload of the count when nothing fits", () => {
		expect(FunctionDefinition.pick(items, Overloads.types("Boolean"), header).format()).toBe("item(text String) Character");
	});

	it.each([
		[[], "number() Number"],
		[["Number"], "number(maximum Number) Number"],
		[["Number", "Number"], "number(minimum Number, maximum Number) Number"],
		[["Number", "Number", "Number"], "number(minimum Number, maximum Number) Number"]
	])("picks number by the count of %j", (types, expected) => {
		expect(FunctionDefinition.pick(numbers, Overloads.types(...types), header).format()).toBe(expected);
	});

	it("uses only the known arguments", () => {
		const overloads = Overloads.of("T from Any {\n\tf(a Number, b String) Number;\n\tf(a String, b Number) Boolean;\n}", "T", "f");
		expect(FunctionDefinition.pick(overloads, Overloads.types(null, "Number"), header).format()).toBe("f(a String, b Number) Boolean");
	});

	it("measures the distance through the lineage", () => {
		const [text, characters] = Overloads.of("T from Any {\n\tf(text String) Number;\n\tf(values Array<Character>) Number;\n\tf(value Any) Number;\n}", "T", "f");
		expect([text.distance(Overloads.types("String"), header), characters.distance(Overloads.types("String"), header), text.distance(Overloads.types("Number"), header), text.distance(Overloads.types("String", "String"), header)]).toEqual([0, 1, null, null]);
	});

	it("finds the closest overload for the arguments typed so far", () => {
		expect([FunctionDefinition.closest(items, Overloads.types("Array<Number>"), header)?.format(), FunctionDefinition.closest(items, Overloads.types("Boolean"), header), FunctionDefinition.closest([], [], header)]).toEqual(["item(values Array<Number>) Number", null, null]);
	});

	it.each([[0, 1], [1, 2], [2, 2], [5, 2]])("index of the first overload past parameter %i is %i", (active, expected) => {
		expect(FunctionDefinition.index(numbers, active)).toBe(expected);
	});
});

describe("MemberSet", () => {
	const members = new HeaderParser("T from Any {\n\t[-]() T;\n\t[-](other T) T;\n\t[-](other Number) Number;\n\t[](index Number) Character;\n\t[](index Number, value Character) Null;\n\tlength() Number;\n\tlength(of Number) Number;\n\tsize Number;\n}").parse()[0].members;

	it("finds a unary operator", () => {
		expect(members.findUnary("-")?.format()).toBe("[-]() T");
	});

	it("finds the binary operators in order", () => {
		expect(members.findBinaries("-").map(method => method.format())).toEqual(["[-](other T) T", "[-](other Number) Number"]);
	});

	it("finds a binary operator by its exact operand", () => {
		expect([members.findBinary("-", new GenericType("Number"))?.format(), members.findBinary("-", new GenericType("String"))]).toEqual(["[-](other Number) Number", null]);
	});

	it("finds the indexer with one parameter only", () => {
		expect(members.findIndexer()?.format()).toBe("[](index Number) Character");
	});

	it("finds methods and fields by name", () => {
		expect([members.findMethods("length").length, members.findField("size")?.format(), members.findField("length"), members.findMethods("size")]).toEqual([2, "size Number", null, []]);
	});

	it("lists only named methods as operations", () => {
		expect(members.operations.map(({ name }) => name)).toEqual(["length", "length"]);
	});

	it("is empty without members", () => {
		const empty = new MemberSet([], []);
		expect([empty.findUnary("-"), empty.findBinaries("+"), empty.findIndexer(), empty.operations]).toEqual([null, [], null, []]);
	});
});

describe("TypeDefinition", () => {
	it.each([
		["Math from Any {}", "Math from Any", false],
		["Any {}", "Any", false],
		["Array<Content> from Any {}", "Array<Content> from Any", true],
		["Pair<Key, Value> from Any {}", "Pair<Key, Value> from Any", true],
		["String from Array<Character> {}", "String from Array<Character>", false]
	])("%s formats as its declaration", (header, expected, isTemplate) => {
		const [definition] = new HeaderParser(header).parse();
		expect([definition.format(), definition.isTemplate]).toEqual([expected, isTemplate]);
	});
});
