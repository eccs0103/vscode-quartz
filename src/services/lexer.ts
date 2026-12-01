"use strict";

import "adaptive-extender/core";
import { type LanguageVersion } from "../models/language-version.js";
import { Token, TokenType } from "../models/token.js";

//#region Lexer
export class Lexer {
	static #pattern: RegExp = /(\/\/[^\n\r]*|\/\*[^]*?(?:\*\/|$))|(\d+(?:\.\d+)?)|("(?:\\.|[^"\r\n])*"?)|('(?:\\.|[^'\r\n])*'?)|([><!]=?|[=+\-*/%:?&|.])|([A-Za-z_]\w*)|([(){}[\]])|([;,])/g;
	static #types: readonly TokenType[] = [TokenType.comment, TokenType.number, TokenType.string, TokenType.character, TokenType.operator, TokenType.identifier, TokenType.bracket, TokenType.separator];

	static tokenize(code: string, version: LanguageVersion): Token[] {
		return Array.from(code.matchAll(Lexer.#pattern), (match) => {
			const [value, ...groups] = match;
			const type = Lexer.#types[groups.findIndex(group => group !== undefined)];
			return new Token(version.isKeyword(value) ? TokenType.keyword : type, value, match.index);
		});
	}
}
//#endregion
