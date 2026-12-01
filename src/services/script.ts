"use strict";

import "adaptive-extender/core";
import { type TextDocument } from "vscode-languageserver-textdocument";
import { type Range } from "vscode-languageserver-types";
import { type LanguageVersion } from "../models/language-version.js";
import { type Span } from "../models/span.js";
import { type ScriptTable } from "../models/symbol-table.js";
import { type Token } from "../models/token.js";
import { DocumentParser } from "./document-parser.js";
import { Lexer } from "./lexer.js";

//#region Script
export class Script {
	#document: TextDocument;
	#version: LanguageVersion;
	#comments: Token[];
	#tokens: Token[];
	#table: ScriptTable;

	constructor(document: TextDocument, version: LanguageVersion) {
		this.#document = document;
		this.#version = version;
		const text = document.getText();
		const all = Lexer.tokenize(text, version);
		const tokens = all.filter(({ isComment }) => !isComment);
		this.#comments = all.filter(({ isComment }) => isComment);
		this.#tokens = tokens;
		this.#table = new DocumentParser(tokens, text).parse(version);
	}

	get document(): TextDocument { return this.#document; }
	get version(): LanguageVersion { return this.#version; }
	get comments(): readonly Token[] { return this.#comments; }
	get tokens(): readonly Token[] { return this.#tokens; }
	get table(): ScriptTable { return this.#table; }
	get text(): string { return this.#document.getText(); }

	get isHeader(): boolean { return this.#document.uri.endsWith(".header.qrz"); }

	isComment(offset: number): boolean {
		return this.#comments.some(comment => comment.isOpenAt(offset));
	}

	tokensBefore(offset: number): Token[] {
		return this.#tokens.filter(({ start }) => start < offset);
	}

	toRange({ start, end }: Span): Range {
		const document = this.#document;
		return { start: document.positionAt(start), end: document.positionAt(end) };
	}
}
//#endregion
