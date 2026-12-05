"use strict";

import "adaptive-extender/core";
import { type FoldingRange, FoldingRangeKind } from "vscode-languageserver-types";
import { type Script } from "../services/script.js";

//#region Folding service
export class FoldingService {
	static #begin: RegExp = /^\s*\/\/\s*#region\b/;
	static #end: RegExp = /^\s*\/\/\s*#endregion\b/;
	static #newline: RegExp = /\r\n?|\n/;

	static getRanges(script: Script): FoldingRange[] {
		return [...FoldingService.#readRegions(script), ...FoldingService.#readBlocks(script)].sort((left, right) => left.startLine - right.startLine);
	}

	static #readRegions({ text }: Script): FoldingRange[] {
		const ranges: FoldingRange[] = [];
		const stack: number[] = [];
		for (const [endLine, line] of text.split(FoldingService.#newline).entries()) {
			if (FoldingService.#begin.test(line)) stack.push(endLine);
			if (!FoldingService.#end.test(line)) continue;
			const startLine = stack.pop();
			if (startLine !== undefined) ranges.push({ startLine, endLine, kind: FoldingRangeKind.Region });
		}
		return ranges;
	}

	static #readBlocks(script: Script): FoldingRange[] {
		const ranges: FoldingRange[] = [];
		const stack: number[] = [];
		for (const token of script.tokens) {
			const isOpen = token.is("{");
			if (!isOpen && !token.is("}")) continue;
			const { line } = script.document.positionAt(token.start);
			if (isOpen) {
				const previous = ranges.at(-1);
				if (previous?.endLine === line) previous.endLine--;
				stack.push(line);
				continue;
			}
			const startLine = stack.pop();
			if (startLine !== undefined) ranges.push({ startLine, endLine: line });
		}
		return ranges.filter(({ startLine, endLine }) => startLine < endLine);
	}
}
//#endregion
