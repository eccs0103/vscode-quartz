"use strict";

import "adaptive-extender/core";
import { Span } from "./span.js";

//#region Token types
export enum TokenType {
	comment = "Comment",
	number = "Number",
	character = "Character",
	opening = "Opening",
	literal = "Literal",
	hole = "Hole",
	closing = "Closing",
	identifier = "Identifier",
	keyword = "Keyword",
	operator = "Operator",
	bracket = "Bracket",
	separator = "Separator"
}

export enum Precedence {
	disjunction,
	conjunction,
	relation,
	additive,
	multiplicative
}
//#endregion

//#region Token
export class Token extends Span {
	static #closed: RegExp = /^'(?:\\.|[^\\])*'$|^\/\*[^]*\*\/$/;
	static #capital: RegExp = /^[A-Z]/;
	static #name: RegExp = /^[A-Za-z_]/;
	static #word: RegExp = /^\w/;
	static #lead: RegExp = /^(?:return|in|else|and|or)$/;
	static #symbols: Map<string, string> = new Map([["and", "&"], ["or", "|"]]);
	static #levels: Map<string, Precedence> = new Map([
		["|", Precedence.disjunction],
		["&", Precedence.conjunction],
		["=", Precedence.relation], ["!=", Precedence.relation], ["<", Precedence.relation], ["<=", Precedence.relation], [">", Precedence.relation], [">=", Precedence.relation],
		["+", Precedence.additive], ["-", Precedence.additive],
		["*", Precedence.multiplicative], ["/", Precedence.multiplicative], ["%", Precedence.multiplicative]
	]);

	#type: TokenType;
	#value: string;

	constructor(type: TokenType, value: string, start: number) {
		super(start, start + value.length);
		this.#type = type;
		this.#value = value;
	}

	get type(): TokenType { return this.#type; }
	get value(): string { return this.#value; }

	get isType(): boolean { return !this.isText && Token.#capital.test(this.#value); }
	get isName(): boolean { return !this.isText && Token.#name.test(this.#value); }
	get isWord(): boolean { return !this.isText && Token.#word.test(this.#value); }
	get isLead(): boolean { return this.#type === TokenType.keyword && Token.#lead.test(this.#value); }
	get isComment(): boolean { return this.#type === TokenType.comment; }
	get #isClosed(): boolean { return Token.#closed.test(this.#value); }

	get isOperator(): boolean {
		const type = this.#type;
		return type === TokenType.operator || type === TokenType.keyword && Token.#symbols.has(this.#value);
	}

	get symbol(): string {
		const value = this.#value;
		if (this.#type !== TokenType.keyword) return value;
		return Token.#symbols.get(value) ?? value;
	}

	get precedence(): Precedence | null {
		return this.isOperator ? Token.#levels.get(this.symbol) ?? null : null;
	}

	get isText(): boolean {
		switch (this.#type) {
		case TokenType.character:
		case TokenType.opening:
		case TokenType.literal:
		case TokenType.hole:
		case TokenType.closing: return true;
		default: return false;
		}
	}

	get depth(): number {
		if (this.#type !== TokenType.bracket) return 0;
		switch (this.#value) {
		case "{":
		case "[": return 1;
		case "}":
		case "]": return -1;
		default: return 0;
		}
	}

	is(value: string): boolean {
		return this.#value === value && !this.isText;
	}

	isOpenAt(offset: number): boolean {
		switch (this.#type) {
		case TokenType.opening: return offset === this.end;
		case TokenType.hole: return this.#value === "}" && offset === this.end;
		case TokenType.literal: return this.start < offset && this.contains(offset);
		case TokenType.comment:
		case TokenType.character: return this.start < offset && (this.#isClosed ? this.covers(offset) : this.contains(offset));
		default: return false;
		}
	}
}
//#endregion
