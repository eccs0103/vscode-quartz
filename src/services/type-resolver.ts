"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { type FunctionDefinition, type MemberSet } from "../models/symbol-definitions.js";
import { TokenType } from "../models/token.js";
import { type Script } from "./script.js";
import { BackwardReader } from "./token-reader.js";

//#region Type resolver
export class TypeResolver {
	#script: Script;
	#offset: number;

	constructor(script: Script, offset: number) {
		this.#script = script;
		this.#offset = offset;
	}

	get offset(): number { return this.#offset; }
	get script(): Script { return this.#script; }

	isOperation(index: number): boolean {
		const { type, value } = this.#script.tokens[index];
		return type === TokenType.identifier && TypeResolver.#isOperation(value, this.typeAt(index));
	}

	static #isOperation(name: string, type: GenericType | null): boolean {
		return type !== null && type.isOperation && type.base !== name;
	}

	members(index: number): MemberSet | null {
		return Nullable.map(this.typeAt(index), type => this.#script.findMembers(type));
	}

	relationAt(index: number): GenericType | null {
		return this.#readOperation(index) ?? this.typeAt(index);
	}

	typeAt(index: number): GenericType | null {
		const reader = new BackwardReader(this.#script.tokens, index);
		if (reader.isAt(">")) return reader.readGeneric();
		return Nullable.map(this.#readDeclared(reader), ({ content }) => content);
	}

	declaredAt(index: number): GenericType | null {
		const reader = new BackwardReader(this.#script.tokens, index);
		return reader.isAt(">") ? null : this.#readDeclared(reader);
	}

	#readDeclared(reader: BackwardReader): GenericType | null {
		if (reader.isAt(")")) return this.#readCall(reader);
		if (reader.isAt("]")) return this.#readIndexer(reader);
		const token = reader.advance();
		if (token === null) return null;
		return token.isWord && token.type !== TokenType.keyword ? this.#readName(reader, token.value, false) : LanguageVersion.typeOf(token);
	}

	#readCall(reader: BackwardReader): GenericType | null {
		const last = reader.cursor - 1;
		reader.takePaired(")", "(");
		if (reader.isAt(">")) return reader.readGeneric();
		const name = reader.peek()?.isLead === true ? null : reader.takeWord();
		if (name !== null) return this.#readName(reader, name.value, true);
		return this.#readOperation(last) ?? this.typeAt(last);
	}

	#readIndexer(reader: BackwardReader): GenericType | null {
		reader.takePaired("]", "[");
		return this.members(reader.cursor)?.findIndexer()?.result ?? null;
	}

	#readName(reader: BackwardReader, name: string, isCall: boolean): GenericType | null {
		if (/^\d/.test(name)) return LanguageVersion.typeOf(name);
		if (reader.isAt(".")) {
			const members = this.members(reader.cursor - 1);
			const method = members?.findMethods(name).at(0);
			const field = members?.findField(name)?.type ?? null;
			if (method === undefined) return isCall ? null : field;
			return isCall ? method.result : GenericType.operation;
		}
		const overload = this.findFunctions(name).at(0);
		if (isCall && overload !== undefined) return overload.result;
		const type = this.#typeOf(name, overload !== undefined);
		return isCall && TypeResolver.#isOperation(name, type) ? null : type;
	}

	#readOperation(index: number): GenericType | null {
		const reader = new BackwardReader(this.#script.tokens, index);
		reader.skipValue();
		const operator = reader.advance();
		// Not simplified: without the "." check every nested group is resolved twice, so the time doubles per level.
		if (operator === null || !operator.isOperator || operator.value === ".") return null;
		const { symbol } = operator;
		const members = this.members(reader.cursor);
		if (members === null) return null;
		const operand = this.typeAt(index);
		const method = members.findBinaries(symbol).at(0);
		if (method === undefined) return symbol === "!=" ? this.inequality(members, operand).at(-1)?.result ?? null : null;
		return (this.binary(members, symbol, operand) ?? method).result;
	}

	binary(members: MemberSet, symbol: string, operand: GenericType | null): FunctionDefinition | null {
		if (operand === null) return null;
		for (const [type] of this.#script.version.lineage(operand)) {
			const method = members.findBinary(symbol, type);
			if (method !== null) return method;
		}
		return null;
	}

	inequality(members: MemberSet, operand: GenericType | null): FunctionDefinition[] {
		if (members.findBinaries("!=").length > 0) return [];
		const equality = this.binary(members, "=", operand) ?? members.findBinaries("=").at(0);
		if (equality === undefined) return [];
		const negation = this.#script.findMembers(equality.result)?.findUnary("!") ?? null;
		return negation === null ? [] : [equality, negation];
	}

	#typeOf(name: string, isFunction: boolean): GenericType | null {
		const literal = LanguageVersion.typeOf(name);
		if (literal !== null) return literal;
		const { version, table } = this.#script;
		const offset = this.#offset;
		const variable = table.findVariable(name, offset) ?? version.findVariable(name, offset);
		if (variable !== null) return variable.type;
		if (isFunction) return GenericType.operation;
		if (version.findModule(name) !== null && !table.isImported(name)) return null;
		const definition = version.findType(name);
		return definition === null || definition.isTemplate ? null : new GenericType(name);
	}

	findFunctions(name: string): readonly FunctionDefinition[] {
		const { version, table } = this.#script;
		const functions = version.findFunctions(name);
		return functions.length > 0 ? functions : table.findFunctions(name);
	}
}
//#endregion
