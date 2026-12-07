"use strict";

import "adaptive-extender/core";
import { type Range, SemanticTokenTypes } from "vscode-languageserver-types";
import { Span } from "../models/span.js";
import { TokenType } from "../models/token.js";
import { type Script } from "../services/script.js";
import { TypeResolver } from "../services/type-resolver.js";

//#region Highlight service
export interface Painter {
	push(line: number, character: number, length: number, type: number, modifiers: number): void;
}

export class HighlightService {
	static #types: readonly SemanticTokenTypes[] = [SemanticTokenTypes.function, SemanticTokenTypes.method, SemanticTokenTypes.variable, SemanticTokenTypes.property];

	static get types(): readonly SemanticTokenTypes[] { return HighlightService.#types; }

	static paint(script: Script, { start, end }: Range, painter: Painter): void {
		const { document, isHeader, tokens } = script;
		if (isHeader) return;
		const visible = new Span(document.offsetAt(start), document.offsetAt(end));
		for (const [index, token] of tokens.entries()) {
			if (token.start > visible.end) break;
			if (!visible.contains(token.start) || token.type !== TokenType.identifier) continue;
			const type = new TypeResolver(script, token.end).typeAt(index);
			if (type === null || type.base === token.value) continue;
			const { line, character } = document.positionAt(token.start);
			const kind = HighlightService.#kind(type.isOperation, tokens[index - 1]?.value === ".");
			painter.push(line, character, token.value.length, HighlightService.#types.indexOf(kind), 0);
		}
	}

	static #kind(isOperation: boolean, isMember: boolean): SemanticTokenTypes {
		if (isOperation) return isMember ? SemanticTokenTypes.method : SemanticTokenTypes.function;
		return isMember ? SemanticTokenTypes.property : SemanticTokenTypes.variable;
	}
}
//#endregion
