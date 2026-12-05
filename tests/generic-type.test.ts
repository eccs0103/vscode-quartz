"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType, Substitution } from "../src/models/generic-type.js";

describe("GenericType", () => {
	it("writes nested arguments", () => {
		const type = new GenericType("Array", [new GenericType("Nullable", [new GenericType("Number")])]);
		expect(`${type}`).toBe("Array<Nullable<Number>>");
	});

	it("writes several arguments with a comma and a space", () => {
		expect(`${new GenericType("Map", [new GenericType("String"), new GenericType("Number")])}`).toBe("Map<String, Number>");
	});

	it("writes an empty base as nothing", () => {
		expect(`${new GenericType(String.empty)}`).toBe(String.empty);
	});

	it("reaches the content through nested nullables", () => {
		const type = new GenericType("Number").toNullable().toNullable();
		expect([`${type.content}`, type.isNullable, type.content.isNullable]).toEqual(["Number", true, false]);
	});

	it("keeps a Nullable without one argument as it is", () => {
		const type = new GenericType("Nullable");
		expect(type.content).toBe(type);
	});

	it("is an operation only for Function, also behind Nullable", () => {
		expect([GenericType.operation.isOperation, GenericType.operation.toNullable().isOperation, new GenericType("Functions").isOperation, new GenericType("Number").isOperation]).toEqual([true, true, false, false]);
	});

	it.each([
		[[], "Array<Any>"],
		[[new GenericType("Number")], "Array<Number>"],
		[[new GenericType("Number"), new GenericType("Number")], "Array<Number>"],
		[[new GenericType("Number"), new GenericType("String")], "Array<Any>"],
		[[new GenericType("Array", [new GenericType("Number")]), new GenericType("Array", [new GenericType("Number")])], "Array<Array<Number>>"],
		[[new GenericType("Number"), new GenericType("Number").toNullable()], "Array<Any>"]
	])("types an array of %j", (items, expected) => {
		expect(`${GenericType.array(items)}`).toBe(expected);
	});
});

describe("Substitution", () => {
	it("replaces a generic name", () => {
		const substitution = new Substitution(["Content"], [new GenericType("String")]);
		expect(`${substitution.apply(new GenericType("Content"))}`).toBe("String");
	});

	it("replaces inside nested arguments", () => {
		const substitution = new Substitution(["Content"], [new GenericType("Number")]);
		expect(`${substitution.apply(new GenericType("Array", [new GenericType("Sequence", [new GenericType("Content")])]))}`).toBe("Array<Sequence<Number>>");
	});

	it("keeps an unknown name", () => {
		const substitution = new Substitution(["Content"], [new GenericType("Number")]);
		expect(`${substitution.apply(new GenericType("Boolean"))}`).toBe("Boolean");
	});

	it("keeps a generic name with no given type", () => {
		const substitution = new Substitution(["Key", "Value"], [new GenericType("String")]);
		expect(`${substitution.apply(new GenericType("Value"))}`).toBe("Value");
	});

	it("replaces several names by position", () => {
		const substitution = new Substitution(["Key", "Value"], [new GenericType("String"), new GenericType("Number")]);
		expect(`${substitution.apply(new GenericType("Pair", [new GenericType("Value"), new GenericType("Key")]))}`).toBe("Pair<Number, String>");
	});
});
