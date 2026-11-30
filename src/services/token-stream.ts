"use strict";

import "adaptive-extender/core";
import { LanguageVersion } from "../models/language-version.js";
import { Lexer } from "./lexer.js";
import { Token, TokenType } from "../models/token.js";

//#region Token stream
export class TokenStream {
	#tokens: Token[];
	#cursor: number = 0;

	constructor(code: string, version: LanguageVersion = new LanguageVersion()) {
		this.#tokens = new Lexer(version).tokenize(code);
	}

	current(): Token | null {
		const tokens = this.#tokens;
		const cursor = this.#cursor;
		return cursor < tokens.length ? tokens[cursor] : null;
	}

	peek(offset: number): Token | null {
		const tokens = this.#tokens;
		const index = this.#cursor + offset;
		return index >= 0 && index < tokens.length ? tokens[index] : null;
	}

	advance(): Token | null {
		const token = this.current();
		if (this.#cursor < this.#tokens.length) this.#cursor++;
		return token;
	}

	skipSemicolon(): void {
		const token = this.current();
		if (token !== null && token.type === TokenType.separator && token.value === ";") this.advance();
	}

	findMatchingBrace(): number {
		const tokens = this.#tokens;
		let depth = 0;
		for (let index = this.#cursor; index < tokens.length; index++) {
			const token = tokens[index];
			if (token.type === TokenType.bracket && token.value === "{") depth++;
			else if (token.type === TokenType.bracket && token.value === "}") {
				depth--;
				if (depth === 0) return token.span.end.line;
			}
		}
		return Number.MAX_SAFE_INTEGER;
	}
}
//#endregion
