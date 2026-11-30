"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { type Substitution } from "./generic-type.js";
import { type Cursor, type Span } from "./span.js";

//#region Declaration
export class Declaration {
	#name: string;
	#type: string;

	constructor(name: string, type: string) {
		this.#name = name;
		this.#type = type;
	}

	get name(): string { return this.#name; }
	get type(): string { return this.#type; }

	format(): string { return `${this.#name} ${this.#type}`; }

	map(substitution: Substitution): Declaration {
		return new Declaration(this.#name, substitution.apply(this.#type));
	}
}
//#endregion

//#region Variable definition
export class VariableDefinition extends Declaration {
	#scope: Span;

	constructor(declaration: Declaration, scope: Span) {
		super(declaration.name, declaration.type);
		this.#scope = scope;
	}

	isInScope(cursor: Cursor): boolean {
		return this.#scope.contains(cursor);
	}

	compareTo(other: VariableDefinition): number {
		return this.#scope.start.compareTo(other.#scope.start);
	}
}
//#endregion

//#region Function definition
export class FunctionDefinition {
	#name: string;
	#parameters: Declaration[];
	#result: string;
	#owner: string | null;

	constructor(name: string, parameters: Declaration[], result: string, owner: string | null) {
		this.#name = name;
		this.#parameters = parameters;
		this.#result = result;
		this.#owner = owner;
	}

	get name(): string { return this.#name; }
	get parameters(): Declaration[] { return this.#parameters; }
	get result(): string { return this.#result; }

	get isOperator(): boolean { return this.#name.startsWith("["); }

	format(owner: string | null = this.#owner): string {
		const prefix = owner !== null ? `${owner}.` : String.empty;
		return `${prefix}${this.#name}(${this.#parameters.map(parameter => parameter.format()).join(", ")}) ${this.#result}`;
	}

	map(substitution: Substitution, owner: string): FunctionDefinition {
		return new FunctionDefinition(this.#name, this.#parameters.map(parameter => parameter.map(substitution)), substitution.apply(this.#result), owner);
	}

	static indexFor(overloads: readonly FunctionDefinition[], active: number): number {
		const index = overloads.findIndex(({ parameters }) => parameters.length > active);
		return index !== -1 ? index : overloads.length - 1;
	}

	static pickFor(overloads: readonly FunctionDefinition[], count: number): FunctionDefinition {
		return overloads.find(({ parameters }) => parameters.length === count) ?? overloads[FunctionDefinition.indexFor(overloads, count)];
	}
}
//#endregion

//#region Member set
export class MemberSet {
	#methods: FunctionDefinition[];
	#fields: Declaration[];

	constructor(methods: FunctionDefinition[], fields: Declaration[]) {
		this.#methods = methods;
		this.#fields = fields;
	}

	get methods(): FunctionDefinition[] { return this.#methods; }
	get fields(): Declaration[] { return this.#fields; }
	get operations(): FunctionDefinition[] { return this.#methods.filter(({ isOperator }) => !isOperator); }

	findField(name: string): Declaration | null {
		return this.#fields.find(field => field.name === name) ?? null;
	}

	findMethods(name: string): FunctionDefinition[] {
		return this.#methods.filter(method => method.name === name);
	}

	findIndexer(): FunctionDefinition | null {
		return this.findMethods("[]").find(({ parameters }) => parameters.length === 1) ?? null;
	}

	findUnary(operator: string): FunctionDefinition | null {
		return this.findMethods(`[${operator}]`).find(({ parameters }) => parameters.length === 0) ?? null;
	}

	findBinaries(operator: string): FunctionDefinition[] {
		return this.findMethods(`[${operator}]`).filter(({ parameters }) => parameters.length > 0);
	}

	findBinary(operator: string, operand: string | null): FunctionDefinition | null {
		return this.findBinaries(operator).find(({ parameters }) => parameters[0].type === operand) ?? null;
	}
}
//#endregion

//#region Type definition
export class TypeDefinition {
	#name: string;
	#generics: string[];
	#parent: string | null;
	#members: MemberSet;

	constructor(name: string, generics: string[], parent: string | null, members: MemberSet) {
		this.#name = name;
		this.#generics = generics;
		this.#parent = parent;
		this.#members = members;
	}

	get name(): string { return this.#name; }
	get generics(): string[] { return this.#generics; }
	get parent(): string | null { return this.#parent; }
	get members(): MemberSet { return this.#members; }

	get isTemplate(): boolean { return this.#generics.length > 0; }

	format(): string {
		const { fields, operations } = this.#members;
		const generics = this.isTemplate ? `<${this.#generics.join(", ")}>` : String.empty;
		const parent = Nullable.map(this.#parent, name => ` from ${name}`) ?? String.empty;
		const lines = [...fields, ...operations].map(member => `\n  ${member.format()}`);
		if (lines.length > 0) lines.push("\n");
		return `${this.#name}${generics}${parent} {${lines.join(String.empty)}}`;
	}
}
//#endregion
