"use strict";

import "adaptive-extender/core";
import { type LanguageVersion } from "./language-version.js";
import { Issue, Span } from "./span.js";
import { type Token } from "./token.js";

//#region Import definition
export class ImportDefinition extends Span {
	static #escape: RegExp = /\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/gs;
	static #controls: Map<string, string> = new Map([["n", "\n"], ["t", "\t"], ["r", "\r"], ["0", "\0"]]);

	#begin: Token;
	#source: Token | null = null;
	#members: Token[] = [];
	#issue: Issue | null = null;

	constructor(begin: Token) {
		super(begin.start, begin.end);
		this.#begin = begin;
	}

	get source(): Token | null { return this.#source; }
	get members(): readonly Token[] { return this.#members; }
	get isComplete(): boolean { return this.#issue === null; }

	get module(): string | null {
		const source = this.#source;
		if (source === null) return null;
		return source.value.replace(ImportDefinition.#escape, ImportDefinition.#decode);
	}

	static #decode(part: string, code: string): string {
		void part;
		if (code.length === 1) return ImportDefinition.#controls.get(code) ?? code;
		return String.fromCharCode(Number.parseInt(code.slice(1), 16));
	}

	read(token: Token): void {
		this.stretch(token.end);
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
		const { end } = this;
		this.#issue ??= new Issue(`Expected ${what}`, new Span(end - 1, end));
	}

	reject(message: string): void {
		this.#issue ??= new Issue(message, this.#begin);
	}

	imports(name: string): boolean {
		return this.#members.some(({ value }) => value === name);
	}

	check(version: LanguageVersion): Issue[] {
		const { module } = this;
		const source = this.#source;
		const issue = this.#issue;
		const issues = issue !== null ? [issue] : [];
		if (source === null || module === null) return issues;
		const types = version.findTypes(module);
		if (types === null) return [...issues, new Issue(`Module "${module}" not found`, source)];
		const unknown = this.#members.filter(({ value }) => !types.includes(value));
		return [...issues, ...unknown.map(member => new Issue(`Type "${member.value}" not found in module "${module}"`, member))];
	}
}
//#endregion
