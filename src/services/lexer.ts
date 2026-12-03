"use strict";

import "adaptive-extender/core";
import { type LanguageVersion } from "../models/language-version.js";
import { Issue, Span } from "../models/span.js";
import { Token, TokenType } from "../models/token.js";

//#region Nesting
class Nesting {
	#openers: Token[] = [];

	get isOpen(): boolean { return this.#openers.length > 0; }
	get inText(): boolean { return this.#openers.at(-1)?.type === TokenType.opening; }
	get inHole(): boolean { return this.#openers.at(-1)?.type === TokenType.hole; }

	track(token: Token): void {
		const openers = this.#openers;
		if (openers.length === 0 && token.type !== TokenType.opening) return;
		if (this.#opens(token)) openers.push(token);
		else if (this.#closes(token)) openers.pop();
	}

	#opens({ type, value }: Token): boolean {
		if (type === TokenType.opening) return true;
		return (type === TokenType.hole || type === TokenType.bracket) && value === "{";
	}

	#closes({ type, value }: Token): boolean {
		if (type === TokenType.closing) return true;
		return (type === TokenType.hole || type === TokenType.bracket) && value === "}";
	}

	close(): Token | null {
		const openers = this.#openers;
		const [quote, hole] = openers;
		openers.length = 0;
		return hole ?? quote ?? null;
	}
}
//#endregion

//#region Lexer
export class Lexer {
	static #pattern: RegExp = /(\/\/[^\n\r]*|\/\*[^]*?(?:\*\/|$))|(\p{Nd}+(?:\.\p{Nd}+)?)|(")|('(?:\\.|[^'\r\n])*'?)|([><!]=?|[=+\-*/%:?&|.])|([A-Za-z_][\p{L}\p{Mn}\p{Nd}\p{Pc}]*)|([(){}[\]])|([;,])|(\S)/gu;
	static #pattern2: RegExp = /(\/\/[^\n\r]*|\/\*[^]*?(?:\*\/|$))|([0-9]+(?:\.[0-9]+)?)|(")|('(?:\\.|[^'\r\n])*'?)|([><!]=?|[=+\-*/%:?&|.])|([A-Za-z_][A-Za-z0-9_]*)|([(){}[\]])|([;,])|([^ \t\r\n])/gu;
	static #types: readonly (TokenType | null)[] = [TokenType.comment, TokenType.number, TokenType.opening, TokenType.character, TokenType.operator, TokenType.identifier, TokenType.bracket, TokenType.separator, null];
	static #textPattern: RegExp = /((?:[^"\\\r\n]|\\.?)+)|(")/y;
	static #textPattern2: RegExp = /((?:[^"\\{\r\n]|\\.?)+)|(")|(\{)/y;
	static #textTypes: readonly TokenType[] = [TokenType.literal, TokenType.closing, TokenType.hole];
	static #character: RegExp = /^'(?:[^'\\\r\n]|\\.)'$/;
	static #character2: RegExp = /^'(?:[^'\\\r\n]|\\[ntr0\\"'{}])'$/;
	static #escapes: RegExp = /\\[ntr0\\"'{}]|(\\)/g;
	static #breaks: RegExp = /[\r\n]/;
	static #removed: RegExp = /^[&|]$/;

	#code: string;
	#offset: number = 0;
	#tokens: Token[] = [];
	#issues: Issue[] = [];
	#nesting: Nesting = new Nesting();

	constructor(code: string) {
		this.#code = code;
	}

	get issues(): readonly Issue[] { return this.#issues; }

	tokenize(version: LanguageVersion): Token[] {
		const { length } = this.#code;
		const nesting = this.#nesting;
		while (this.#offset < length) {
			if (nesting.inText) this.#readText(version);
			else this.#readCode(version);
		}
		this.#close();
		return this.#tokens;
	}

	#readCode(version: LanguageVersion): void {
		const { hasHoles } = version;
		const start = this.#offset;
		const pattern = hasHoles ? Lexer.#pattern2 : Lexer.#pattern;
		const match = this.#match(pattern);
		const end = match?.index ?? this.#code.length;
		if (end > start) this.#readSpace(start, end);
		if (match === null) {
			this.#offset = end;
			return;
		}
		this.#offset = pattern.lastIndex;
		const [value] = match;
		const type = Lexer.#types[match.indexOf(value, 1) - 1];
		if (type === null) return this.#refuse(end, value);
		const token = this.#push(this.#classify(type, value, version), value, match.index);
		if (hasHoles && type === TokenType.operator && Lexer.#removed.test(value)) this.#issues.push(new Issue(`Unexpected ${value}`, token));
		if (type !== TokenType.character) return;
		const character = hasHoles ? Lexer.#character2 : Lexer.#character;
		if (!character.test(value)) this.#refuse(token.start, "'");
	}

	#readText(version: LanguageVersion): void {
		const { hasHoles } = version;
		const pattern = hasHoles ? Lexer.#textPattern2 : Lexer.#textPattern;
		const match = this.#match(pattern);
		if (match === null) return this.#close();
		this.#offset = pattern.lastIndex;
		const [value] = match;
		const type = Lexer.#textTypes[match.indexOf(value, 1) - 1];
		const token = this.#push(type, value, match.index);
		if (hasHoles && type === TokenType.literal) this.#checkEscapes(token);
	}

	#readSpace(start: number, end: number): void {
		if (!this.#nesting.isOpen) return;
		if (Lexer.#breaks.test(this.#code.slice(start, end))) this.#close();
	}

	#classify(type: TokenType, value: string, version: LanguageVersion): TokenType {
		if (type === TokenType.identifier && version.isKeyword(value)) return TokenType.keyword;
		if (type === TokenType.bracket && value === "}" && this.#nesting.inHole) return TokenType.hole;
		return type;
	}

	#match(pattern: RegExp): RegExpExecArray | null {
		pattern.lastIndex = this.#offset;
		return pattern.exec(this.#code);
	}

	#push(type: TokenType, value: string, start: number): Token {
		const token = new Token(type, value, start);
		this.#tokens.push(token);
		this.#nesting.track(token);
		return token;
	}

	#checkEscapes({ start, value }: Token): void {
		if (!value.includes("\\")) return;
		for (const match of value.matchAll(Lexer.#escapes)) {
			if (match[1] !== undefined) this.#refuse(start + match.index, "\\");
		}
	}

	#close(): void {
		const opener = this.#nesting.close();
		if (opener === null) return;
		if (opener.type === TokenType.hole) this.#issues.push(new Issue("Unmatched bracket '{'", opener));
		else this.#refuse(opener.start, opener.value);
	}

	#refuse(start: number, character: string): void {
		this.#issues.push(new Issue(`Unexpected character '${character}'`, new Span(start, start + character.length)));
	}
}
//#endregion
