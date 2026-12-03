"use strict";

import "adaptive-extender/core";
import { Span } from "../models/span.js";
import { type Token, TokenType } from "../models/token.js";

//#region Null guard
export class NullGuard {
	static #heads: RegExp = /^(?:if|while|for)$/;
	static #exits: RegExp = /^(?:return|break|continue)$/;
	static #values: RegExp = /^(?:and|or|true|false|null|nan|infinity)$/;

	#tokens: readonly Token[];
	#pairs: Map<number, number> = new Map();

	constructor(tokens: readonly Token[]) {
		this.#tokens = tokens;
		const pairs = this.#pairs;
		const stack: number[] = [];
		for (const [index, token] of tokens.entries()) {
			if (NullGuard.#isOpener(token)) stack.push(index);
			if (!NullGuard.#isCloser(token)) continue;
			const opener = stack.pop();
			if (opener === undefined) continue;
			pairs.set(opener, index);
			pairs.set(index, opener);
		}
	}

	isChecked(index: number): boolean {
		const { value } = this.#tokens[index];
		let target = index;
		let span = this.#expression(index);
		while (!this.#guards(span, target, value)) {
			const opener = span.start - 1;
			if (!this.#isGroup(opener)) return this.#isCheckedBefore(this.#startOf(span.start), value);
			target = opener;
			span = this.#expression(opener);
		}
		return true;
	}

	#isGroup(opener: number): boolean {
		const token = this.#tokens[opener];
		if (token === undefined) return false;
		return token.is("[") || token.is("(") && !this.#isHead(opener);
	}

	#isHead(opener: number): boolean {
		const keyword = this.#tokens[opener - 1];
		return keyword?.type === TokenType.keyword && NullGuard.#heads.test(keyword.value);
	}

	#expression(index: number): Span {
		const tokens = this.#tokens;
		const pairs = this.#pairs;
		let start = index;
		for (let cursor = index - 1; cursor >= 0; cursor--) {
			const token = tokens[cursor];
			if (NullGuard.#isCloser(token) && !token.is("}")) {
				const opener = pairs.get(cursor);
				if (opener === undefined || token.is(")") && this.#isHead(opener)) break;
				cursor = start = opener;
				continue;
			}
			if (NullGuard.#isBoundary(token)) break;
			start = cursor;
		}
		let end = index + 1;
		for (let cursor = index + 1; cursor < tokens.length; cursor++) {
			const token = tokens[cursor];
			if (NullGuard.#isOpener(token) && !token.is("{")) {
				const closer = pairs.get(cursor);
				if (closer === undefined) break;
				cursor = closer;
				end = closer + 1;
				continue;
			}
			if (NullGuard.#isBoundary(token)) break;
			end = cursor + 1;
		}
		return new Span(start, end);
	}

	#guards(span: Span, target: number, name: string): boolean {
		const disjuncts = this.#split(span, "or");
		const position = disjuncts.findIndex(part => part.covers(target));
		if (disjuncts.slice(0, position).some(part => this.#proves(part, name, false))) return true;
		const conjuncts = this.#split(disjuncts[position], "and");
		const place = conjuncts.findIndex(part => part.covers(target));
		return conjuncts.slice(0, place).some(part => this.#proves(part, name, true));
	}

	#split({ start, end }: Span, word: string): Span[] {
		const tokens = this.#tokens;
		const pairs = this.#pairs;
		const parts: Span[] = [];
		let first = start;
		for (let cursor = start; cursor < end; cursor++) {
			const token = tokens[cursor];
			if (NullGuard.#isOpener(token)) cursor = pairs.get(cursor) ?? end;
			else if (token.type === TokenType.keyword && token.value === word) {
				parts.push(new Span(first, cursor));
				first = cursor + 1;
			}
		}
		parts.push(new Span(first, end));
		return parts;
	}

	#proves(span: Span, name: string, outcome: boolean): boolean {
		const { start, end } = span;
		const tokens = this.#tokens;
		const pairs = this.#pairs;
		if (start >= end) return false;
		if (tokens[start].is("(") && pairs.get(start) === end - 1) return this.#proves(new Span(start + 1, end - 1), name, outcome);
		if (tokens[start].is("!") && tokens[start + 1]?.is("(") === true && pairs.get(start + 1) === end - 1) return this.#proves(new Span(start + 2, end - 1), name, !outcome);
		const disjuncts = this.#split(span, "or");
		if (disjuncts.length > 1) return outcome ? disjuncts.every(part => this.#proves(part, name, true)) : disjuncts.some(part => this.#proves(part, name, false));
		const conjuncts = this.#split(span, "and");
		if (conjuncts.length > 1) return outcome ? conjuncts.some(part => this.#proves(part, name, true)) : conjuncts.every(part => this.#proves(part, name, false));
		return end - start === 3 && this.#isTest(start, name, outcome);
	}

	#isTest(start: number, name: string, outcome: boolean): boolean {
		const [left, operator, right] = this.#tokens.slice(start, start + 3);
		if (!operator.is(outcome ? "!=" : "=")) return false;
		return NullGuard.#isName(left, name) && right.is("null") || left.is("null") && NullGuard.#isName(right, name);
	}

	#startOf(index: number): number {
		const tokens = this.#tokens;
		for (let cursor = index - 1; cursor >= 0; cursor--) {
			const token = tokens[cursor];
			if (token.is(";") || token.is("{") || token.is("}") || this.#headOf(cursor + 1) !== null) return cursor + 1;
			if (token.is(")") || token.is("]")) cursor = this.#pairs.get(cursor) ?? cursor;
		}
		return 0;
	}

	#isCheckedBefore(start: number, name: string): boolean {
		const tokens = this.#tokens;
		const pairs = this.#pairs;
		const head = this.#headOf(start);
		if (head !== null) return this.#isCheckedAfter(head, start, name);
		for (let cursor = start - 1; cursor >= 0; cursor--) {
			const token = tokens[cursor];
			if (token.is("{")) return this.#isCheckedInside(cursor, name);
			if (token.is("}")) {
				const opener = pairs.get(cursor) ?? cursor;
				if (this.#assigns(new Span(opener, cursor), name)) return false;
				if (this.#isExitBlock(opener, cursor) && this.#exitProves(opener, name)) return true;
				cursor = opener;
				continue;
			}
			if (NullGuard.#isCloser(token)) cursor = pairs.get(cursor) ?? cursor;
			else if (token.type === TokenType.keyword && NullGuard.#exits.test(token.value) && this.#exitProves(cursor, name)) return true;
			else if (this.#isAssignment(cursor, name)) return false;
		}
		return false;
	}

	#isCheckedAfter(head: number, start: number, name: string): boolean {
		const condition = this.#conditionOf(head);
		const isElse = this.#tokens[start - 1].is("else");
		if (condition !== null && this.#proves(condition, name, !isElse)) return true;
		return this.#isCheckedBefore(head, name);
	}

	#isCheckedInside(opener: number, name: string): boolean {
		const previous = this.#tokens[opener - 1];
		const isBlock = previous === undefined || previous.is(";") || previous.is("{") || previous.is("}");
		return (isBlock || this.#headOf(opener) !== null) && this.#isCheckedBefore(opener, name);
	}

	#headOf(start: number): number | null {
		const previous = this.#tokens[start - 1];
		if (previous === undefined) return null;
		if (previous.is("else")) return this.#ifBefore(start - 1);
		if (!previous.is(")")) return null;
		const opener = this.#pairs.get(start - 1);
		if (opener === undefined || !this.#isHead(opener)) return null;
		return opener - 1;
	}

	#ifBefore(index: number): number | null {
		const tokens = this.#tokens;
		const pairs = this.#pairs;
		const last = index - 1;
		if (tokens[last]?.is("}")) return this.#headOf(pairs.get(last) ?? last);
		for (let cursor = last - 1; cursor >= 0; cursor--) {
			const token = tokens[cursor];
			if (token.is(";") || token.is("{") || token.is("}")) return null;
			const head = this.#headOf(cursor);
			if (head !== null && tokens[head].is("if")) return head;
			if (NullGuard.#isCloser(token)) cursor = pairs.get(cursor) ?? cursor;
		}
		return null;
	}

	#conditionOf(head: number): Span | null {
		const tokens = this.#tokens;
		if (!tokens[head].is("if") && !tokens[head].is("while")) return null;
		const opener = head + 1;
		const closer = this.#pairs.get(opener);
		return closer !== undefined ? new Span(opener + 1, closer) : null;
	}

	#isExitBlock(opener: number, closer: number): boolean {
		const tokens = this.#tokens;
		const first = tokens[opener + 1];
		if (first?.type !== TokenType.keyword || !NullGuard.#exits.test(first.value)) return false;
		for (let cursor = opener + 1; cursor < closer - 1; cursor++) {
			if (tokens[cursor].is(";")) return false;
		}
		return tokens[closer - 1].is(";");
	}

	#exitProves(start: number, name: string): boolean {
		const tokens = this.#tokens;
		const head = this.#headOf(start);
		if (head === null || !tokens[head].is("if")) return false;
		const condition = this.#conditionOf(head);
		return condition !== null && this.#proves(condition, name, tokens[start - 1].is("else"));
	}

	#assigns({ start, end }: Span, name: string): boolean {
		for (let cursor = start + 1; cursor < end; cursor++) {
			if (this.#isAssignment(cursor, name)) return true;
		}
		return false;
	}

	#isAssignment(index: number, name: string): boolean {
		const tokens = this.#tokens;
		return NullGuard.#isName(tokens[index], name) && tokens[index + 1]?.is(":") === true && tokens[index - 1]?.is(".") !== true;
	}

	static #isName({ type, value }: Token, name: string): boolean {
		return type === TokenType.identifier && value === name;
	}

	static #isOpener({ type, value }: Token): boolean {
		if (type === TokenType.bracket) return value === "(" || value === "[" || value === "{";
		return type === TokenType.hole && value === "{";
	}

	static #isCloser({ type, value }: Token): boolean {
		if (type === TokenType.bracket) return value === ")" || value === "]" || value === "}";
		return type === TokenType.hole && value === "}";
	}

	static #isBoundary({ type, value }: Token): boolean {
		switch (type) {
		case TokenType.bracket:
		case TokenType.hole:
		case TokenType.separator: return true;
		case TokenType.operator: return value === ":";
		case TokenType.keyword: return !NullGuard.#values.test(value);
		default: return false;
		}
	}
}
//#endregion
