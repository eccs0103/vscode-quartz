"use strict";

import "adaptive-extender/core";
import { Span, Cursor } from "./span.js";
import { Token } from "./token.js";

//#region Import issue
export class ImportIssue {
	message: string;
	span: Span;

	constructor(message: string, span: Span) {
		this.message = message;
		this.span = span;
	}
}
//#endregion

//#region Import definition
export class ImportDefinition {
	#begin: Token;
	#source: Token | null = null;
	#members: Token[] = [];
	#end: Cursor;
	#issue: ImportIssue | null = null;

	constructor(begin: Token) {
		this.#begin = begin;
		this.#end = begin.span.end;
	}

	get source(): Token | null { return this.#source; }
	get members(): readonly Token[] { return this.#members; }
	get issue(): ImportIssue | null { return this.#issue; }
	get end(): Cursor { return this.#end; }
	get isComplete(): boolean { return this.#issue === null; }

	get module(): string | null {
		const source = this.#source;
		if (source === null) return null;
		return ImportDefinition.#unescape(source.value.slice(1, -1));
	}

	read(token: Token): void {
		this.#end = token.span.end;
	}

	readSource(token: Token): void {
		this.#source = token;
		this.read(token);
	}

	readMember(token: Token): void {
		this.#members.push(token);
		this.read(token);
	}

	expect(what: string): void {
		const end = this.#end;
		const begin = new Cursor(end.line, Math.max(0, end.column - 1));
		this.#issue ??= new ImportIssue(`Expected ${what}`, new Span(begin, end));
	}

	reject(message: string): void {
		this.#issue ??= new ImportIssue(message, this.#begin.span);
	}

	contains(cursor: Cursor): boolean {
		return new Span(this.#begin.span.begin, this.#end).contains(cursor);
	}

	imports(name: string): boolean {
		return this.#members.some(member => member.value === name);
	}

	static #unescape(text: string): string {
		return text.replace(/\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(.))/gs, (match, unicode: string | undefined, hex: string | undefined, char: string | undefined) => {
			const code = unicode ?? hex;
			if (code !== undefined) return String.fromCharCode(Number.parseInt(code, 16));
			return char ?? match;
		});
	}
}
//#endregion
