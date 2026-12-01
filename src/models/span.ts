"use strict";

import "adaptive-extender/core";

//#region Span
export class Span {
	#start: number;
	#end: number;

	constructor(start: number, end: number) {
		this.#start = start;
		this.#end = end;
	}

	get start(): number { return this.#start; }
	get end(): number { return this.#end; }

	stretch(end: number): void {
		this.#end = end;
	}

	contains(offset: number): boolean {
		return this.#start <= offset && offset <= this.#end;
	}

	covers(offset: number): boolean {
		return this.#start <= offset && offset < this.#end;
	}
}
//#endregion

//#region Issue
export class Issue {
	#message: string;
	#span: Span;

	constructor(message: string, span: Span) {
		this.#message = message;
		this.#span = span;
	}

	get message(): string { return this.#message; }
	get span(): Span { return this.#span; }
}
//#endregion
