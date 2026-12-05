"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType } from "../src/models/generic-type.js";
import { ImportDefinition } from "../src/models/import-definition.js";
import { Span } from "../src/models/span.js";
import { Declaration, FunctionDefinition, VariableDefinition } from "../src/models/symbol-definitions.js";
import { ScriptTable, SymbolTable } from "../src/models/symbol-table.js";
import { Token, TokenType } from "../src/models/token.js";

//#region Table fixture
class TableFixture {
	static variable(name: string, type: GenericType, start: number, end: number): VariableDefinition {
		return new VariableDefinition(new Declaration(name, type), new Span(start, end));
	}

	static overload(name: string, count: number): FunctionDefinition {
		return new FunctionDefinition(name, Array.from({ length: count }, (item, index) => new Declaration(`p${index}`, new GenericType("Number"))), new GenericType("Null"), null);
	}
}
//#endregion

describe("SymbolTable functions", () => {
	it("keeps overloads in order, by name", () => {
		const table = new SymbolTable();
		table.addFunction(TableFixture.overload("f", 0));
		table.addFunction(TableFixture.overload("g", 0));
		table.addFunction(TableFixture.overload("f", 1));
		expect([table.findFunctions("f").map(({ parameters }) => parameters.length), table.functions.map(({ name }) => name), table.findFunctions("h")]).toEqual([[0, 1], ["f", "g", "f"], []]);
	});
});

describe("SymbolTable variables", () => {
	const table = new SymbolTable();
	table.addVariable(TableFixture.variable("value", new GenericType("Number"), 0, 100));
	table.addVariable(TableFixture.variable("other", new GenericType("Number").toNullable(), 5, 20));
	table.addVariable(TableFixture.variable("value", new GenericType("String"), 10, 20));

	it("finds the innermost variable in scope", () => {
		expect([`${table.findVariable("value", 15)?.type}`, `${table.findVariable("value", 50)?.type}`, `${table.findVariable("value", 0)?.type}`]).toEqual(["String", "Number", "Number"]);
	});

	it("finds nothing out of scope", () => {
		expect([table.findVariable("other", 30), table.findVariable("value", 101), table.findVariable("missing", 10)]).toEqual([null, null, null]);
	});

	it("lists the variables in scope, last declared first", () => {
		expect(table.findVariables(15).map(variable => variable.format())).toEqual(["value String", "other Nullable<Number>", "value Number"]);
	});

	it("knows what it declares", () => {
		const functions = new SymbolTable();
		functions.addFunction(TableFixture.overload("f", 0));
		expect([table.declares("value"), table.declares("missing"), functions.declares("f")]).toEqual([true, false, true]);
	});

	it("knows which names may be null", () => {
		expect([table.mayBeNull("other"), table.mayBeNull("value")]).toEqual([true, false]);
	});
});

describe("ScriptTable", () => {
	it("keeps imports and globals, and knows imported names", () => {
		const table = new ScriptTable();
		const definition = new ImportDefinition(new Token(TokenType.keyword, "from", 0));
		definition.readMember(new Token(TokenType.identifier, "Math", 20));
		table.addImport(definition);
		const global = new Token(TokenType.identifier, "count", 40);
		table.addGlobal(global);
		expect([table.imports.length, table.globals, table.isImported("Math"), table.isImported("Random")]).toEqual([1, [global], true, false]);
	});
});
