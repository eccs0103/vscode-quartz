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
	static #types: readonly SemanticTokenTypes[] = [SemanticTokenTypes.function, SemanticTokenTypes.method];

	static get types(): readonly SemanticTokenTypes[] { return HighlightService.#types; }

	static paint(script: Script, { start, end }: Range, painter: Painter): void {
		const { document, isHeader, tokens } = script;
		if (isHeader) return;
		const visible = new Span(document.offsetAt(start), document.offsetAt(end));
		for (const [index, token] of tokens.entries()) {
			if (token.start > visible.end) break;
			if (!visible.contains(token.start) || token.type !== TokenType.identifier) continue;
			const resolver = new TypeResolver(script, token.end);
			if (!resolver.isOperation(index)) continue;
			const { line, character } = document.positionAt(token.start);
			const type = tokens[index - 1]?.value === "." ? SemanticTokenTypes.method : SemanticTokenTypes.function;
			painter.push(line, character, token.value.length, HighlightService.#types.indexOf(type), 0);
		}
	}
}
//#endregion
