"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { type Cursor } from "../models/span.js";
import { type FunctionDefinition, type MemberSet } from "../models/symbol-definitions.js";
import { type Script } from "./script.js";
import { BackwardScanner } from "./text-scanner.js";

//#region Type resolver
export class TypeResolver {
	#script: Script;
	#cursor: Cursor;

	constructor(script: Script, cursor: Cursor) {
		this.#script = script;
		this.#cursor = cursor;
	}

	get cursor(): Cursor { return this.#cursor; }
	get script(): Script { return this.#script; }

	membersAt(end: number): MemberSet | null {
		return Nullable.map(this.typeAt(end), type => this.#script.version.findMembers(type));
	}

	typeAt(end: number): string | null {
		const scanner = new BackwardScanner(this.#script.skeleton, end - 1);
		scanner.skipSpace();
		if (scanner.isAt(">")) return scanner.readGeneric();
		let type = this.#readDeclared(scanner);
		while (type !== null) {
			const generic = GenericType.parse(type);
			if (!generic.isNullable) return type;
			[type] = generic.inner;
		}
		return null;
	}

	#readDeclared(scanner: BackwardScanner): string | null {
		if (scanner.isAt(")")) return this.#readCall(scanner);
		if (scanner.isAt("]")) return this.#readIndexer(scanner);
		if (scanner.isName) return this.#readName(scanner, false);
		return LanguageVersion.typeOf(scanner.char);
	}

	#readCall(scanner: BackwardScanner): string | null {
		const close = scanner.cursor;
		scanner.skipPaired(")", "(");
		scanner.skipSpace();
		if (scanner.isAt(">")) return scanner.readGeneric();
		if (scanner.isName) return this.#readName(scanner, true);
		return this.#readOperation(close) ?? this.typeAt(close);
	}

	#readIndexer(scanner: BackwardScanner): string | null {
		scanner.skipPaired("]", "[");
		return this.membersAt(scanner.cursor + 1)?.findIndexer()?.result ?? null;
	}

	#readName(scanner: BackwardScanner, isCall: boolean): string | null {
		const name = scanner.readName();
		if (/^\d/.test(name)) return LanguageVersion.typeOf(name);
		scanner.skipSpace();
		if (scanner.isAt(".")) {
			const members = this.membersAt(scanner.cursor);
			const type = isCall ? members?.findMethods(name).at(0)?.result : members?.findField(name)?.type;
			return type ?? null;
		}
		const overload = this.findFunctions(name).at(0);
		if (isCall && overload !== undefined) return overload.result;
		return this.#typeOf(name, overload !== undefined);
	}

	#readOperation(close: number): string | null {
		const scanner = new BackwardScanner(this.#script.skeleton, close - 1);
		scanner.skipSpace();
		scanner.skipValue();
		scanner.skipSpace();
		const operator = scanner.readOperator();
		// Not simplified: without the "." check every nested group is resolved twice, so the time doubles per level.
		if (operator === "." || String.isEmpty(operator)) return null;
		const members = this.membersAt(scanner.cursor + 1);
		const method = members?.findBinaries(operator).at(0);
		if (method === undefined) return null;
		return (members?.findBinary(operator, this.typeAt(close)) ?? method).result;
	}

	#typeOf(name: string, isFunction: boolean): string | null {
		const literal = LanguageVersion.typeOf(name);
		if (literal !== null) return literal;
		const variable = this.#findVariable(name);
		if (variable !== null) return variable;
		if (isFunction) return "Function";
		const { version, table } = this.#script;
		if (version.findModule(name) !== null && !table.isImported(name)) return null;
		const definition = version.findType(name);
		return definition === null || definition.isTemplate ? null : name;
	}

	#findVariable(name: string): string | null {
		const { version, table } = this.#script;
		const cursor = this.#cursor;
		const variable = table.findVariable(name, cursor) ?? version.findVariable(name, cursor);
		return Nullable.map(variable, ({ type }) => type);
	}

	findFunctions(name: string): FunctionDefinition[] {
		const { version, table } = this.#script;
		const functions = version.findFunctions(name);
		return functions.length > 0 ? functions : table.findFunctions(name);
	}
}
//#endregion
