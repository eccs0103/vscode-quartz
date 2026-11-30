"use strict";

import "adaptive-extender/core";
import { LanguageVersion } from "../models/language-version.js";
import { FunctionDefinition, TypeDefinition, VariableDefinition } from "../models/symbol-definitions.js";
import { SymbolTable } from "./symbol-table.js";

//#region Resolution context
export class ResolutionContext {
	#text: string;
	#line: number;
	#runtime: SymbolTable;
	#document: SymbolTable;
	#version: LanguageVersion;

	constructor(text: string, line: number, runtime: SymbolTable, document: SymbolTable, version: LanguageVersion) {
		this.#text = text;
		this.#line = line;
		this.#runtime = runtime;
		this.#document = document;
		this.#version = version;
	}

	get text(): string { return this.#text; }
	get line(): number { return this.#line; }
	get runtime(): SymbolTable { return this.#runtime; }
	get document(): SymbolTable { return this.#document; }

	findType(name: string): TypeDefinition | null {
		return this.#runtime.getType(name);
	}

	findVisibleType(name: string): TypeDefinition | null {
		if (this.#version.findModule(name) !== null && !this.#document.isImported(name)) return null;
		return this.findType(name);
	}

	findFunctions(name: string): FunctionDefinition[] | null {
		return this.#runtime.getFunctions(name) ?? this.#document.getFunctions(name);
	}

	findVariable(name: string): VariableDefinition | null {
		const line = this.#line;
		return this.#document.findVariableAt(name, line) ?? this.#runtime.findVariableAt(name, line);
	}
}
//#endregion
