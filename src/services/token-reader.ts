"use strict";

import "adaptive-extender/core";
import { GenericType } from "../models/generic-type.js";
import { Declaration } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";

//#region Token reader
export class TokenReader {
	#tokens: readonly Token[];
	#cursor: number;
	#step: number;

	constructor(tokens: readonly Token[], cursor: number, step: number) {
		if (new.target === TokenReader) throw new TypeError("Unable to create an instance of an abstract class");
		this.#tokens = tokens;
		this.#cursor = cursor;
		this.#step = step;
	}

	get tokens(): readonly Token[] { return this.#tokens; }
	get cursor(): number { return this.#cursor; }
	get isEnd(): boolean { return this.peek() === null; }

	peek(offset: number = 0): Token | null {
		return this.#tokens[this.#cursor + offset] ?? null;
	}

	isAt(value: string): boolean {
		return this.peek()?.is(value) === true;
	}

	advance(): Token | null {
		const token = this.peek();
		if (token !== null) this.#cursor += this.#step;
		return token;
	}

	take(value: string): Token | null {
		return this.isAt(value) ? this.advance() : null;
	}

	takeWord(): Token | null {
		return this.peek()?.isWord === true ? this.advance() : null;
	}

	takePaired(enter: string, leave: string, depth: number = 0): Token | null {
		for (let token = this.advance(); token !== null; token = this.advance()) {
			if (token.is(enter)) depth++;
			if (token.is(leave)) depth--;
			if (depth === 0) return token;
		}
		return null;
	}

	skipText(): void {
		const first = this.advance();
		const isOpening = first?.type === TokenType.opening;
		if (!isOpening && first?.type !== TokenType.closing) return;
		const ending = isOpening ? TokenType.closing : TokenType.opening;
		const enter = isOpening ? "{" : "}";
		let depth = 0;
		for (let token = this.peek(); token !== null && depth >= 0; token = this.peek()) {
			const { type, value } = token;
			if (depth === 0 && type !== TokenType.literal && type !== TokenType.hole && type !== ending) return;
			this.advance();
			if (depth === 0 && type === ending) return;
			if (type === TokenType.hole) depth += value === enter ? 1 : -1;
		}
	}
}
//#endregion

//#region Declaration reader
export class DeclarationReader extends TokenReader {
	#closings: Map<number, number> | null = null;

	constructor(tokens: readonly Token[], cursor: number = 0) {
		super(tokens, cursor, 1);
	}

	isName(offset: number = 0): boolean {
		return this.peek(offset)?.type === TokenType.identifier;
	}

	takeName(): Token | null {
		return this.isName() ? this.advance() : null;
	}

	takeUntil(value: string): Token[] {
		const tokens: Token[] = [];
		for (let token = this.advance(); token !== null && !token.is(value); token = this.advance()) tokens.push(token);
		return tokens;
	}

	findClosing(): number {
		const closings = this.#closings ??= this.#pairBraces();
		return closings.get(this.cursor) ?? Infinity;
	}

	#pairBraces(): Map<number, number> {
		const closings = new Map<number, number>();
		const stack: number[] = [];
		const { tokens } = this;
		for (let index = 0; index < tokens.length; index++) {
			const { type, start, value } = tokens[index];
			if (type !== TokenType.bracket) continue;
			if (value === "{") stack.push(index);
			if (value !== "}") continue;
			const opening = stack.pop();
			if (opening !== undefined) closings.set(opening, start);
		}
		return closings;
	}

	readType(): GenericType {
		const base = this.takeName();
		if (base === null) return new GenericType(String.empty);
		const type = new GenericType(base.value, this.take("<") !== null ? this.#readInner() : []);
		return this.take("?") !== null ? type.toNullable() : type;
	}

	#readInner(): GenericType[] {
		const types: GenericType[] = [];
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

//#region Backward reader
export class BackwardReader extends TokenReader {
	constructor(tokens: readonly Token[], cursor: number) {
		super(tokens, cursor, -1);
	}

	readGeneric(): GenericType | null {
		const { tokens, cursor: end } = this;
		this.takePaired(">", "<");
		const name = this.peek();
		if (name === null || !name.isWord) return null;
		return new DeclarationReader(tokens.slice(this.cursor, end + 1)).readType();
	}

	findGeneric(): Token | null {
		let depth = 0;
		for (let index = this.cursor; index > 0; index--) {
			const { type, value } = this.tokens[index];
			if (value === "<" && depth === 0) return this.tokens[index - 1];
			if (value === "<") depth--;
			else if (value === ">") depth++;
			else if (type !== TokenType.identifier && value !== "," && value !== "?") return null;
		}
		return null;
	}

	findTemplate(): Token | null {
		const reader = new BackwardReader(this.tokens, this.cursor);
		reader.takePaired(">", "<");
		return reader.peek();
	}

	skipValue(): void {
		const token = this.peek();
		if (token?.isText === true) this.skipText();
		else if (token?.is(")") === true) this.takePaired(")", "(");
		else if (token?.is("]") === true) this.takePaired("]", "[");
		this.takeWord();
	}

	skipToCall(): boolean {
		let nested = 0;
		let blocks = 0;
		for (let token = this.advance(); token !== null; token = this.advance()) {
			if (token.isText) continue;
			switch (token.value) {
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

//#region Forward reader
export class ForwardReader extends TokenReader {
	constructor(tokens: readonly Token[], cursor: number) {
		super(tokens, cursor, 1);
	}

	skipOperand(): void {
		const token = this.peek();
		if (token?.is("(") === true) this.takePaired("(", ")");
		else if (token?.is("[") === true) this.takePaired("[", "]");
		else if (token?.isText === true) this.skipText();
		else if (token?.isWord === true) this.advance();
		while (true) {
			switch (this.peek()?.value) {
			case "(": this.takePaired("(", ")"); break;
			case "[": this.takePaired("[", "]"); break;
			case ".": {
				this.advance();
				this.takeWord();
				break;
			}
			default: return;
			}
		}
	}

	countArguments(): number | null {
		if (this.take("(") === null) return null;
		const { cursor } = this;
		const commas = this.countCommas();
		return this.cursor === cursor ? 0 : commas + 1;
	}

	countCommas(): number {
		let commas = 0;
		while (true) {
			this.skipItem();
			if (this.take(",") === null) return commas;
			commas++;
		}
	}

	skipItem(): void {
		while (true) {
			const token = this.peek();
			if (token?.isText === true) {
				this.skipText();
				continue;
			}
			switch (token?.value) {
			case "(": this.takePaired("(", ")"); break;
			case "[": this.takePaired("[", "]"); break;
			case ")":
			case "]":
			case ",":
			case undefined: return;
			default: this.advance();
			}
		}
	}
}
//#endregion
