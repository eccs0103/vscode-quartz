"use strict";

import "adaptive-extender/node";
import { URI, Version } from "adaptive-extender/node";
import FileSystem from "node:fs";
import Path from "node:path";
import { TextDocument } from "vscode-languageserver-textdocument";
import { LanguageVersion } from "../models/language-version.js";
import { HeaderParser } from "./header-parser.js";
import { DocumentParser } from "./document-parser.js";
import { TypeDefinition, FunctionDefinition, VariableDefinition } from "../models/symbol-definitions.js";
import { MemberSet } from "../models/type-members.js";
import { SymbolTable } from "./symbol-table.js";
import { TypeResolver } from "./type-resolver.js";
import { ResolutionContext } from "./resolution-context.js";

//#region Cache entry
class CacheEntry {
	#version: number;
	#table: SymbolTable;

	constructor(version: number, table: SymbolTable) {
		this.#version = version;
		this.#table = table;
	}

	get table(): SymbolTable { return this.#table; }

	isAt(version: number): boolean {
		return this.#version === version;
	}
}
//#endregion

//#region Symbol service
export class SymbolService {
	static #extension: string = ".header.qrz";
	static #global: string = "global";

	#runtime: SymbolTable = new SymbolTable();
	#resolver: TypeResolver = new TypeResolver();
	#cache: Map<string, CacheEntry> = new Map();
	#version: LanguageVersion = new LanguageVersion();

	load(directory: Readonly<URI>, number: string): boolean {
		const root = directory.toPath();
		const numbers = FileSystem.readdirSync(root).sort((left, right) => Version.compare(Version.parse(right), Version.parse(left)));
		const isKnown = numbers.includes(number);
		this.#loadFolder(Path.join(root, isKnown ? number : numbers[0]));
		return isKnown || number === "latest";
	}

	#loadFolder(folder: string): void {
		const runtime = new SymbolTable();
		const modules = new Map<string, string[]>();
		for (const file of FileSystem.readdirSync(folder)) {
			const module = Path.basename(file, SymbolService.#extension);
			const header = new HeaderParser(FileSystem.readFileSync(Path.join(folder, file), "utf8")).parse();
			if (module !== SymbolService.#global) modules.set(module, Array.from(header.typeNames()));
			runtime.merge(header);
		}
		this.#runtime = runtime;
		this.#version = new LanguageVersion(modules);
		this.#resolver = new TypeResolver();
		this.#cache.clear();
		this.#addWorkspaceGlobals();
	}

	forget(uri: string): void {
		this.#cache.delete(uri);
	}

	parse(code: string): SymbolTable {
		return new DocumentParser(code, this.#version).parse();
	}

	getDocumentTable(document: TextDocument): SymbolTable {
		const cache = this.#cache;
		const { uri, version } = document;
		const cached = cache.get(uri);
		if (cached !== undefined && cached.isAt(version)) return cached.table;
		const table = new DocumentParser(document.getText(), this.#version).parse();
		cache.set(uri, new CacheEntry(version, table));
		return table;
	}

	getAllMembers(baseTypeName: string): MemberSet {
		return this.#resolver.getAllMembers(baseTypeName, this.#runtime);
	}

	typeAt(text: string, end: number, line: number, table: SymbolTable): string | null {
		return this.#resolver.typeAt(end, new ResolutionContext(text, line, this.#runtime, table, this.#version));
	}

	getType(name: string): TypeDefinition | null {
		return this.#runtime.getType(name);
	}

	get runtime(): SymbolTable { return this.#runtime; }
	get version(): LanguageVersion { return this.#version; }

	#addWorkspaceGlobals(): void {
		const runtime = this.#runtime;
		const workspace = runtime.getType("Workspace");
		if (workspace === null) return;
		const scope = FunctionDefinition.scopeSpan(0, Number.MAX_SAFE_INTEGER);
		for (const method of workspace.methods) runtime.addFunction(new FunctionDefinition(method.name, method.parameters, method.result, "@Workspace", scope));
		for (const { name, typeName } of workspace.fields) if (!runtime.hasVariable(name)) runtime.addVariable(new VariableDefinition(name, typeName, scope, "@Workspace"));
	}
}
//#endregion
