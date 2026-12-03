"use strict";

import "adaptive-extender/core";
import { type ImportDefinition } from "./import-definition.js";
import { type FunctionDefinition, type VariableDefinition } from "./symbol-definitions.js";
import { type Token } from "./token.js";

//#region Symbol table
export class SymbolTable {
	#functions: FunctionDefinition[] = [];
	#variables: VariableDefinition[] = [];
	#overloads: Map<string, FunctionDefinition[]> = new Map();
	#shadows: Map<string, VariableDefinition[]> = new Map();
	#nullables: Set<string> = new Set();

	get functions(): readonly FunctionDefinition[] { return this.#functions; }

	addFunction(definition: FunctionDefinition): void {
		const { name } = definition;
		const overloads = this.#overloads;
		this.#functions.push(definition);
		overloads.add(name, []);
		overloads.get(name)?.push(definition);
	}

	addVariable(definition: VariableDefinition): void {
		const { name, type } = definition;
		const shadows = this.#shadows;
		this.#variables.push(definition);
		shadows.add(name, []);
		shadows.get(name)?.push(definition);
		if (type.isNullable) this.#nullables.add(name);
	}

	findFunctions(name: string): readonly FunctionDefinition[] {
		return this.#overloads.get(name) ?? [];
	}

	findVariables(offset: number): VariableDefinition[] {
		return this.#variables.filter(variable => variable.isInScope(offset)).reverse();
	}

	findVariable(name: string, offset: number): VariableDefinition | null {
		return this.#shadows.get(name)?.findLast(variable => variable.isInScope(offset)) ?? null;
	}

	declares(name: string): boolean {
		return this.#shadows.has(name) || this.#overloads.has(name);
	}

	mayBeNull(name: string): boolean {
		return this.#nullables.has(name);
	}
}
//#endregion

//#region Script table
export class ScriptTable extends SymbolTable {
	#imports: ImportDefinition[] = [];
	#globals: Token[] = [];

	get imports(): readonly ImportDefinition[] { return this.#imports; }
	get globals(): readonly Token[] { return this.#globals; }

	addImport(definition: ImportDefinition): void {
		this.#imports.push(definition);
	}

	addGlobal(token: Token): void {
		this.#globals.push(token);
	}

	isImported(name: string): boolean {
		return this.#imports.some(definition => definition.imports(name));
	}
}
//#endregion
