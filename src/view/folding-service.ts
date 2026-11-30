"use strict";

import "adaptive-extender/core";
import { TextDocument } from "vscode-languageserver-textdocument";
import { FoldingRange, FoldingRangeKind } from "vscode-languageserver-types";
import { TokenType } from "../models/token.js";
import { Lexer } from "../services/lexer.js";

//#region Folding service
export class FoldingService {
	static #newline: RegExp = /\r?\n/;
	static #begin: RegExp = /^\s*\/\/\s*#region\b/;
	static #end: RegExp = /^\s*\/\/\s*#endregion\b/;

	getRanges(document: TextDocument): FoldingRange[] {
		const text = document.getText();
		return [...this.#readRegions(text), ...this.#readBlocks(text)].sort((left, right) => left.startLine - right.startLine);
	}

	#readRegions(text: string): FoldingRange[] {
		const ranges: FoldingRange[] = [];
		const stack: number[] = [];
		const lines = text.split(FoldingService.#newline);
		for (let index = 0; index < lines.length; index++) {
			if (FoldingService.#begin.test(lines[index])) {
				stack.push(index);
				continue;
			}
			if (!FoldingService.#end.test(lines[index])) continue;
			const startLine = stack.pop();
			if (startLine !== undefined) ranges.push({ startLine, endLine: index, kind: FoldingRangeKind.Region });
		}
		return ranges;
	}

	#readBlocks(text: string): FoldingRange[] {
		const ranges: FoldingRange[] = [];
		const stack: number[] = [];
		for (const { type, value, span } of new Lexer().tokenize(text)) {
			if (type !== TokenType.bracket) continue;
			const { line } = span.begin;
			if (value === "{") {
				const previous = ranges.at(-1);
				if (previous !== undefined && previous.endLine === line) previous.endLine--;
				stack.push(line);
				continue;
			}
			if (value !== "}") continue;
			const startLine = stack.pop();
			if (startLine !== undefined && startLine < line) ranges.push({ startLine, endLine: line });
		}
		return ranges.filter(({ startLine, endLine }) => startLine < endLine);
	}
}
//#endregion
