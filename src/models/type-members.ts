"use strict";

import "adaptive-extender/core";
import { FunctionDefinition } from "./symbol-definitions.js";
import { FieldDefinition } from "./symbol-definitions.js";

//#region Generic type
export class GenericType {
	static #nullable: string = "Nullable";

	#base: string;
	#typeArgs: string[];

	constructor(base: string, typeArgs: string[]) {
		this.#base = base;
		this.#typeArgs = typeArgs;
	}

	get base(): string { return this.#base; }
	get typeArgs(): string[] { return this.#typeArgs; }

	get isNullable(): boolean { return this.#base === GenericType.#nullable && this.#typeArgs.length === 1; }

	format(): string {
		const base = this.#base;
		const typeArgs = this.#typeArgs;
		return typeArgs.length > 0 ? `${base}<${typeArgs.join(", ")}>` : base;
	}
}
//#endregion

//#region Member set
export class MemberSet {
	#methods: FunctionDefinition[];
	#fields: FieldDefinition[];

	constructor(methods: FunctionDefinition[], fields: FieldDefinition[]) {
		this.#methods = methods;
		this.#fields = fields;
	}

	get methods(): FunctionDefinition[] { return this.#methods; }
	get fields(): FieldDefinition[] { return this.#fields; }

	findMethod(name: string): FunctionDefinition | null {
		return this.#methods.find(entry => entry.name === name && !entry.name.startsWith("[")) ?? null;
	}

	findField(name: string): FieldDefinition | null {
		return this.#fields.find(entry => entry.name === name) ?? null;
	}
}
//#endregion
