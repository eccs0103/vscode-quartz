"use strict";

import "adaptive-extender/core";
import { Span } from "./span.js";

//#region Token types
export enum TokenType {
	comment = "Comment",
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
export class Token extends Span {
	static #closed: RegExp = /^(["'])(?:\\.|[^\\])*\1$|^\/\*[^]*\*\/$/;
	static #capital: RegExp = /^[A-Z]/;
	static #name: RegExp = /^[A-Za-z_]/;
	static #word: RegExp = /^\w/;
	static #lead: RegExp = /^(?:return|in|else)$/;
	static #text: RegExp = /^["']/;

	#type: TokenType;
	#value: string;

	constructor(type: TokenType, value: string, start: number) {
		super(start, start + value.length);
		this.#type = type;
		this.#value = value;
	}

	get type(): TokenType { return this.#type; }
	get value(): string { return this.#value; }

	get isType(): boolean { return Token.#capital.test(this.#value); }
	get isName(): boolean { return Token.#name.test(this.#value); }
	get isWord(): boolean { return Token.#word.test(this.#value); }
	get isLead(): boolean { return Token.#lead.test(this.#value); }
	get isText(): boolean { return Token.#text.test(this.#value); }
	get isComment(): boolean { return this.#type === TokenType.comment; }
	get isClosed(): boolean { return Token.#closed.test(this.#value); }

	get depth(): number {
		switch (this.#value) {
		case "{":
		case "[": return 1;
		case "}":
		case "]": return -1;
		default: return 0;
		}
	}

	isOpenAt(offset: number): boolean {
		if (!this.isComment && !this.isText) return false;
		return this.start < offset && (this.isClosed ? this.covers(offset) : this.contains(offset));
	}
}
//#endregion
