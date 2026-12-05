"use strict";

import "adaptive-extender/core";
import { Nullable, Version } from "adaptive-extender/core";
import { GenericType, Substitution } from "./generic-type.js";
import { Span } from "./span.js";
import { type Declaration, FunctionDefinition, MemberSet, type TypeDefinition, VariableDefinition } from "./symbol-definitions.js";
import { SymbolTable } from "./symbol-table.js";
import { type Token, TokenType } from "./token.js";

//#region Language version
enum KeywordKind {
	basic = "Basic",
	modular = "Modular",
	recent = "Recent",
	reserved = "Reserved"
}

export class LanguageVersion extends SymbolTable {
	static #global: string = "global";
	static #workspace: string = "Workspace";
	static #recent: Version = new Version(0, 9, 0);
	static #keywords: Map<string, KeywordKind> = new Map([
		["if", KeywordKind.basic],
		["else", KeywordKind.basic],
		["while", KeywordKind.basic],
		["for", KeywordKind.basic],
		["in", KeywordKind.basic],
		["break", KeywordKind.basic],
		["continue", KeywordKind.basic],
		["return", KeywordKind.basic],
		["use", KeywordKind.modular],
		["from", KeywordKind.modular],
		["this", KeywordKind.reserved],
		["true", KeywordKind.basic],
		["false", KeywordKind.basic],
		["null", KeywordKind.basic],
		["nan", KeywordKind.recent],
		["infinity", KeywordKind.recent],
		["and", KeywordKind.recent],
		["or", KeywordKind.recent],
		["to", KeywordKind.reserved],
		["as", KeywordKind.reserved],
		["is", KeywordKind.reserved]
	]);

	#isRecent: boolean;
	#types: Map<string, TypeDefinition> = new Map();
	#modules: Map<string, string[]> = new Map();
	#owners: Map<string, string> = new Map();

	constructor(number: Readonly<Version> = new Version(), headers: Iterable<readonly [string, readonly TypeDefinition[]]> = []) {
		super();
		this.#isRecent = Version.compare(number, LanguageVersion.#recent) >= 0;
		const types = this.#types;
		const owners = this.#owners;
		for (const [module, definitions] of headers) {
			for (const definition of definitions) types.set(definition.name, definition);
			if (module === LanguageVersion.#global) continue;
			this.#modules.set(module, definitions.map(({ name }) => name));
			for (const { name } of definitions) owners.add(name, module);
		}
		const workspace = this.findType(LanguageVersion.#workspace);
		if (workspace === null) return;
		const { methods, fields } = workspace.members;
		for (const { name, parameters, result } of methods) this.addFunction(new FunctionDefinition(name, parameters, result, LanguageVersion.workspace));
		for (const field of fields) this.addVariable(new VariableDefinition(field, new Span(0, Infinity)));
	}

	static get workspace(): string { return `@${LanguageVersion.#workspace}`; }

	get hasModules(): boolean { return this.#modules.size > 0; }
	get hasHoles(): boolean { return this.#isRecent; }
	get modules(): Iterable<string> { return this.#modules.keys(); }
	get types(): string[] { return Array.from(this.#types.keys()).filter(name => name !== LanguageVersion.#workspace); }

	findType(name: string): TypeDefinition | null {
		return this.#types.get(name) ?? null;
	}

	findTypes(module: string): readonly string[] | null {
		return this.#modules.get(module) ?? null;
	}

	findModule(type: string): string | null {
		return this.#owners.get(type) ?? null;
	}

	lineage(type: GenericType): (readonly [GenericType, TypeDefinition])[] {
		const lineage: (readonly [GenericType, TypeDefinition])[] = [];
		const visited = new Set<string>();
		let next: GenericType | null = type;
		while (next !== null) {
			const { base, inner } = next;
			const definition = this.findType(base);
			// Not simplified: without the visited check, headers whose types inherit each other never end.
			if (definition === null || visited.has(base)) break;
			visited.add(base);
			lineage.push([next, definition]);
			const { generics, parent } = definition;
			const substitution: Substitution = new Substitution(generics, inner);
			next = Nullable.map(parent, ancestor => substitution.apply(ancestor));
		}
		return lineage;
	}

	findMembers(type: GenericType): MemberSet | null {
		const lineage = this.lineage(type);
		if (lineage.length === 0) return null;
		const methods = new Map<string, FunctionDefinition>();
		const fields = new Map<string, Declaration>();
		for (const [index, [{ base, inner }, { generics, members }]] of lineage.entries()) {
			const owner = index === 0 ? `${type}` : base;
			const substitution: Substitution = new Substitution(generics, inner);
			for (const method of members.methods) methods.add(method.format(), method.map(substitution, owner));
			for (const field of members.fields) fields.add(field.name, field.map(substitution));
		}
		return new MemberSet(Array.from(methods.values()), Array.from(fields.values()));
	}

	isKeyword(word: string): boolean {
		const kind = LanguageVersion.#keywords.get(word);
		switch (kind) {
		case KeywordKind.basic: return true;
		case KeywordKind.modular: return this.hasModules;
		case KeywordKind.recent: return this.#isRecent;
		default: return false;
		}
	}

	offers(word: string): boolean {
		return LanguageVersion.#keywords.get(word) === KeywordKind.reserved || this.isKeyword(word);
	}

	static knows(word: string): boolean {
		return LanguageVersion.#keywords.has(word);
	}

	static typeOf(literal: string): GenericType | null;
	static typeOf(token: Token): GenericType | null;
	static typeOf(source: string | Token): GenericType | null {
		if (typeof source !== "string") return LanguageVersion.#ofToken(source);
		return LanguageVersion.#ofLiteral(source);
	}

	static endsValue(token: Token): boolean {
		const { type } = token;
		if (type === TokenType.closing || type === TokenType.character) return true;
		if (type === TokenType.keyword) return LanguageVersion.typeOf(token) !== null;
		return token.isWord || token.is(")") || token.is("]");
	}

	static #ofToken({ type, value }: Token): GenericType | null {
		switch (type) {
		case TokenType.opening:
		case TokenType.literal:
		case TokenType.closing: return new GenericType("String");
		case TokenType.character: return new GenericType("Character");
		case TokenType.keyword: return LanguageVersion.#ofKeyword(value);
		default: return LanguageVersion.#ofLiteral(value);
		}
	}

	static #ofKeyword(word: string): GenericType | null {
		if (word === "nan" || word === "infinity") return new GenericType("Number");
		return LanguageVersion.#ofLiteral(word);
	}

	static #ofLiteral(literal: string): GenericType | null {
		if (literal === "true" || literal === "false") return new GenericType("Boolean");
		if (literal === "null") return new GenericType("Null");
		return /^\d/.test(literal) ? new GenericType("Number") : null;
	}
}
//#endregion
