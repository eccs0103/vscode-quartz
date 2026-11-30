"use strict";

import "adaptive-extender/core";
import { type Position, type SignatureHelp, type SignatureInformation } from "vscode-languageserver-types";
import { Cursor } from "../models/span.js";
import { FunctionDefinition } from "../models/symbol-definitions.js";
import { type Script } from "./script.js";
import { SourceScan } from "./source-scan.js";
import { BackwardScanner, ForwardScanner } from "./text-scanner.js";
import { TypeResolver } from "./type-resolver.js";

//#region Signature service
export class SignatureService {
	static getSignatureHelp(script: Script, position: Position): SignatureHelp | null {
		const { text, skeleton, document } = script;
		const offset = document.offsetAt(position);
		if (new SourceScan(text.slice(0, offset)).isComment) return null;
		const scanner = new BackwardScanner(skeleton, offset - 1);
		if (!scanner.skipToCall()) return null;
		const activeParameter = new ForwardScanner(skeleton, scanner.cursor + 1).countCommas(offset, -Infinity);
		scanner.advance();
		const overloads = SignatureService.#findOverloads(scanner, new TypeResolver(script, new Cursor(position.line, position.character)));
		if (overloads.length === 0) return null;
		const activeSignature = FunctionDefinition.indexFor(overloads, activeParameter);
		return { signatures: overloads.map(overload => SignatureService.#toInformation(overload)), activeSignature, activeParameter };
	}

	static #findOverloads(scanner: BackwardScanner, resolver: TypeResolver): FunctionDefinition[] {
		scanner.skipSpace();
		const name = scanner.readName();
		if (!/^[A-Za-z_]/.test(name)) return [];
		scanner.skipSpace();
		if (!scanner.isAt(".")) return resolver.findFunctions(name);
		return resolver.membersAt(scanner.cursor)?.findMethods(name) ?? [];
	}

	static #toInformation(definition: FunctionDefinition): SignatureInformation {
		const label = definition.format();
		let start = label.indexOf("(") + 1;
		const parameters = definition.parameters.map((parameter) => {
			const end = start + parameter.format().length;
			const range: [number, number] = [start, end];
			start = end + 2;
			return { label: range };
		});
		return { label, parameters };
	}
}
//#endregion
