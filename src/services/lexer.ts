"use strict";

import "adaptive-extender/core";
import { type LanguageVersion } from "../models/language-version.js";
import { Cursor, Span } from "../models/span.js";
import { Token, TokenType } from "../models/token.js";

//#region Lexer
export class Lexer {
	static #pattern: RegExp = /\s+|\/\/[^\n\r]*|\/\*[\s\S]*?\*\/|(\d+(?:\.\d+)?)|("(?:\\.|[^"\r\n])*"?)|('(?:\\.|[^'\r\n])*'?)|([><!]=?|[=+\-*/%:?&|.])|([A-Za-z_]\w*)|([(){}[\]])|([;,])/g;
	static #types: readonly TokenType[] = [TokenType.number, TokenType.string, TokenType.character, TokenType.operator, TokenType.identifier, TokenType.bracket, TokenType.separator];

	static tokenize(code: string, version: LanguageVersion): Token[] {
		const tokens: Token[] = [];
		let line = 0;
		let origin = 0;
		for (const match of code.matchAll(Lexer.#pattern)) {
			const [value, ...groups] = match;
			const { index } = match;
			const start = new Cursor(line, index - origin);
			const newline = value.lastIndexOf("\n");
			if (newline !== -1) {
				line += value.split("\n").length - 1;
				origin = index + newline + 1;
			}
			const slot = groups.findIndex(group => group !== undefined);
			if (slot === -1) continue;
			const type = version.isKeyword(value) ? TokenType.keyword : Lexer.#types[slot];
			tokens.push(new Token(type, value, new Span(start, new Cursor(line, index + value.length - origin))));
		}
		return tokens;
	}
}
//#endregion
