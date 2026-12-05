"use strict";

import "adaptive-extender/core";
import { type Position, type SignatureHelp, type SignatureInformation } from "vscode-languageserver-types";
import { FunctionDefinition } from "../models/symbol-definitions.js";
import { type Script } from "./script.js";
import { BackwardReader, ForwardReader } from "./token-reader.js";
import { TypeResolver } from "./type-resolver.js";

//#region Signature service
export class SignatureService {
	static getSignatureHelp(script: Script, position: Position): SignatureHelp | null {
		const offset = script.document.offsetAt(position);
		if (script.isComment(offset)) return null;
		const tokens = script.tokensBefore(offset);
		const reader = new BackwardReader(tokens, tokens.length - 1);
		if (!reader.skipToCall()) return null;
		const open = reader.cursor + 1;
		const activeParameter = new ForwardReader(tokens, open + 1).countCommas();
		const resolver = new TypeResolver(script, offset);
		const overloads = SignatureService.#findOverloads(reader, resolver);
		if (overloads.length === 0) return null;
		const types = resolver.arguments(open);
		while (types.length <= activeParameter) types.push(null);
		const closest = FunctionDefinition.closest(overloads, types, script.version);
		const activeSignature = closest !== null ? overloads.indexOf(closest) : FunctionDefinition.index(overloads, activeParameter);
		return { signatures: overloads.map(overload => SignatureService.#toInformation(overload)), activeSignature, activeParameter };
	}

	static #findOverloads(reader: BackwardReader, resolver: TypeResolver): readonly FunctionDefinition[] {
		const name = reader.takeWord();
		if (name === null) return [];
		if (!reader.isAt(".")) return resolver.findFunctions(name.value);
		return resolver.members(reader.cursor - 1)?.findMethods(name.value) ?? [];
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
