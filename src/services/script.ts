"use strict";

import "adaptive-extender/core";
import { type TextDocument } from "vscode-languageserver-textdocument";
import { type LanguageVersion } from "../models/language-version.js";
import { type ScriptTable } from "../models/symbol-table.js";
import { type Token } from "../models/token.js";
import { DocumentParser } from "./document-parser.js";
import { Lexer } from "./lexer.js";
import { SourceScan } from "./source-scan.js";

//#region Script
export class Script {
	#document: TextDocument;
	#number: number;
	#version: LanguageVersion;
	#tokens: Token[];
	#table: ScriptTable;
	#skeleton: string | null = null;

	constructor(document: TextDocument, version: LanguageVersion) {
		this.#document = document;
		this.#number = document.version;
		this.#version = version;
		const tokens = Lexer.tokenize(document.getText(), version);
		this.#tokens = tokens;
		this.#table = new DocumentParser(tokens).parse();
	}

	get document(): TextDocument { return this.#document; }
	get version(): LanguageVersion { return this.#version; }
	get tokens(): readonly Token[] { return this.#tokens; }
	get table(): ScriptTable { return this.#table; }
	get text(): string { return this.#document.getText(); }

	get skeleton(): string { return this.#skeleton ??= new SourceScan(this.text).skeleton; }

	get isCurrent(): boolean { return this.#document.version === this.#number; }
}
//#endregion
