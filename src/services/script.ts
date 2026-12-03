"use strict";

import "adaptive-extender/core";
import { type TextDocument } from "vscode-languageserver-textdocument";
import { type Range } from "vscode-languageserver-types";
import { type GenericType } from "../models/generic-type.js";
import { type LanguageVersion } from "../models/language-version.js";
import { type Issue, type Span } from "../models/span.js";
import { type MemberSet } from "../models/symbol-definitions.js";
import { type ScriptTable } from "../models/symbol-table.js";
import { type Token } from "../models/token.js";
import { DocumentParser } from "./document-parser.js";
import { Lexer } from "./lexer.js";

//#region Script
export class Script {
	#document: TextDocument;
	#version: LanguageVersion;
	#comments: Token[] = [];
	#tokens: Token[] = [];
	#issues: readonly Issue[];
	#table: ScriptTable;
	#members: Map<string, MemberSet | null> = new Map();

	constructor(document: TextDocument, version: LanguageVersion) {
		this.#document = document;
		this.#version = version;
		const text = document.getText();
		const comments = this.#comments;
		const tokens = this.#tokens;
		const lexer = new Lexer(text);
		for (const token of lexer.tokenize(version)) (token.isComment ? comments : tokens).push(token);
		this.#issues = lexer.issues;
		this.#table = new DocumentParser(tokens, text).parse(version);
	}

	get document(): TextDocument { return this.#document; }
	get version(): LanguageVersion { return this.#version; }
	get comments(): readonly Token[] { return this.#comments; }
	get tokens(): readonly Token[] { return this.#tokens; }
	get issues(): readonly Issue[] { return this.#issues; }
	get table(): ScriptTable { return this.#table; }
	get text(): string { return this.#document.getText(); }

	get isHeader(): boolean { return this.#document.uri.endsWith(".header.qrz"); }

	isComment(offset: number): boolean {
		return this.#comments.some(comment => comment.isOpenAt(offset));
	}

	tokensBefore(offset: number): Token[] {
		return this.#tokens.slice(0, this.#countBefore(offset));
	}

	indexAt(offset: number): number | null {
		const index = this.#countBefore(offset + 1) - 1;
		return this.#tokens[index]?.covers(offset) === true ? index : null;
	}

	#countBefore(offset: number): number {
		const tokens = this.#tokens;
		let low = 0;
		let high = tokens.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if (tokens[middle].start < offset) low = middle + 1;
			else high = middle;
		}
		return low;
	}

	findMembers(type: GenericType): MemberSet | null {
		const members = this.#members;
		const key = type.toString();
		const known = members.get(key);
		if (known !== undefined) return known;
		const found = this.#version.findMembers(type);
		members.set(key, found);
		return found;
	}

	toRange({ start, end }: Span): Range {
		const document = this.#document;
		return { start: document.positionAt(start), end: document.positionAt(end) };
	}
}
//#endregion
