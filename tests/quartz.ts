"use strict";

import "adaptive-extender/node";
import { URI } from "adaptive-extender/node";
import FileSystem from "node:fs";
import { TextDocument } from "vscode-languageserver-textdocument";
import { type Position } from "vscode-languageserver-types";
import { type LanguageVersion } from "../src/models/language-version.js";
import { type Token, TokenType } from "../src/models/token.js";
import { Lexer } from "../src/services/lexer.js";
import { type Script } from "../src/services/script.js";
import { SymbolService } from "../src/services/symbol-service.js";

//#region Quartz
export class Quartz {
	static #headers: URI = new URI("../resources/headers/", import.meta.url);
	static #marker: string = "‸";

	#script: Script;
	#position: Position;

	constructor(script: Script, position: Position) {
		this.#script = script;
		this.#position = position;
	}

	static get headers(): URI { return Quartz.#headers; }
	static get versions(): string[] { return FileSystem.readdirSync(Quartz.#headers.toPath()); }

	get script(): Script { return this.#script; }
	get position(): Position { return this.#position; }

	static service(number: string = "latest"): SymbolService {
		const service = new SymbolService();
		service.load(Quartz.#headers, number);
		return service;
	}

	static document(text: string, uri: string = "file:///test.qrz"): TextDocument {
		return TextDocument.create(uri, "qrz", 1, text);
	}

	static open(text: string, number: string = "latest", uri: string = "file:///test.qrz"): Script {
		return Quartz.service(number).open(Quartz.document(text, uri));
	}

	static version(number: string = "latest"): LanguageVersion {
		return Quartz.open(String.empty, number).version;
	}

	static get separators(): string[] { return [String.empty, " ", "\t", "\n", "\r\n", "/* c */", " "]; }

	static respace(text: string, separator: string, number: string = "latest"): [string, number[]] {
		const version = Quartz.version(number);
		const tokens = new Lexer(text).tokenize(version);
		const starts: number[] = [];
		let result = String.empty;
		for (const [index, token] of tokens.entries()) {
			const previous = tokens.at(index - 1);
			if (index > 0 && previous !== undefined) result += Quartz.#gap(previous, token, separator, version);
			starts.push(result.length);
			result += token.value;
		}
		return [result, starts];
	}

	static #gap(previous: Token, token: Token, separator: string, version: LanguageVersion): string {
		if (previous.type === TokenType.opening || previous.type === TokenType.literal) return String.empty;
		if (!String.isEmpty(separator)) return separator;
		const joined = new Lexer(previous.value + token.value).tokenize(version).map(({ value }) => value);
		return joined.length === 2 && joined[0] === previous.value ? separator : " ";
	}

	static at(text: string, number: string = "latest"): Quartz {
		const marker = Quartz.#marker;
		const offset = text.indexOf(marker);
		if (offset === -1) throw new TypeError(`Cursor marker '${marker}' is missing`);
		const script = Quartz.open(text.slice(0, offset) + text.slice(offset + marker.length), number);
		return new Quartz(script, script.document.positionAt(offset));
	}
}
//#endregion
