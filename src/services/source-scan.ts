"use strict";

import "adaptive-extender/core";

//#region Source scan
export class SourceScan {
	static #region: RegExp = /\/\/[^\n]*|\/\*[^]*?(\*\/|$)|(["'])((?:\\[^\r\n]|(?!\2)[^\n])*)(\2?)/g;
	static #visible: RegExp = /[^\r\n]/g;

	#text: string;

	constructor(text: string) {
		this.#text = text;
	}

	get #open(): string {
		const text = this.#text;
		const match = Array.from(text.matchAll(SourceScan.#region)).at(-1);
		if (match === undefined) return String.empty;
		const [part, close = String.empty, , , quote = String.empty] = match;
		const isOpen = match.index + part.length === text.length && String.isEmpty(close + quote);
		return isOpen ? part : String.empty;
	}

	get isComment(): boolean { return this.#open.startsWith("/"); }
	get isString(): boolean { return /^["']/.test(this.#open); }

	get code(): string {
		return this.#text.replace(SourceScan.#region, part => part.startsWith("/") ? SourceScan.#blank(part) : part);
	}

	get skeleton(): string {
		return this.#text.replace(SourceScan.#region, (part: string, close: string | undefined, quote: string | undefined, inner: string, end: string) => {
			if (quote === undefined) return SourceScan.#blank(part);
			return `${quote}${" ".repeat(inner.length)}${end}`;
		});
	}

	get frozen(): Set<number> {
		const lines = new Set<number>();
		const text = this.#text;
		let line = 0;
		let offset = 0;
		for (const { 0: part, index } of text.matchAll(SourceScan.#region)) {
			line += SourceScan.#countLines(text.slice(offset, index));
			offset = index;
			if (!part.startsWith("/*")) continue;
			for (let count = SourceScan.#countLines(part); count > 0; count--) lines.add(line + count);
		}
		return lines;
	}

	static #blank(part: string): string {
		return part.replace(SourceScan.#visible, " ");
	}

	static #countLines(text: string): number {
		return text.split("\n").length - 1;
	}
}
//#endregion
