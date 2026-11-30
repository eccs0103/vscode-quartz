"use strict";

import "adaptive-extender/core";

//#region Text scanner
export class TextScanner {
	static #name: RegExp = /\w/;
	static #space: RegExp = /\s/;

	#text: string;
	#cursor: number;
	#step: number;

	constructor(text: string, cursor: number, step: number) {
		if (new.target === TextScanner) throw new TypeError("Unable to create an instance of an abstract class");
		this.#text = text;
		this.#cursor = cursor;
		this.#step = step;
	}

	get text(): string { return this.#text; }
	get cursor(): number { return this.#cursor; }
	get char(): string { return this.#text.charAt(this.#cursor); }
	get isEnd(): boolean { return String.isEmpty(this.char); }
	get isName(): boolean { return TextScanner.#name.test(this.char); }

	isAt(char: string): boolean {
		return this.char === char;
	}

	moveTo(cursor: number): void {
		this.#cursor = cursor;
	}

	advance(): void {
		this.#cursor += this.#step;
	}

	skip(pattern: RegExp): void {
		while (pattern.test(this.char)) this.advance();
	}

	skipSpace(): void {
		this.skip(TextScanner.#space);
	}

	skipName(): void {
		this.skip(TextScanner.#name);
	}

	skipPaired(enter: string, leave: string): void {
		let depth = 0;
		do {
			if (this.isAt(enter)) depth++;
			if (this.isAt(leave)) depth--;
			this.advance();
		} while (depth > 0 && !this.isEnd);
	}
}
//#endregion

//#region Backward scanner
export class BackwardScanner extends TextScanner {
	static #operator: RegExp = /[^\s()[\]"'\w]/;

	constructor(text: string, cursor: number) {
		super(text, cursor, -1);
	}

	#read(end: number): string {
		return this.text.slice(this.cursor + 1, end + 1);
	}

	readName(): string {
		const end = this.cursor;
		this.skipName();
		return this.#read(end);
	}

	readOperator(): string {
		const end = this.cursor;
		this.skip(BackwardScanner.#operator);
		return this.#read(end);
	}

	readGeneric(): string | null {
		const end = this.cursor;
		this.skipPaired(">", "<");
		this.skipSpace();
		if (!this.isName) return null;
		this.skipName();
		return this.#read(end).replace(/\s+/g, String.empty);
	}

	skipValue(): void {
		switch (this.char) {
		case ")": this.skipPaired(")", "("); break;
		case "]": this.skipPaired("]", "["); break;
		case "\"":
		case "'": return this.#skipString(this.char);
		}
		this.skipName();
	}

	// Not simplified: an unclosed string may continue on the next line, so it is skipped to its opening quote.
	#skipString(quote: string): void {
		do this.advance();
		while (!this.isEnd && (!this.isAt(quote) || (quote === "\"" && this.text.charAt(this.cursor - 1) === "\\")));
		this.advance();
	}

	skipToCall(): boolean {
		let nested = 0;
		let blocks = 0;
		for (; !this.isEnd; this.advance()) {
			switch (this.char) {
			case ")":
			case "]": nested++; break;
			case "}": blocks++; break;
			case "[": nested--; break;
			case "{": blocks--; break;
			case "(":
				if (nested === 0) return true;
				nested--;
				break;
			}
			if (nested < 0 || blocks < 0) return false;
		}
		return false;
	}
}
//#endregion

//#region Forward scanner
export class ForwardScanner extends TextScanner {
	constructor(text: string, cursor: number) {
		super(text, cursor, 1);
	}

	skipAtom(): void {
		switch (this.char) {
		case "(": return this.skipPaired("(", ")");
		case "\"":
		case "'": {
			this.#skipString(this.text.length);
			return this.advance();
		}
		default: return this.#skipWord();
		}
	}

	#skipWord(): void {
		const isNumber = /\d/.test(this.char);
		this.skipName();
		if (!isNumber || !/^\.\d/.test(this.text.slice(this.cursor, this.cursor + 2))) return;
		this.advance();
		this.skipName();
	}

	skipAccess(): void {
		while (true) {
			const { cursor } = this;
			this.skipSpace();
			switch (this.char) {
			case "(": this.skipPaired("(", ")"); break;
			case "[": this.skipPaired("[", "]"); break;
			case ".": {
				this.advance();
				this.skipSpace();
				this.skipName();
				break;
			}
			default: return this.moveTo(cursor);
			}
		}
	}

	countArguments(): number | null {
		this.skipSpace();
		if (!this.isAt("(")) return null;
		this.advance();
		const start = this.cursor;
		const commas = this.countCommas(this.text.length, 0);
		return String.isWhitespace(this.text.slice(start, this.cursor)) ? 0 : commas + 1;
	}

	countCommas(end: number, floor: number): number {
		let depth = 0;
		let commas = 0;
		for (; this.cursor < end; this.advance()) {
			switch (this.char) {
			case "\"":
			case "'": this.#skipString(end); break;
			case "(":
			case "[": depth++; break;
			case ")":
			case "]": depth--; break;
			case ",": if (depth === 0) commas++; break;
			}
			if (depth < floor) break;
		}
		return commas;
	}

	// Not simplified: an unclosed string may continue on the next line, so its commas are not counted as arguments.
	#skipString(end: number): void {
		const quote = this.char;
		this.advance();
		while (this.cursor < end && !this.isAt(quote)) {
			if (this.isAt("\\")) this.advance();
			this.advance();
		}
	}
}
//#endregion
