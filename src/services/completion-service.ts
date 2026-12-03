"use strict";

import "adaptive-extender/core";
import { type CompletionItem, CompletionItemKind, Position, TextEdit } from "vscode-languageserver-types";
import { LanguageVersion } from "../models/language-version.js";
import { PlaceKind } from "../models/place.js";
import { type Declaration, type FunctionDefinition } from "../models/symbol-definitions.js";
import { type ScriptTable } from "../models/symbol-table.js";
import { TokenType } from "../models/token.js";
import { DocumentParser } from "./document-parser.js";
import { type Script } from "./script.js";
import { TypeResolver } from "./type-resolver.js";

//#region Completion service
export class CompletionService {
	static getCompletions(script: Script, position: Position): CompletionItem[] {
		const { document, isHeader } = script;
		const offset = document.offsetAt(position);
		if (isHeader || script.isComment(offset)) return [];
		const before = script.tokensBefore(offset);
		const last = before.at(-1);
		if (last?.type === TokenType.number && last.covers(offset)) return [];
		const isOpen = last?.isOpenAt(offset) === true;
		const isTyped = last !== undefined && last.isName && last.end >= offset;
		if (isOpen || isTyped) before.pop();
		const { text, version } = script;
		const parser = new DocumentParser(before, text);
		const table = parser.parse(version);
		const { kind, keywords } = parser.place;
		const words = keywords.filter(keyword => version.offers(keyword)).map(keyword => CompletionService.#toKeyword(keyword));
		switch (kind) {
		case PlaceKind.module: return CompletionService.#getModules(version, isOpen);
		case PlaceKind.import: return isOpen ? [] : CompletionService.#getImports(script, table, offset);
		case PlaceKind.member: return isOpen ? [] : CompletionService.#getMembers(new TypeResolver(script, offset), before.length - 2);
		case PlaceKind.type: return isOpen ? [] : [...words, ...CompletionService.#getTypes(script)];
		case PlaceKind.value: return isOpen ? [] : CompletionService.#unique([...words, ...CompletionService.#getContext(script, offset)]);
		default: return isOpen ? [] : words;
		}
	}

	static #getImports({ tokens, version }: Script, { imports }: ScriptTable, offset: number): CompletionItem[] {
		const definition = imports.at(-1);
		if (definition === undefined || definition.module === null) return [];
		const after = tokens.filter(({ start, isName }) => start > offset || start === offset && !isName);
		const end = after.findIndex(({ value }) => /^[{}();]$/.test(value));
		const listed = [...definition.members, ...after.slice(0, end === -1 ? undefined : end)].map(({ value }) => value);
		const types = version.findTypes(definition.module) ?? [];
		return types.filter(type => !listed.includes(type)).map(type => CompletionService.#toClass(type));
	}

	static #getTypes(script: Script): CompletionItem[] {
		return script.version.types.map(name => CompletionService.#toType(name, script));
	}

	static #getModules({ modules }: LanguageVersion, isOpen: boolean): CompletionItem[] {
		return Array.from(modules, module => ({ label: isOpen ? module : `"${module}"`, kind: CompletionItemKind.Module, detail: "module" }));
	}

	static #getMembers(resolver: TypeResolver, index: number): CompletionItem[] {
		const members = resolver.members(index);
		if (members === null) return [];
		return CompletionService.#unique([
			...members.operations.map(method => CompletionService.#toCallable(method, CompletionItemKind.Method)),
			...members.fields.map(field => CompletionService.#toField(field))
		]);
	}

	static #getContext(script: Script, offset: number): CompletionItem[] {
		const { table, version } = script;
		return [
			...table.functions.map(definition => CompletionService.#toCallable(definition, CompletionItemKind.Function)),
			...table.findVariables(offset).map(variable => CompletionService.#toVariable(variable)),
			...CompletionService.#getTypes(script),
			...version.functions.map(definition => CompletionService.#toCallable(definition, CompletionItemKind.Function)),
			...version.findVariables(offset).map(variable => ({ ...CompletionService.#toVariable(variable), detail: `${LanguageVersion.workspace}.${variable.format()}` }))
		];
	}

	static #toType(name: string, script: Script): CompletionItem {
		const item = CompletionService.#toClass(name);
		const { table, version } = script;
		const module = version.findModule(name);
		if (module === null || table.isImported(name)) return item;
		return { ...item, detail: `class ${name}, adds the import from "${module}"`, additionalTextEdits: [CompletionService.#toImport(name, module, script)] };
	}

	static #toImport(type: string, module: string, { document, table }: Script): TextEdit {
		const { imports } = table;
		const known = imports.find(definition => definition.module === module && definition.isComplete);
		const member = known?.members.at(-1);
		if (member !== undefined) return TextEdit.insert(document.positionAt(member.end), `, ${type}`);
		const line = `from "${module}" use { ${type} };`;
		const previous = imports.at(-1);
		if (previous === undefined) return TextEdit.insert(Position.create(0, 0), `${line}\n\n`);
		if (!previous.isComplete) return TextEdit.insert(Position.create(0, 0), `${line}\n`);
		return TextEdit.insert(document.positionAt(previous.end), `\n${line}`);
	}

	static #toCallable(definition: FunctionDefinition, kind: CompletionItemKind): CompletionItem {
		return { label: definition.name, kind, detail: definition.format() };
	}

	static #toVariable({ name, type }: Declaration): CompletionItem {
		return { label: name, kind: type.isOperation ? CompletionItemKind.Function : CompletionItemKind.Variable, detail: type.toString() };
	}

	static #toField({ name, type }: Declaration): CompletionItem {
		return { label: name, kind: type.isOperation ? CompletionItemKind.Method : CompletionItemKind.Field, detail: type.toString() };
	}

	static #toClass(name: string): CompletionItem {
		return { label: name, kind: CompletionItemKind.Class, detail: `class ${name}` };
	}

	static #toKeyword(label: string): CompletionItem {
		return { label, kind: CompletionItemKind.Keyword, detail: "keyword" };
	}

	static #unique(items: readonly CompletionItem[]): CompletionItem[] {
		return Array.from(Map.groupBy(items, ({ label }) => label).values(), ([item]) => item);
	}
}
//#endregion
