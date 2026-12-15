"use strict";

import "adaptive-extender/core";
import { Position, TextEdit } from "vscode-languageserver-types";
import { Span } from "../models/span.js";
import { type Token } from "../models/token.js";
import { type Script } from "../services/script.js";
import { ForwardReader } from "../services/token-reader.js";

//#region Line formatter
class LineFormatter {
	static #keyword: RegExp = /\b(if|else|while|for|in)$/;
	static #operator: RegExp = /[:=!&|<>+\-*/%]/;
	static #operand: RegExp = /[\p{L}\p{Mn}\p{Nd}\p{Pc})\]"'>?]$/u;
	static #statement: RegExp = /\b(return|in|else)$/;
	static #pascal: RegExp = /[A-Z][\p{L}\p{Mn}\p{Nd}\p{Pc}]*$/u;
	static #capital: RegExp = /^[A-Z]/;
	static #word: RegExp = /[\p{L}\p{Pc}]/u;
	static #before: RegExp = /[\p{L}\p{Mn}\p{Nd}\p{Pc})\]"'>?/]$/u;
	static #after: RegExp = /[\p{L}\p{Mn}\p{Nd}\p{Pc}"'(<[+\-!]/u;
	static #verbatim: RegExp = /\/\*.*?\*\/|\[(?:\.\.\.|[<>!=]=?|[-+*/%&|])?\]/y;
	static #rest: RegExp = /\/[/*]/y;
	static #special: RegExp = /["'/[]/;
	static #spaces: RegExp = /(\/\*.*?\*\/)|\s+(?=[;,)\]?])|(?<=[([])\s+|(\s+)/g;

	#content: string;
	#offset: number = 0;
	#result: string = String.empty;
	#kept: Span[] = [];
	#depth: number = 0;
	#headers: boolean[] = [];

	constructor(content: string) {
		this.#content = content;
	}

	format(texts: readonly Span[]): string {
		while (this.#readPart(texts));
		const rest = this.#content.slice(this.#offset);
		if (rest.startsWith("/")) this.#space();
		return this.#clean().trimStart() + rest;
	}

	#clean(): string {
		const result = this.#result;
		let cleaned = String.empty;
		let offset = 0;
		for (const { start, end } of this.#kept) {
			cleaned += LineFormatter.#tidy(result.slice(offset, start)) + result.slice(start, end);
			offset = end;
		}
		return cleaned + LineFormatter.#tidy(result.slice(offset));
	}

	static #tidy(code: string): string {
		return code.replace(LineFormatter.#spaces, LineFormatter.#replace);
	}

	static #replace(part: string, comment: string | undefined, space: string | undefined): string {
		void part;
		if (comment !== undefined) return comment;
		return space !== undefined ? " " : String.empty;
	}

	#match(pattern: RegExp): string | null {
		pattern.lastIndex = this.#offset;
		return pattern.exec(this.#content)?.[0] ?? null;
	}

	get #isEnd(): boolean { return this.#offset >= this.#content.length; }
	get #next(): string { return this.#content.charAt(this.#offset + 1); }

	#space(): void {
		this.#result += " ";
	}

	#write(text: string): void {
		this.#result += text;
		this.#offset += text.length;
	}

	#keep(texts: readonly Span[]): boolean {
		const kept = this.#kept;
		const text = texts[kept.length];
		if (text?.start !== this.#offset) return false;
		const { length } = this.#result;
		this.#write(this.#content.slice(text.start, text.end));
		kept.push(new Span(length, this.#result.length));
		return true;
	}

	#readPart(texts: readonly Span[]): boolean {
		if (this.#isEnd) return false;
		const char = this.#content.charAt(this.#offset);
		const isSpecial = LineFormatter.#special.test(char);
		if (isSpecial && this.#keep(texts)) return true;
		const verbatim = isSpecial ? this.#match(LineFormatter.#verbatim) : null;
		if (isSpecial && verbatim === null && this.#match(LineFormatter.#rest) !== null) return false;
		if (verbatim !== null) this.#write(verbatim);
		else this.#readChar(char);
		return true;
	}

	#readChar(char: string): void {
		switch (char) {
		case "(": return this.#readOpen();
		case ")": return this.#readClose();
		case ",": return this.#readComma();
		case "{":
		case "}": return this.#readBrace(char);
		}
		if (LineFormatter.#operator.test(char)) return this.#readOperator(char);
		this.#write(char);
	}

	#readOpen(): void {
		const isHeader = LineFormatter.#keyword.test(this.#result.trimEnd());
		if (isHeader) this.#space();
		this.#headers.push(isHeader);
		this.#write("(");
	}

	#readClose(): void {
		const isHeader = this.#headers.pop() === true;
		this.#write(")");
		if (this.#isEnd) return;
		if (isHeader || LineFormatter.#word.test(this.#content.charAt(this.#offset))) this.#space();
	}

	#readComma(): void {
		this.#write(",");
		if (!this.#isEnd) this.#space();
	}

	#readBrace(brace: string): void {
		const next = this.#next;
		const isTight = next === "." || brace === "{" && next === "}";
		if (brace === "{" || !this.#result.endsWith("{")) this.#space();
		this.#write(brace);
		if (!isTight && !this.#isEnd) this.#space();
	}

	#readOperator(operator: string): void {
		const next = this.#next;
		if (this.#isUnary(operator, next)) return this.#readUnary(operator);
		if (this.#readAngle(operator, next)) return;
		if (LineFormatter.#before.test(this.#result.slice(-1))) this.#space();
		this.#write(/[<>!]/.test(operator) && next === "=" ? operator + next : operator);
		if (LineFormatter.#after.test(this.#content.charAt(this.#offset))) this.#space();
	}

	#isUnary(operator: string, next: string): boolean {
		const isSign = operator === "+" || operator === "-" || (operator === "!" && next !== "=");
		if (!isSign) return false;
		const result = this.#result.trimEnd();
		return !LineFormatter.#operand.test(result.slice(-1)) || LineFormatter.#statement.test(result);
	}

	#readUnary(operator: string): void {
		if (LineFormatter.#statement.test(this.#result)) this.#space();
		this.#write(operator);
		this.#skipSpace();
	}

	#readAngle(operator: string, next: string): boolean {
		const result = this.#result.trimEnd();
		const isOpen = operator === "<" && (LineFormatter.#pascal.test(result) || LineFormatter.#capital.test(next));
		const isClose = operator === ">" && this.#depth > 0;
		if (!isOpen && !isClose) return false;
		this.#depth += isOpen ? 1 : -1;
		this.#result = result;
		this.#write(operator);
		if (isOpen) this.#skipSpace();
		return true;
	}

	#skipSpace(): void {
		while (/\s/.test(this.#content.charAt(this.#offset))) this.#offset++;
	}
}
//#endregion

//#region Formatting service
export class FormattingService {
	static #newline: RegExp = /\r\n?|\n/;
	static #none: readonly Span[] = [];

	static getEdits(script: Script): TextEdit[] {
		const { document, text } = script;
		const formatted = FormattingService.#format(script);
		if (formatted === text) return [];
		return [TextEdit.replace({ start: Position.create(0, 0), end: document.positionAt(text.length) }, formatted)];
	}

	static #format(script: Script): string {
		const { comments, document, text, tokens } = script;
		const fixed = new Set(comments.map(comment => script.toRange(comment)).flatMap(({ start, end }) => Array.range(start.line + 1, end.line + 1)));
		let level = 0;
		let cursor = 0;
		let begin = 0;
		const lines = text.split(FormattingService.#newline).map((line, index) => {
			const first = cursor;
			const start = begin;
			const end = document.offsetAt(Position.create(index + 1, 0));
			begin = end;
			const steps: number[] = [];
			let isPlain = true;
			while (cursor < tokens.length && tokens[cursor].start < end) {
				const token = tokens[cursor++];
				steps.push(token.depth);
				isPlain &&= !token.isText;
			}
			steps.push(0);
			const leading = steps.findIndex(step => step !== -1);
			const indent = Math.max(0, level - leading);
			level = Math.max(0, steps.reduce((sum, step) => sum + step, indent + leading));
			if (fixed.has(index)) return line;
			// Not simplified: #findTexts handles a line without text too, but slicing and reading every line made formatting 2-10% slower.
			if (isPlain) return FormattingService.#toLine(line.trim(), indent, FormattingService.#none);
			const origin = start + line.length - line.trimStart().length;
			return FormattingService.#toLine(line.trim(), indent, FormattingService.#findTexts(tokens.slice(first, cursor), origin));
		});
		return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
	}

	static #findTexts(tokens: readonly Token[], origin: number): readonly Span[] {
		const texts: Span[] = [];
		const reader = new ForwardReader(tokens);
		for (let token = reader.peek(); token !== null; token = reader.peek()) {
			if (!token.isText) {
				reader.advance();
				continue;
			}
			reader.skipText();
			const last = reader.peek(-1) ?? token;
			texts.push(new Span(token.start - origin, last.end - origin));
		}
		return texts;
	}

	static #toLine(line: string, indent: number, texts: readonly Span[]): string {
		if (String.isEmpty(line)) return line;
		const isComment = line.startsWith("//") || line.startsWith("/*");
		return "\t".repeat(indent) + (isComment ? line : new LineFormatter(line).format(texts));
	}
}
//#endregion
