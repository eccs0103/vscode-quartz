"use strict";

import "adaptive-extender/core";
import { TextDocument } from "vscode-languageserver-textdocument";
import { TextEdit, Range, Position } from "vscode-languageserver-types";
import { Token, TokenType } from "../models/token.js";
import { Lexer } from "../services/lexer.js";
import { SourceScan } from "../services/source-scan.js";
import { LineFormatter } from "./line-formatter.js";

//#region Bracket count
class BracketCount {
	#opens: number;
	#closes: number;
	#leading: number;

	constructor(opens: number, closes: number, leading: number) {
		this.#opens = opens;
		this.#closes = closes;
		this.#leading = leading;
	}

	levelBefore(current: number): number {
		return Math.max(0, current - this.#leading);
	}

	levelAfter(current: number): number {
		return Math.max(0, current + this.#opens - (this.#closes - this.#leading));
	}

	static fromTokens(tokens: readonly Token[]): BracketCount {
		let opens = 0;
		let closes = 0;
		let leading = 0;
		for (let index = 0; index < tokens.length; index++) {
			const { type, value } = tokens[index];
			if (type !== TokenType.bracket) continue;
			if (value === "{" || value === "[") opens++;
			if (value !== "}" && value !== "]") continue;
			closes++;
			if (closes === index + 1) leading++;
		}
		return new BracketCount(opens, closes, leading);
	}
}
//#endregion

//#region Formatting service
export class FormattingService {
	static #newline: RegExp = /\r?\n/;

	getEdits(document: TextDocument): TextEdit[] {
		const text = document.getText();
		const formatted = this.#format(text);
		if (formatted === text) return [];
		const lastLine = document.lineCount - 1;
		const lastChar = document.getText({ start: { line: lastLine, character: 0 }, end: { line: lastLine, character: Number.MAX_VALUE } }).length;
		return [TextEdit.replace(Range.create(Position.create(0, 0), Position.create(lastLine, lastChar)), formatted)];
	}

	#format(code: string): string {
		const ending = code.includes("\r\n") ? "\r\n" : "\n";
		const lines = code.split(FormattingService.#newline);
		const scan = new SourceScan(code);
		const tokens = new Lexer().tokenize(code);
		const groups = Map.groupBy(tokens, token => token.span.begin.line);
		const texts = this.#findTexts(tokens);
		let level = 0;
		return lines.map((raw, index) => {
			const brackets = BracketCount.fromTokens(groups.get(index) ?? []);
			const before = brackets.levelBefore(level);
			level = brackets.levelAfter(before);
			if (scan.isFrozen(index) || texts.has(index)) return raw;
			return this.#formatLine(raw.trim(), before);
		}).join(ending);
	}

	#formatLine(line: string, level: number): string {
		if (String.isEmpty(line)) return line;
		const indent = "\t".repeat(level);
		if (line.startsWith("//") || line.startsWith("/*")) return indent + line;
		return LineFormatter.format(indent + line);
	}

	#findTexts(tokens: readonly Token[]): Set<number> {
		const lines = new Set<number>();
		for (const { span } of tokens) {
			const { begin, end } = span;
			if (begin.line === end.line) continue;
			for (let line = begin.line; line <= end.line; line++) lines.add(line);
		}
		return lines;
	}
}
//#endregion
