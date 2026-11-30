"use strict";

import "adaptive-extender/core";
import { Span } from "./span.js";

//#region Token types
export enum TokenType {
	number = "Number",
	character = "Character",
	string = "String",
	identifier = "Identifier",
	keyword = "Keyword",
	operator = "Operator",
	bracket = "Bracket",
	separator = "Separator"
}
//#endregion

//#region Token
export class Token {
	static #closed: RegExp = /^(["'])(?:\\.|(?!\1)[^\\])*\1$/;

	type: TokenType;
	value: string;
	span: Span;

	constructor(type: TokenType, value: string, span: Span) {
		this.type = type;
		this.value = value;
		this.span = span;
	}

	get isClosed(): boolean { return Token.#closed.test(this.value); }

	get depth(): number {
		switch (this.value) {
		case "{":
		case "[": return 1;
		case "}":
		case "]": return -1;
		default: return 0;
		}
	}
}
//#endregion
