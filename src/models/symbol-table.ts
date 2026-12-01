"use strict";

import "adaptive-extender/core";
import { type ImportDefinition } from "./import-definition.js";
import { type FunctionDefinition, type VariableDefinition } from "./symbol-definitions.js";
import { type Token } from "./token.js";

//#region Symbol table
export class SymbolTable {
	#functions: FunctionDefinition[] = [];
	#variables: VariableDefinition[] = [];

	get functions(): readonly FunctionDefinition[] { return this.#functions; }

	addFunction(definition: FunctionDefinition): void {
		this.#functions.push(definition);
	}

	addVariable(definition: VariableDefinition): void {
		this.#variables.push(definition);
	}

	findFunctions(name: string): FunctionDefinition[] {
		return this.#functions.filter(definition => definition.name === name);
	}

	findVariables(offset: number): VariableDefinition[] {
		return this.#variables.filter(variable => variable.isInScope(offset)).reverse();
	}

	findVariable(name: string, offset: number): VariableDefinition | null {
		return this.findVariables(offset).find(variable => variable.name === name) ?? null;
	}

	declares(name: string): boolean {
		return [...this.#variables, ...this.#functions].some(definition => definition.name === name);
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
