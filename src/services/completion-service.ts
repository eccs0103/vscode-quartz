"use strict";

import "adaptive-extender/core";
import { type CompletionItem, CompletionItemKind, Position, TextEdit } from "vscode-languageserver-types";
import { LanguageVersion } from "../models/language-version.js";
import { Cursor } from "../models/span.js";
import { type ScriptTable } from "../models/symbol-table.js";
import { type Script } from "./script.js";
import { SourceScan } from "./source-scan.js";
import { TypeResolver } from "./type-resolver.js";

//#region Completion service
export class CompletionService {
	static #access: RegExp = /\.\s*([A-Za-z_]\w*)?$/;
	static #openModule: RegExp = /\bfrom\s*"[^"\n]*$/;
	static #startModule: RegExp = /\bfrom\s+$/;
	static #startUse: RegExp = /\bfrom\s*"[^"\n]*"\s*\w*$/;
	static #endUse: RegExp = /\bfrom\s*"[^"\n]*"\s*use\s+$/;
	static #members: RegExp = /\bfrom\s*"([^"\n]*)"\s*use\s*\{([^{}]*)$/;
	static #rest: RegExp = /^[^{}();]*/;
	static #word: RegExp = /[A-Za-z_]\w*/g;

	static getCompletions(script: Script, position: Position): CompletionItem[] {
		const { text, document, version } = script;
		const offset = document.offsetAt(position);
		const scan = new SourceScan(text.slice(0, offset));
		if (scan.isComment) return [];
		const imports = version.hasModules ? CompletionService.#findImportItems(version, scan, text.slice(offset)) : null;
		if (imports !== null) return imports;
		if (scan.isString) return [];

		const access = scan.skeleton.search(CompletionService.#access);
		const cursor = new Cursor(position.line, position.character);
		if (access !== -1) return CompletionService.#getMembers(new TypeResolver(script, cursor), access);
		return CompletionService.#getContext(script, cursor);
	}

	static #findImportItems(version: LanguageVersion, scan: SourceScan, after: string): CompletionItem[] | null {
		const { code } = scan;
		const modules = Array.from(version.modules, label => ({ label, kind: CompletionItemKind.Module, detail: "module" }));
		if (scan.isString) return CompletionService.#openModule.test(code) ? modules : null;
		if (CompletionService.#startModule.test(code)) return modules.map(item => ({ ...item, label: `"${item.label}"` }));
		if (CompletionService.#endUse.test(code)) return [];
		if (CompletionService.#startUse.test(code)) return [CompletionService.#toKeyword("use")];

		const match = CompletionService.#members.exec(code);
		if (match === null) return null;
		const [, module, inner] = match;
		const word = CompletionService.#word;
		const rest = new SourceScan(after).code.match(CompletionService.#rest)?.[0] ?? String.empty;
		const listed: string[] = `${inner.slice(0, inner.lastIndexOf(",") + 1)} ${rest.slice(rest.search(/\W|$/))}`.match(word) ?? [];
		const types = version.findTypes(module) ?? [];
		return types.filter(type => !listed.includes(type)).map(type => CompletionService.#toClass(type));
	}

	static #getImportEdit(type: string, module: string, table: ScriptTable): TextEdit {
		const { imports } = table;
		const known = imports.find(definition => definition.module === module && definition.isComplete);
		const member = known?.members.at(-1);
		if (member !== undefined) return TextEdit.insert(member.span.end, `, ${type}`);
		const line = `from "${module}" use { ${type} };`;
		const previous = imports.at(-1);
		if (previous === undefined) return TextEdit.insert(Position.create(0, 0), `${line}\n\n`);
		if (!previous.isComplete) return TextEdit.insert(Position.create(0, 0), `${line}\n`);
		return TextEdit.insert(previous.end, `\n${line}`);
	}

	static #getMembers(resolver: TypeResolver, dot: number): CompletionItem[] {
		const members = resolver.membersAt(dot);
		if (members === null) return [];
		return CompletionService.#unique([
			...members.operations.map(method => ({ label: method.name, kind: CompletionItemKind.Method, detail: method.format() })),
			...members.fields.map(({ name, type }) => ({ label: name, kind: CompletionItemKind.Field, detail: type }))
		]);
	}

	static #getContext({ table, version }: Script, cursor: Cursor): CompletionItem[] {
		return CompletionService.#unique([
			...Array.from(LanguageVersion.keywords, keyword => CompletionService.#toKeyword(keyword)),
			...table.functions.map(definition => ({ label: definition.name, kind: CompletionItemKind.Function, detail: definition.format() })),
			...table.findVariables(cursor).map(({ name, type }) => ({ label: name, kind: CompletionItemKind.Variable, detail: type })),
			...version.types.map(name => CompletionService.#toType(name, version.findModule(name), table)),
			...version.functions.map(definition => ({ label: definition.name, kind: CompletionItemKind.Function, detail: definition.format() })),
			...version.findVariables(cursor).map(variable => ({ label: variable.name, kind: CompletionItemKind.Variable, detail: `${LanguageVersion.workspace}.${variable.format()}` }))
		]);
	}

	static #toType(name: string, module: string | null, table: ScriptTable): CompletionItem {
		const item = CompletionService.#toClass(name);
		if (module === null || table.isImported(name)) return item;
		return { ...item, detail: `class ${name}, adds the import from "${module}"`, additionalTextEdits: [CompletionService.#getImportEdit(name, module, table)] };
	}

	static #toClass(name: string): CompletionItem {
		return { label: name, kind: CompletionItemKind.Class, detail: `class ${name}` };
	}

	static #toKeyword(label: string): CompletionItem {
		return { label, kind: CompletionItemKind.Keyword, detail: "keyword" };
	}

	static #unique(items: readonly CompletionItem[]): CompletionItem[] {
		const unique = new Map<string, CompletionItem>();
		for (const item of items) unique.add(item.label, item);
		return Array.from(unique.values());
	}
}
//#endregion
