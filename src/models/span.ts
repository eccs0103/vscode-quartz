"use strict";

import "adaptive-extender/core";
import { type Position, type Range } from "vscode-languageserver-types";

//#region Cursor
export class Cursor implements Position {
	static #start: Cursor = new Cursor(0, 0);
	static #end: Cursor = new Cursor(Number.MAX_SAFE_INTEGER, 0);

	line: number;
	character: number;

	constructor(line: number, character: number) {
		this.line = line;
		this.character = character;
	}

	static get start(): Cursor { return Cursor.#start; }
	static get end(): Cursor { return Cursor.#end; }

	compareTo(other: Cursor): number {
		if (this.line !== other.line) return this.line - other.line;
		return this.character - other.character;
	}

	isBefore(other: Cursor): boolean {
		return this.compareTo(other) < 0;
	}
}
//#endregion

//#region Span
export class Span implements Range {
	start: Cursor;
	end: Cursor;

	constructor(start: Cursor, end: Cursor) {
		this.start = start;
		this.end = end;
	}

	contains(cursor: Cursor): boolean {
		return !cursor.isBefore(this.start) && !this.end.isBefore(cursor);
	}

	covers(cursor: Cursor): boolean {
		return !cursor.isBefore(this.start) && cursor.isBefore(this.end);
	}
}
//#endregion
