"use strict";

import "adaptive-extender/core";
import { Position, TextEdit } from "vscode-languageserver-types";
import { type Token } from "../models/token.js";
import { type Script } from "../services/script.js";
import { SourceScan } from "../services/source-scan.js";

//#region Line formatter
class LineFormatter {
	static #keyword: RegExp = /\b(if|else|while|for|in)$/;
	static #operator: RegExp = /[:=!&|<>+\-*/%]/;
	static #operand: RegExp = /[a-zA-Z0-9_)\]"'>?]$/;
	static #statement: RegExp = /\b(return|in|else)$/;
	static #pascal: RegExp = /[A-Z][a-zA-Z0-9_]*$/;
	static #capital: RegExp = /^[A-Z]/;
	static #before: RegExp = /[a-zA-Z0-9_)\]"'>?/]$/;
	static #after: RegExp = /[a-zA-Z0-9_"'(<[+\-!]/;
	static #verbatim: RegExp = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\*.*?\*\/|\[(?:\.\.\.|[<>!=]=?|[-+*/%&|])?\]/y;
	static #rest: RegExp = /["']|\/[/*]/y;
	static #spaces: RegExp = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\*.*?\*\/)|\s+(?=[;,)])|(\s+)/g;

	#content: string;
	#offset: number = 0;
	#result: string = String.empty;
	#depth: number = 0;
	#headers: boolean[] = [];

	constructor(content: string) {
		this.#content = content;
	}

	format(): string {
		while (this.#readPart());
		const rest = this.#content.slice(this.#offset);
		if (rest.startsWith("/")) this.#space();
		const code = this.#result.replace(LineFormatter.#spaces, (part: string, text: string | undefined, space: string | undefined) => {
			if (text !== undefined) return text;
			return space !== undefined ? " " : String.empty;
		});
		return code + rest;
	}

	#match(pattern: RegExp): string | null {
		pattern.lastIndex = this.#offset;
		return pattern.exec(this.#content)?.[0] ?? null;
	}

	get #next(): string { return this.#content.charAt(this.#offset + 1); }

	#space(): void {
		const result = this.#result;
		if (!String.isEmpty(result) && !result.endsWith(" ")) this.#result += " ";
	}

	#write(text: string): void {
		this.#result += text;
		this.#offset += text.length;
	}

	#readPart(): boolean {
		const char = this.#content.charAt(this.#offset);
		if (String.isEmpty(char)) return false;
		const verbatim = this.#match(LineFormatter.#verbatim);
		if (verbatim === null && this.#match(LineFormatter.#rest) !== null) return false;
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
		const isFollowed = /[^\s;)]/.test(this.#next);
		this.#write(")");
		if (isHeader && isFollowed) this.#result += " ";
	}

	#readComma(): void {
		const isFollowed = /[^ ]/.test(this.#next);
		this.#write(",");
		if (isFollowed) this.#result += " ";
	}

	#readBrace(brace: string): void {
		const next = this.#next;
		const isEmpty = brace === "{" && next === "}";
		const isFollowed = /[^\s;,).]/.test(next);
		if (brace === "{" || !this.#result.endsWith("{")) this.#space();
		this.#write(brace);
		if (isFollowed && !isEmpty) this.#result += " ";
	}

	#readOperator(operator: string): void {
		const next = this.#next;
		if (this.#isUnary(operator, next)) return this.#readUnary(operator);
		if (this.#readAngle(operator, next)) return;
		if (LineFormatter.#before.test(this.#result)) this.#result += " ";
		this.#write(/[<>!]/.test(operator) && next === "=" ? operator + next : operator);
		if (LineFormatter.#after.test(this.#content.charAt(this.#offset))) this.#result += " ";
	}

	#isUnary(operator: string, next: string): boolean {
		const result = this.#result.trimEnd();
		const isSign = operator === "+" || operator === "-" || (operator === "!" && next !== "=");
		return isSign && (!LineFormatter.#operand.test(result) || LineFormatter.#statement.test(result));
	}

	#readUnary(operator: string): void {
		if (LineFormatter.#statement.test(this.#result)) this.#result += " ";
		this.#write(operator);
		while (/\s/.test(this.#content.charAt(this.#offset))) this.#offset++;
	}

	#readAngle(operator: string, next: string): boolean {
		const isOpen = operator === "<" && (LineFormatter.#pascal.test(this.#result) || LineFormatter.#capital.test(next));
		const isClose = operator === ">" && this.#depth > 0;
		if (isOpen) this.#depth++;
		if (isClose) this.#depth--;
		if (isOpen || isClose) this.#write(operator);
		return isOpen || isClose;
	}
}
//#endregion

//#region Formatting service
export class FormattingService {
	static #newline: RegExp = /\r?\n/;

	static getEdits(script: Script): TextEdit[] {
		const { document, text } = script;
		const formatted = FormattingService.#format(script);
		if (formatted === text) return [];
		return [TextEdit.replace({ start: Position.create(0, 0), end: document.positionAt(text.length) }, formatted)];
	}

	static #format({ text, tokens }: Script): string {
		const groups = Map.groupBy(tokens, ({ span }) => span.start.line);
		const fixed = new Set([...new SourceScan(text).frozen, ...FormattingService.#findTexts(tokens)]);
		let level = 0;
		const lines = text.split(FormattingService.#newline).map((line, index) => {
			const steps = (groups.get(index) ?? []).map(({ depth }) => depth);
			const leading = steps.findIndex(step => step !== -1);
			const inner = leading !== -1 ? steps.slice(leading) : [];
			const indent = Math.max(0, level - steps.length + inner.length);
			level = Math.max(0, inner.reduce((sum, step) => sum + step, indent));
			return fixed.has(index) ? line : FormattingService.#formatLine(line.trim(), indent);
		});
		return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
	}

	static #formatLine(line: string, indent: number): string {
		if (String.isEmpty(line)) return line;
		const isComment = line.startsWith("//") || line.startsWith("/*");
		return "\t".repeat(indent) + (isComment ? line : new LineFormatter(line).format());
	}

	static #findTexts(tokens: readonly Token[]): number[] {
		return tokens.filter(({ span }) => span.start.line !== span.end.line).flatMap(({ span }) => Array.range(span.start.line, span.end.line + 1));
	}
}
//#endregion
