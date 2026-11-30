"use strict";

import "adaptive-extender/core";
import { Nullable } from "adaptive-extender/core";
import { type Hover, MarkupKind, type Position } from "vscode-languageserver-types";
import { LanguageVersion } from "../models/language-version.js";
import { Cursor, type Span } from "../models/span.js";
import { type Declaration, FunctionDefinition } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "./script.js";
import { BackwardScanner, ForwardScanner } from "./text-scanner.js";
import { TypeResolver } from "./type-resolver.js";

//#region Hover service
export class HoverService {
	static getHover(script: Script, { line, character }: Position): Hover | null {
		const cursor = new Cursor(line, character);
		const token = script.tokens.find(({ span }) => span.covers(cursor));
		if (token === undefined) return null;
		const { type, value, span } = token;
		const resolver = new TypeResolver(script, span.end);
		switch (type) {
		case TokenType.string: return HoverService.#hoverString(script, token);
		case TokenType.character:
		case TokenType.number: return HoverService.#hoverLiteral(value, span);
		case TokenType.operator: return value === "." ? null : HoverService.#hoverOperator(resolver, token);
		case TokenType.identifier:
		case TokenType.keyword: return HoverService.#hoverWord(resolver, token);
		default: return null;
		}
	}

	static #hoverString({ table, version }: Script, token: Token): Hover | null {
		const { value, span } = token;
		const definition = table.imports.find(({ source }) => source === token);
		if (definition === undefined) return HoverService.#hoverLiteral(value, span);
		const { module } = definition;
		const types = Nullable.map(module, name => version.findTypes(name));
		if (types === null) return null;
		return HoverService.#toHover(`"${module}" {\n${types.map(type => `  ${type}`).join("\n")}\n}`, String.empty, span);
	}

	static #hoverLiteral(value: string, span: Span | null = null): Hover | null {
		const type = LanguageVersion.typeOf(value);
		return Nullable.map(type, name => HoverService.#toHover(name, String.empty, span));
	}

	static #hoverOperator(resolver: TypeResolver, { value, span }: Token): Hover | null {
		const { document, version } = resolver.script;
		const owner = resolver.typeAt(document.offsetAt(span.start));
		const operand = HoverService.#typeAfter(resolver, document.offsetAt(span.end));
		if (operand === null) return null;
		const members = version.findMembers(owner ?? operand);
		const method = owner !== null ? members?.findBinary(value, operand) : members?.findUnary(value);
		return Nullable.map(method ?? null, definition => HoverService.#toHover(definition.format(owner ?? operand)));
	}

	static #hoverWord(resolver: TypeResolver, { value, span }: Token): Hover | null {
		const { document, skeleton } = resolver.script;
		const scanner = new BackwardScanner(skeleton, document.offsetAt(span.start) - 1);
		scanner.skipSpace();
		const end = document.offsetAt(span.end);
		if (!scanner.isAt(".")) return HoverService.#hoverLiteral(value) ?? HoverService.#hoverName(resolver, value, end);
		const members = resolver.membersAt(scanner.cursor);
		const method = HoverService.#hoverOverloads(skeleton, members?.findMethods(value) ?? [], end);
		const field = members?.findField(value) ?? null;
		return method ?? HoverService.#hoverDeclaration(field);
	}

	static #hoverName({ cursor, script }: TypeResolver, name: string, end: number): Hover | null {
		const { skeleton, table, version } = script;
		const local = HoverService.#hoverDeclaration(table.findVariable(name, cursor));
		if (local !== null) return local;

		const module = version.findModule(name);
		const definition = version.findType(name);
		if (definition !== null) return HoverService.#toHover(definition.format(), module !== null ? `\n_from "${module}"_` : String.empty);

		const overloads = [...version.findFunctions(name), ...table.findFunctions(name)];
		return HoverService.#hoverOverloads(skeleton, overloads, end) ?? HoverService.#hoverDeclaration(version.findVariable(name, cursor));
	}

	static #hoverDeclaration(declaration: Declaration | null): Hover | null {
		return Nullable.map(declaration, known => HoverService.#toHover(known.format()));
	}

	static #hoverOverloads(text: string, overloads: readonly FunctionDefinition[], end: number): Hover | null {
		if (overloads.length === 0) return null;
		const count = new ForwardScanner(text, end).countArguments();
		const overload = count !== null ? FunctionDefinition.pickFor(overloads, count) : overloads[0];
		const extra = overloads.length - 1;
		const note = extra > 0 ? `\n_+${extra} ${extra === 1 ? "overload" : "overloads"}_` : String.empty;
		return HoverService.#toHover(overload.format(), note);
	}

	static #typeAfter(resolver: TypeResolver, start: number): string | null {
		const { skeleton, version } = resolver.script;
		const scanner = new ForwardScanner(skeleton, start);
		scanner.skipSpace();
		const { cursor, char } = scanner;
		if (/[-+!]/.test(char)) {
			const operand = HoverService.#typeAfter(resolver, cursor + 1);
			const members = Nullable.map(operand, type => version.findMembers(type));
			return Nullable.map(members, set => set.findUnary(char)?.result ?? operand);
		}
		scanner.skipAtom();
		const { cursor: end } = scanner;
		scanner.skipAccess();
		const literal = scanner.cursor === end ? LanguageVersion.typeOf(skeleton.slice(cursor, end)) : null;
		return literal ?? resolver.typeAt(scanner.cursor);
	}

	static #toHover(code: string, note: string = String.empty, range: Span | null = null): Hover {
		const value = `\`\`\`quartz\n${code}\n\`\`\`${note}`;
		return { contents: { kind: MarkupKind.Markdown, value }, range: range ?? undefined };
	}
}
//#endregion
