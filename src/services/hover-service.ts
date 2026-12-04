"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { type Hover, MarkupKind, type Position } from "vscode-languageserver-types";
import { type GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { type Declaration, FunctionDefinition } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "./script.js";
import { ForwardReader } from "./token-reader.js";
import { TypeResolver } from "./type-resolver.js";

//#region Hover service
export class HoverService {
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
		case TokenType.operator: return value === "." ? null : HoverService.#ofOperator(resolver, index);
		case TokenType.keyword: return token.isOperator ? HoverService.#ofLogical(resolver, index) : HoverService.#ofWord(resolver, index);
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

	static #ofOperator(resolver: TypeResolver, index: number): string | null {
		const { script } = resolver;
		const { symbol } = script.tokens[index];
		const left = resolver.typeAt(index - 1);
		const right = HoverService.#typeAfter(resolver, index + 1);
		if (right === null) return null;
		const owner = left ?? right;
		const members = script.findMembers(owner);
		if (members === null) return null;
		const method = left !== null ? resolver.binary(members, symbol, right) : members.findUnary(symbol);
		if (method !== null) return HoverService.#toMarkdown(method.format(owner.toString()));
		if (left === null || symbol !== "!=") return null;
		const [equality, negation] = resolver.inequality(members, right);
		if (equality === undefined || negation === undefined) return null;
		return HoverService.#toMarkdown(`${equality.format(owner.toString())}\n${negation.format(equality.result.toString())}`);
	}

	static #ofLogical(resolver: TypeResolver, index: number): string | null {
		const { script } = resolver;
		const { symbol } = script.tokens[index];
		const left = resolver.relationAt(index - 1);
		const reader = new ForwardReader(script.tokens, index + 1);
		reader.skipRelation();
		const right = resolver.relationAt(reader.cursor - 1);
		if (left === null || right === null) return null;
		const method = Nullable.map(script.findMembers(left), members => resolver.binary(members, symbol, right));
		return Nullable.map(method, definition => HoverService.#toMarkdown(definition.format(left.toString())));
	}

	static #ofWord(resolver: TypeResolver, index: number): string | null {
		const { tokens } = resolver.script;
		const { value } = tokens[index];
		const reader = new ForwardReader(tokens, index + 1);
		if (tokens[index - 1]?.value !== ".") return HoverService.#ofType(LanguageVersion.typeOf(tokens[index])) ?? HoverService.#ofName(resolver, value, reader);
		const members = resolver.members(index - 2);
		return HoverService.#ofOverloads(members?.findMethods(value) ?? [], reader) ?? HoverService.#ofDeclaration(members?.findField(value) ?? null);
	}

	static #ofName({ offset, script }: TypeResolver, name: string, reader: ForwardReader): string | null {
		const { table, version } = script;
		const local = HoverService.#ofDeclaration(table.findVariable(name, offset));
		if (local !== null) return local;

		const module = version.findModule(name);
		const definition = version.findType(name);
		if (definition !== null) return HoverService.#toMarkdown(definition.format(), module !== null ? `\n_from "${module}"_` : String.empty);

		const overloads = [...version.findFunctions(name), ...table.findFunctions(name)];
		return HoverService.#ofOverloads(overloads, reader) ?? HoverService.#ofDeclaration(version.findVariable(name, offset));
	}

	static #ofDeclaration(declaration: Declaration | null): string | null {
		return Nullable.map(declaration, known => HoverService.#toMarkdown(known.format()));
	}

	static #ofOverloads(overloads: readonly FunctionDefinition[], reader: ForwardReader): string | null {
		if (overloads.length === 0) return null;
		const count = reader.countArguments();
		const overload = count !== null ? FunctionDefinition.pick(overloads, count) : overloads[0];
		const extra = overloads.length - 1;
		const note = extra > 0 ? `\n_+${extra} ${extra === 1 ? "overload" : "overloads"}_` : String.empty;
		return HoverService.#toMarkdown(overload.format(), note);
	}

	static #typeAfter(resolver: TypeResolver, index: number): GenericType | null {
		const { script } = resolver;
		const reader = new ForwardReader(script.tokens, index);
		const operator = reader.peek()?.value ?? String.empty;
		if (/^[-+!]$/.test(operator)) {
			const operand = HoverService.#typeAfter(resolver, index + 1);
			const members = Nullable.map(operand, type => script.findMembers(type));
			return Nullable.map(members, set => set.findUnary(operator)?.result ?? operand);
		}
		reader.skipOperand();
		return resolver.typeAt(reader.cursor - 1);
	}

	static #toMarkdown(code: string, note: string = String.empty): string {
		return `\`\`\`quartz\n${code}\n\`\`\`${note}`;
	}
}
//#endregion
