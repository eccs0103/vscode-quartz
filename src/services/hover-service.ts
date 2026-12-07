"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { type Hover, MarkupKind, type Position } from "vscode-languageserver-types";
import { GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { type Declaration, FunctionDefinition, type TypeDefinition } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "./script.js";
import { TypeResolver } from "./type-resolver.js";

//#region Hover service
export class HoverService {
	static #stops: Map<string, string> = new Map([["and", "true"], ["or", "false"]]);

	static getHover(script: Script, position: Position): Hover | null {
		const { document, tokens } = script;
		const offset = document.offsetAt(position);
		const index = script.indexAt(offset);
		if (index === null) return null;
		const token = tokens[index];
		const value = HoverService.#describe(new TypeResolver(script, token.end), index);
		return Nullable.map(value, text => ({ contents: { kind: MarkupKind.Markdown, value: text }, range: script.toRange(token) }));
	}

	static #describe(resolver: TypeResolver, index: number): string | null {
		const { script } = resolver;
		const token = script.tokens[index];
		const { type, value } = token;
		switch (type) {
		case TokenType.opening: return HoverService.#ofText(script, token, script.tokens[index + 1]);
		case TokenType.literal: return HoverService.#ofText(script, token, token);
		case TokenType.closing: return HoverService.#ofText(script, token, script.tokens[index - 1]);
		case TokenType.character:
		case TokenType.number: return HoverService.#ofType(LanguageVersion.typeOf(token));
		case TokenType.operator: return HoverService.#ofSign(resolver, index, value);
		case TokenType.keyword: return token.isOperator ? HoverService.#ofOperator(resolver, index) : HoverService.#ofWord(resolver, index);
		case TokenType.identifier: return HoverService.#ofWord(resolver, index);
		default: return null;
		}
	}

	static #ofText({ table, version }: Script, token: Token, literal: Token | undefined): string | null {
		const definition = table.imports.find(({ source }) => source === literal);
		if (definition === undefined) return HoverService.#ofType(LanguageVersion.typeOf(token));
		const { module } = definition;
		const types = Nullable.map(module, name => version.findTypes(name));
		return Nullable.map(types, names => HoverService.#toMarkdown(`"${module}" {\n${names.map(name => `  ${name}`).join("\n")}\n}`));
	}

	static #ofType(type: GenericType | null): string | null {
		return Nullable.map(type, known => HoverService.#toMarkdown(known.toString()));
	}

	static #ofSign(resolver: TypeResolver, index: number, value: string): string | null {
		switch (value) {
		case ".": return null;
		case "?": return HoverService.#ofDefinition(resolver.script.version.findType(GenericType.nullable));
		default: return HoverService.#ofOperator(resolver, index);
		}
	}

	static #ofDefinition(definition: TypeDefinition | null): string | null {
		return Nullable.map(definition, known => HoverService.#toMarkdown(known.format()));
	}

	static #ofOperator(resolver: TypeResolver, index: number): string | null {
		const { script } = resolver;
		const { value } = script.tokens[index];
		const right = resolver.right(index);
		if (right === null) return null;
		if (!resolver.endsValue(index - 1)) {
			const method = script.findMembers(right)?.findUnary(value) ?? null;
			return Nullable.map(method, definition => HoverService.#toMarkdown(definition.format(right.toString())));
		}
		const left = resolver.left(index);
		if (left === null) return null;
		const operation = resolver.operation(left, value, right);
		if (operation === null) return null;
		const stop = HoverService.#stops.get(value);
		const note = stop !== undefined ? `\n_Stops early: the right side runs only when the left side is \`${stop}\`._` : String.empty;
		return HoverService.#toMarkdown(operation.format(`${left}`), note);
	}

	static #ofWord(resolver: TypeResolver, index: number): string | null {
		const { tokens } = resolver.script;
		const { value } = tokens[index];
		if (tokens[index - 1]?.value !== ".") return HoverService.#ofType(LanguageVersion.typeOf(tokens[index])) ?? HoverService.#ofName(resolver, value, index);
		const members = resolver.members(index - 2);
		return HoverService.#ofOverloads(resolver, members?.findMethods(value) ?? [], index) ?? HoverService.#ofDeclaration(members?.findField(value) ?? null);
	}

	static #ofName(resolver: TypeResolver, name: string, index: number): string | null {
		const { offset, script } = resolver;
		const { table, version } = script;
		const local = HoverService.#ofDeclaration(table.findVariable(name, offset));
		if (local !== null) return local;

		const module = version.findModule(name);
		const definition = version.findType(name);
		if (definition !== null) return HoverService.#toMarkdown(definition.format(), module !== null ? `\n_from "${module}"_` : String.empty);

		return HoverService.#ofOverloads(resolver, resolver.findFunctions(name), index) ?? HoverService.#ofDeclaration(version.findVariable(name, offset));
	}

	static #ofDeclaration(declaration: Declaration | null): string | null {
		return Nullable.map(declaration, known => HoverService.#toMarkdown(known.format()));
	}

	static #ofOverloads(resolver: TypeResolver, overloads: readonly FunctionDefinition[], index: number): string | null {
		if (overloads.length === 0) return null;
		const open = index + 1;
		const overload = resolver.script.tokens[open]?.is("(") === true ? resolver.pick(overloads, open) : overloads[0];
		const extra = overloads.length - 1;
		const note = extra > 0 ? `\n_+${extra} ${extra === 1 ? "overload" : "overloads"}_` : String.empty;
		return HoverService.#toMarkdown(overload.format(), note);
	}

	static #toMarkdown(code: string, note: string = String.empty): string {
		return `\`\`\`quartz\n${code}\n\`\`\`${note}`;
	}
}
//#endregion
