"use strict";

import "adaptive-extender/node";
import { type URI, Version } from "adaptive-extender/node";
import FileSystem from "node:fs";
import Path from "node:path";
import { type TextDocument } from "vscode-languageserver-textdocument";
import { LanguageVersion } from "../models/language-version.js";
import { type TypeDefinition } from "../models/symbol-definitions.js";
import { HeaderParser } from "./header-parser.js";
import { Script } from "./script.js";

//#region Symbol service
export class SymbolService {
	static #extension: string = ".header.qrz";

	#version: LanguageVersion = new LanguageVersion();
	#scripts: WeakMap<TextDocument, Script> = new WeakMap();

	load(directory: Readonly<URI>, number: string): boolean {
		const root = directory.toPath();
		const numbers = FileSystem.readdirSync(root).sort((left, right) => Version.compare(Version.parse(right), Version.parse(left)));
		const isKnown = numbers.includes(number);
		const folder = Path.join(root, isKnown ? number : numbers[0]);
		this.#version = new LanguageVersion(FileSystem.readdirSync(folder).map(file => this.#readHeader(folder, file)));
		this.#scripts = new WeakMap();
		return isKnown || number === "latest";
	}

	#readHeader(folder: string, file: string): readonly [string, TypeDefinition[]] {
		const module = Path.basename(file, SymbolService.#extension);
		return [module, new HeaderParser(FileSystem.readFileSync(Path.join(folder, file), "utf8")).parse()];
	}

	open(document: TextDocument): Script {
		const scripts = this.#scripts;
		const known = scripts.get(document);
		if (known !== undefined && known.isCurrent) return known;
		const script = new Script(document, this.#version);
		scripts.set(document, script);
		return script;
	}
}
//#endregion
