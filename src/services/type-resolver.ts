"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { FunctionDefinition, type MemberSet } from "../models/symbol-definitions.js";
import { Precedence, type Token, TokenType } from "../models/token.js";
import { type Script } from "./script.js";
import { BackwardReader, ForwardReader } from "./token-reader.js";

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

	static #isOperation(name: string, type: GenericType | null): boolean {
		return type !== null && type.isOperation && type.base !== name;
	}

	members(index: number): MemberSet | null {
		return Nullable.map(this.typeAt(index), type => this.#script.findMembers(type));
	}

	endsValue(index: number): boolean {
		const tokens = this.#script.tokens;
		const token = tokens[index];
		if (token === undefined || !LanguageVersion.endsValue(token)) return false;
		if (!token.is(")")) return true;
		const reader = new BackwardReader(tokens, index);
		reader.takePaired(")", "(");
		const head = reader.peek();
		return head === null || head.type !== TokenType.keyword || head.isLead;
	}

	left(index: number): GenericType | null {
		const { precedence } = this.#script.tokens[index];
		if (precedence === null) return null;
		return this.#readRange(this.#startOf(index, precedence), index - 1);
	}

	right(index: number): GenericType | null {
		if (this.#isTemplate(index)) return null;
		const { precedence } = this.#script.tokens[index];
		const level = precedence !== null && this.endsValue(index - 1) ? precedence : Precedence.multiplicative;
		return this.#readRange(index + 1, this.#endOf(index, level));
	}

	#isTemplate(index: number): boolean {
		const tokens = this.#script.tokens;
		const token = tokens[index];
		if (token.is("<")) return tokens[index - 1]?.isType === true;
		if (!token.is(">")) return false;
		return new BackwardReader(tokens, index - 1).findGeneric()?.isType === true;
	}

	#startOf(index: number, level: Precedence): number {
		const tokens = this.#script.tokens;
		const reader = new BackwardReader(tokens, index - 1);
		let start = index;
		for (let token = reader.peek(); token !== null; token = reader.peek()) {
			const { cursor } = reader;
			const { precedence } = token;
			if (precedence !== null && precedence < level && this.endsValue(cursor - 1)) return start;
			if (start < index && TypeResolver.#opens(tokens[start]) && this.endsValue(cursor)) return start;
			if (token.is(")") && !this.endsValue(cursor)) return start;
			if (token.is(")")) reader.takePaired(")", "(");
			else if (token.is("]")) reader.takePaired("]", "[");
			else if (token.type === TokenType.closing) reader.skipText();
			else if (TypeResolver.#isPart(token)) reader.advance();
			else return start;
			start = reader.cursor + 1;
		}
		return start;
	}

	#endOf(index: number, level: Precedence): number {
		const reader = new ForwardReader(this.#script.tokens, index + 1);
		let end = index;
		for (let token = reader.peek(); token !== null; token = reader.peek()) {
			const { precedence } = token;
			if (precedence !== null && precedence <= level && this.endsValue(reader.cursor - 1)) return end;
			if (end > index && TypeResolver.#opens(token) && this.endsValue(end)) return end;
			if (token.is("(")) reader.takePaired("(", ")");
			else if (token.is("[")) reader.takePaired("[", "]");
			else if (token.type === TokenType.opening) reader.skipText();
			else if (TypeResolver.#isPart(token)) reader.advance();
			else return end;
			end = reader.cursor - 1;
		}
		return end;
	}

	static #opens(token: Token): boolean {
		switch (token.type) {
		case TokenType.identifier:
		case TokenType.number:
		case TokenType.character:
		case TokenType.opening: return true;
		case TokenType.keyword: return LanguageVersion.typeOf(token) !== null;
		default: return false;
		}
	}

	static #isPart(token: Token): boolean {
		switch (token.type) {
		case TokenType.identifier:
		case TokenType.number:
		case TokenType.character: return true;
		case TokenType.operator: return token.precedence !== null || token.is("!") || token.is(".");
		case TokenType.keyword: return token.isOperator || LanguageVersion.typeOf(token) !== null;
		default: return false;
		}
	}

	#readRange(start: number, end: number): GenericType | null {
		if (start > end) return null;
		return this.#readExpression(new ForwardReader(this.#script.tokens, start), end, Precedence.disjunction);
	}

	#readExpression(reader: ForwardReader, end: number, level: Precedence): GenericType | null {
		let left = this.#readPrefix(reader, end);
		while (reader.cursor <= end) {
			const operator = reader.peek();
			const precedence = operator?.precedence ?? null;
			if (operator === null || precedence === null || precedence < level) return left;
			reader.advance();
			const right = this.#readExpression(reader, end, precedence + 1);
			left = this.#apply(left, operator.value, right);
		}
		return left;
	}

	#readPrefix(reader: ForwardReader, end: number): GenericType | null {
		const token = reader.peek();
		if (token !== null && reader.cursor <= end && token.type === TokenType.operator) {
			reader.advance();
			const operand = this.#readPrefix(reader, end);
			return Nullable.map(operand, type => this.#script.findMembers(type)?.findUnary(token.value)?.result ?? type);
		}
		const first = reader.cursor;
		reader.skipOperand();
		const last = Math.min(reader.cursor - 1, end);
		return last >= first ? this.typeAt(last) : null;
	}

	#apply(left: GenericType | null, symbol: string, right: GenericType | null): GenericType | null {
		if (left === null) return null;
		const operation = this.operation(left, symbol, right);
		if (operation !== null) return operation.result;
		return this.#script.findMembers(left)?.findBinaries(symbol).at(0)?.result ?? null;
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
		return token.isWord && token.type !== TokenType.keyword ? this.#readName(reader, token.value, null) : LanguageVersion.typeOf(token);
	}

	#readCall(reader: BackwardReader): GenericType | null {
		const last = reader.cursor - 1;
		reader.takePaired(")", "(");
		const open = reader.cursor + 1;
		if (reader.isAt(">")) return reader.readGeneric();
		const name = reader.peek()?.isLead === true ? null : reader.takeWord();
		if (name !== null) return this.#readName(reader, name.value, open);
		return this.#readRange(open + 1, last);
	}

	#readIndexer(reader: BackwardReader): GenericType | null {
		const close = reader.cursor;
		reader.takePaired("]", "[");
		const { cursor } = reader;
		if (!this.endsValue(cursor)) return this.#readArray(cursor + 1, close);
		return this.members(cursor)?.findIndexer()?.result ?? null;
	}

	#readArray(open: number, close: number): GenericType | null {
		const types: GenericType[] = [];
		const reader = new ForwardReader(this.#script.tokens, open + 1);
		while (reader.cursor < close) {
			const start = reader.cursor;
			reader.skipItem();
			const type = this.#readRange(start, reader.cursor - 1);
			if (type === null) return null;
			types.push(type);
			if (reader.take(",") === null) break;
		}
		return GenericType.array(types);
	}

	#readName(reader: BackwardReader, name: string, open: number | null): GenericType | null {
		if (/^\d/.test(name)) return LanguageVersion.typeOf(name);
		if (reader.isAt(".")) {
			const members = this.members(reader.cursor - 1);
			const methods = members?.findMethods(name) ?? [];
			if (methods.length === 0) return open !== null ? null : members?.findField(name)?.type ?? null;
			return open !== null ? this.pick(methods, open).result : GenericType.operation;
		}
		const overloads = this.findFunctions(name);
		if (open !== null && overloads.length > 0) return this.pick(overloads, open).result;
		const type = this.#typeOf(name, overloads.length > 0);
		return open !== null && TypeResolver.#isOperation(name, type) ? null : type;
	}

	arguments(open: number): (GenericType | null)[] {
		const types: (GenericType | null)[] = [];
		const reader = new ForwardReader(this.#script.tokens, open + 1);
		if (reader.isAt(")")) return types;
		while (true) {
			const start = reader.cursor;
			reader.skipItem();
			types.push(this.#readRange(start, reader.cursor - 1));
			if (reader.take(",") === null) return types;
		}
	}

	pick(overloads: readonly FunctionDefinition[], open: number): FunctionDefinition {
		return FunctionDefinition.pick(overloads, this.arguments(open), this.#script.version);
	}

	operation(left: GenericType, symbol: string, right: GenericType | null): FunctionDefinition | null {
		const members = this.#script.findMembers(left);
		if (members === null) return null;
		const method = this.#binary(members, symbol, right);
		if (method !== null || members.findBinaries(symbol).length > 0) return method;
		switch (symbol) {
		case "!=": return this.#negate(members, right);
		case "<=": return this.#include(members, "<", right);
		case ">=": return this.#include(members, ">", right);
		default: return null;
		}
	}

	#binary(members: MemberSet, symbol: string, operand: GenericType | null): FunctionDefinition | null {
		if (operand === null) return null;
		for (const [type] of this.#script.version.lineage(operand)) {
			const method = members.findBinary(symbol, type);
			if (method !== null) return method;
		}
		return null;
	}

	#negate(members: MemberSet, operand: GenericType | null): FunctionDefinition | null {
		const equality = this.#equality(members, operand);
		if (equality === null) return null;
		const negation = this.#script.findMembers(equality.result)?.findUnary("!") ?? null;
		return Nullable.map(negation, ({ result }) => new FunctionDefinition("[!=]", equality.parameters, result, null));
	}

	#include(members: MemberSet, strict: string, operand: GenericType | null): FunctionDefinition | null {
		const order = this.#binary(members, strict, operand);
		const equality = this.#equality(members, operand);
		if (order === null || equality === null) return null;
		const union = Nullable.map(this.#script.findMembers(order.result), owner => this.#binary(owner, "or", equality.result));
		return Nullable.map(union, ({ result }) => new FunctionDefinition(`[${strict}=]`, order.parameters, result, null));
	}

	#equality(members: MemberSet, operand: GenericType | null): FunctionDefinition | null {
		return this.#binary(members, "=", operand) ?? members.findBinaries("=").at(0) ?? null;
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
		return [...version.findFunctions(name), ...table.findFunctions(name)];
	}
}
//#endregion
