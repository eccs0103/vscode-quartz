"use strict";

import "adaptive-extender/node";
import { CompletionItem, CompletionItemKind, Position, TextEdit } from "vscode-languageserver-types";
import { TextDocument } from "vscode-languageserver-textdocument";
import { SymbolService } from "./symbol-service.js";
import { SourceScan, Place } from "./source-scan.js";
import { SymbolTable } from "./symbol-table.js";
import { TypeResolver } from "./type-resolver.js";
import { LanguageKeywords } from "../models/language-keywords.js";

//#region Completion builder
class CompletionBuilder {
	#items: CompletionItem[] = [];
	#added: Set<string> = new Set();

	add(label: string, kind: CompletionItemKind, detail: string): void {
		const added = this.#added;
		if (added.has(label)) return;
		added.add(label);
		this.#items.push({ label, kind, detail });
	}

	addType(label: string, module: string, edit: TextEdit): void {
		const added = this.#added;
		if (added.has(label)) return;
		added.add(label);
		this.#items.push({ label, kind: CompletionItemKind.Class, detail: `class ${label}, adds the import from "${module}"`, additionalTextEdits: [edit] });
	}

	build(): CompletionItem[] {
		return this.#items;
	}
}
//#endregion

//#region Completion service
export class CompletionService {
	static #access: RegExp = /\.([A-Za-z_]\w*)?$/;
	static #openModule: RegExp = /\bfrom\s*"[^"\n]*$/;
	static #startModule: RegExp = /\bfrom\s+$/;
	static #startUse: RegExp = /\bfrom\s*"[^"\n]*"\s*\w*$/;
	static #endUse: RegExp = /\bfrom\s*"[^"\n]*"\s*use\s+$/;
	static #members: RegExp = /\bfrom\s*"([^"\n]*)"\s*use\s*\{([^{}]*)$/;
	static #rest: RegExp = /^[^{}();]*/;
	static #word: RegExp = /[A-Za-z_]\w*/g;

	#symbols: SymbolService;

	constructor(symbols: SymbolService) {
		this.#symbols = symbols;
	}

	getCompletions(document: TextDocument, position: Position): CompletionItem[] {
		const symbols = this.#symbols;
		const text = document.getText();
		const offset = document.offsetAt(position);
		const scan = new SourceScan(text.slice(0, offset));
		if (scan.isComment) return [];
		if (symbols.version.hasModules) {
			const items = this.#getImportItems(scan, text.slice(offset));
			if (items !== null) return items;
		}
		if (scan.place === Place.string) return [];

		const before = scan.skeleton;
		const table = symbols.getDocumentTable(document);

		const dotMatch = CompletionService.#access.exec(before);
		if (dotMatch !== null) {
			const dotIndex = before.length - dotMatch[0].length;
			const receiver = symbols.typeAt(before, dotIndex, position.line, table);
			if (receiver !== null) return this.#getMembersOf(receiver);
			return [];
		}

		return this.#getContextItems(position, table);
	}

	#getImportItems(scan: SourceScan, after: string): CompletionItem[] | null {
		const { version } = this.#symbols;
		const { code } = scan;
		const builder = new CompletionBuilder();

		if (scan.place === Place.string) {
			if (!CompletionService.#openModule.test(code)) return null;
			for (const module of version.modules) builder.add(module, CompletionItemKind.Module, "module");
			return builder.build();
		}

		if (CompletionService.#startModule.test(code)) {
			for (const module of version.modules) builder.add(`"${module}"`, CompletionItemKind.Module, "module");
			return builder.build();
		}

		if (CompletionService.#endUse.test(code)) return [];

		if (CompletionService.#startUse.test(code)) {
			builder.add("use", CompletionItemKind.Keyword, "keyword");
			return builder.build();
		}

		const match = CompletionService.#members.exec(code);
		if (match === null) return null;
		const [, module, inner] = match;
		const types = version.findTypes(module);
		if (types === null) return [];
		const word = CompletionService.#word;
		const rest = new SourceScan(after).code.match(CompletionService.#rest)?.[0] ?? String.empty;
		const listed = new Set([...(inner.slice(0, inner.lastIndexOf(",") + 1).match(word) ?? []), ...(rest.slice(rest.search(/\W|$/)).match(word) ?? [])]);
		for (const type of types) if (!listed.has(type)) builder.add(type, CompletionItemKind.Class, `class ${type}`);
		return builder.build();
	}

	#getImportEdit(type: string, module: string, table: SymbolTable): TextEdit {
		const { imports } = table;
		for (const definition of imports) {
			const last = definition.members.at(-1);
			if (definition.module !== module || !definition.isComplete || last === undefined) continue;
			return TextEdit.insert(last.span.end.toPosition(), `, ${type}`);
		}
		const line = `from "${module}" use { ${type} };`;
		const previous = imports.at(-1);
		if (previous === undefined || !previous.isComplete) return TextEdit.insert(Position.create(0, 0), `${line}\n${previous === undefined ? "\n" : String.empty}`);
		return TextEdit.insert(previous.end.toPosition(), `\n${line}`);
	}

	#getMembersOf(rawType: string): CompletionItem[] {
		const symbols = this.#symbols;
		const { base, typeArgs } = TypeResolver.toGeneric(rawType);
		const rootType = symbols.getType(base);
		if (rootType === null) return [];

		const substitution = TypeResolver.toSubstitution(rootType.typeParams, typeArgs);
		const { methods, fields } = symbols.getAllMembers(base);
		const builder = new CompletionBuilder();

		const methodOverloads = new Map<string, typeof methods>();
		for (const method of methods) {
			if (method.name.startsWith("[")) continue;
			methodOverloads.add(method.name, []);
			methodOverloads.get(method.name)?.push(method);
		}

		for (const [label, overloads] of methodOverloads) {
			const first = overloads[0];
			const prefix = (first.owner === base) ? rawType : (first.owner ?? base);
			const detail = `${prefix}.${label}(${first.parameters.map(parameter => `${parameter.name} ${TypeResolver.mapWith(parameter.typeName, substitution)}`).join(", ")}) ${TypeResolver.mapWith(first.result, substitution)}`;
			builder.add(label, CompletionItemKind.Method, detail);
		}

		for (const { name: label, typeName } of fields) builder.add(label, CompletionItemKind.Field, TypeResolver.mapWith(typeName, substitution));

		return builder.build();
	}

	#getContextItems(position: Position, table: SymbolTable): CompletionItem[] {
		const { runtime, version } = this.#symbols;
		const builder = new CompletionBuilder();

		for (const keyword of LanguageKeywords.values()) builder.add(keyword, CompletionItemKind.Keyword, "keyword");

		this.#addFunctionItems(builder, table);
		for (const { name, typeName } of table.getVariablesAt(position.line)) builder.add(name, CompletionItemKind.Variable, typeName);

		for (const name of runtime.typeNames()) {
			if (name === "Workspace") continue;
			const module = version.findModule(name);
			if (module !== null && !table.isImported(name)) builder.addType(name, module, this.#getImportEdit(name, module, table));
			else builder.add(name, CompletionItemKind.Class, `class ${name}`);
		}

		this.#addFunctionItems(builder, runtime);

		for (const { name, typeName, owner } of runtime.getVariablesAt(position.line)) builder.add(name, CompletionItemKind.Variable, owner !== null ? `${owner}.${name} ${typeName}` : typeName);

		return builder.build();
	}

	#addFunctionItems(builder: CompletionBuilder, table: SymbolTable): void {
		for (const [name, overloads] of table.functionEntries()) {
			const first = overloads[0];
			const prefix = first.owner !== null ? `${first.owner}.` : '';
			const detail = `${prefix}${name}(${first.parameters.map(parameter => `${parameter.name} ${parameter.typeName}`).join(", ")}) ${first.result}`;
			builder.add(name, CompletionItemKind.Function, detail);
		}
	}
}
//#endregion
