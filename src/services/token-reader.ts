"use strict";

import "adaptive-extender/core";
import { GenericType } from "../models/generic-type.js";
import { Cursor } from "../models/span.js";
import { Declaration } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";

//#region Token reader
export class TokenReader {
	#tokens: readonly Token[];
	#cursor: number = 0;

	constructor(tokens: readonly Token[]) {
		this.#tokens = tokens;
	}

	get isEnd(): boolean { return this.#cursor >= this.#tokens.length; }

	peek(offset: number = 0): Token | null {
		return this.#tokens[this.#cursor + offset] ?? null;
	}

	isAt(value: string): boolean {
		return this.peek()?.value === value;
	}

	isName(offset: number = 0): boolean {
		return this.peek(offset)?.type === TokenType.identifier;
	}

	advance(): Token | null {
		const token = this.peek();
		if (token !== null) this.#cursor++;
		return token;
	}

	take(value: string): Token | null {
		return this.isAt(value) ? this.advance() : null;
	}

	takeName(): Token | null {
		return this.isName() ? this.advance() : null;
	}

	takeUntil(value: string): Token[] {
		const tokens: Token[] = [];
		while (this.take(value) === null) {
			const token = this.advance();
			if (token === null) break;
			tokens.push(token);
		}
		return tokens;
	}

	findClosing(): Cursor {
		let depth = 0;
		for (const { value, span } of this.#tokens.slice(this.#cursor)) {
			if (value === "{") depth++;
			if (value !== "}") continue;
			depth--;
			if (depth === 0) return span.start;
		}
		return Cursor.end;
	}

	readType(): string {
		const base = this.takeName();
		if (base === null) return String.empty;
		const { value } = base;
		const type = this.take("<") !== null ? `${value}<${this.#readInner().join(", ")}>` : value;
		return this.take("?") !== null ? GenericType.toNullable(type) : type;
	}

	#readInner(): string[] {
		const types: string[] = [];
		let depth = 1;
		while (depth > 0 && !this.isEnd) {
			if (this.isName()) {
				types.push(this.readType());
				continue;
			}
			const token = this.advance();
			if (token?.value === "<") depth++;
			if (token?.value === ">") depth--;
		}
		return types;
	}

	readDeclaration(): Declaration | null {
		const name = this.takeName();
		if (name === null) return null;
		return new Declaration(name.value, this.readType());
	}

	readParameters(): Declaration[] {
		const parameters: Declaration[] = [];
		if (this.take("(") === null) return parameters;
		while (!this.isEnd && this.take(")") === null) {
			const parameter = this.readDeclaration();
			if (parameter !== null) parameters.push(parameter);
			else this.advance();
		}
		return parameters;
	}
}
//#endregion
