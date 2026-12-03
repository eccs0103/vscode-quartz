"use strict";

import "adaptive-extender/core";
import { LanguageVersion } from "../models/language-version.js";
import { Declaration, FunctionDefinition, MemberSet, TypeDefinition } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";
import { Lexer } from "./lexer.js";
import { DeclarationReader } from "./token-reader.js";

//#region Header parser
export class HeaderParser {
	#reader: DeclarationReader;

	constructor(code: string) {
		this.#reader = new DeclarationReader(new Lexer(code).tokenize(new LanguageVersion()).filter(({ isComment }) => !isComment));
	}

	parse(): TypeDefinition[] {
		const reader = this.#reader;
		const definitions: TypeDefinition[] = [];
		while (!reader.isEnd) {
			const name = reader.takeName();
			if (name !== null) definitions.push(this.#readType(name));
			else reader.advance();
		}
		return definitions;
	}

	#readType(name: Token): TypeDefinition {
		const reader = this.#reader;
		const inner = reader.take("<") !== null ? reader.takeUntil(">") : [];
		const generics = inner.filter(({ type }) => type === TokenType.identifier).map(({ value }) => value);
		const parent = reader.take("from") !== null ? reader.readType() : null;
		reader.takeUntil("{");
		return new TypeDefinition(name.value, generics, parent, this.#readMembers());
	}

	#readMembers(): MemberSet {
		const reader = this.#reader;
		const methods: FunctionDefinition[] = [];
		const fields: Declaration[] = [];
		while (!reader.isEnd && reader.take("}") === null) {
			const name = this.#readName();
			if (name === null) reader.advance();
			else if (reader.isAt("(")) methods.push(new FunctionDefinition(name, reader.readParameters(), reader.readType(), null));
			else fields.push(new Declaration(name, reader.readType()));
		}
		return new MemberSet(methods, fields);
	}

	#readName(): string | null {
		const reader = this.#reader;
		if (reader.take("[") === null) return reader.takeName()?.value ?? null;
		return `[${reader.takeUntil("]").map(({ value }) => value).join(String.empty)}]`;
	}
}
//#endregion
