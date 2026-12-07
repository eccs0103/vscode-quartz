"use strict";

import "adaptive-extender/core";
import { type DocumentHighlight, DocumentHighlightKind, type Position } from "vscode-languageserver-types";
import { type VariableDefinition } from "../models/symbol-definitions.js";
import { Span } from "../models/span.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "../services/script.js";
import { ForwardReader } from "../services/token-reader.js";
import { TypeResolver } from "../services/type-resolver.js";

//#region Occurrence service
export class OccurrenceService {
	static #pairs: Map<string, string> = new Map([["{", "}"], ["(", ")"], ["[", "]"]]);

	static getOccurrences(script: Script, position: Position): DocumentHighlight[] {
		const index = OccurrenceService.#indexAt(script, script.document.offsetAt(position));
		if (index === null) return [];
		const { tokens } = script;
		const { type, value } = tokens[index];
		switch (type) {
		case TokenType.identifier: return tokens[index - 1]?.is(".") === true ? OccurrenceService.#ofMember(script, index) : OccurrenceService.#ofName(script, index);
		case TokenType.keyword: return OccurrenceService.#ofKeyword(script, index, value);
		default: return [];
		}
	}

	static #indexAt(script: Script, offset: number): number | null {
		const { tokens } = script;
		const index = script.indexAt(offset);
		if (index !== null && tokens[index].isWord) return index;
		const previous = script.indexAt(offset - 1);
		return previous !== null && tokens[previous].isWord ? previous : index;
	}

	static #ofName(script: Script, index: number): DocumentHighlight[] {
		const { tokens } = script;
		const { value } = tokens[index];
		const declaration = OccurrenceService.#declarationAt(script, value, tokens[index].end);
		const highlights: DocumentHighlight[] = [];
		for (const [number, token] of tokens.entries()) {
			if (token.type !== TokenType.identifier || token.value !== value || tokens[number - 1]?.is(".") === true) continue;
			if (OccurrenceService.#declarationAt(script, value, token.end) !== declaration) continue;
			const isDeclared = declaration !== null && OccurrenceService.#declarationAt(script, value, token.start) !== declaration;
			const isWritten = isDeclared || tokens[number + 1]?.is(":") === true;
			highlights.push({ range: script.toRange(token), kind: isWritten ? DocumentHighlightKind.Write : DocumentHighlightKind.Read });
		}
		return highlights;
	}

	static #declarationAt({ table, version }: Script, name: string, offset: number): VariableDefinition | null {
		return table.findVariable(name, offset) ?? version.findVariable(name, offset);
	}

	static #ofMember(script: Script, index: number): DocumentHighlight[] {
		const { tokens } = script;
		const { value } = tokens[index];
		const owner = OccurrenceService.#ownerAt(script, index);
		if (owner === null) return [];
		const highlights: DocumentHighlight[] = [];
		for (const [number, token] of tokens.entries()) {
			if (token.type !== TokenType.identifier || token.value !== value || tokens[number - 1]?.is(".") !== true) continue;
			if (OccurrenceService.#ownerAt(script, number) !== owner) continue;
			const isWritten = tokens[number + 1]?.is(":") === true;
			highlights.push({ range: script.toRange(token), kind: isWritten ? DocumentHighlightKind.Write : DocumentHighlightKind.Read });
		}
		return highlights;
	}

	static #ownerAt(script: Script, index: number): string | null {
		const type = new TypeResolver(script, script.tokens[index].end).typeAt(index - 2);
		return type !== null ? `${type}` : null;
	}

	static #ofKeyword(script: Script, index: number, value: string): DocumentHighlight[] {
		switch (value) {
		case "while":
		case "for":
		case "break":
		case "continue": return OccurrenceService.#toText(script, OccurrenceService.#readLoop(script, index));
		case "if":
		case "else": return OccurrenceService.#toText(script, OccurrenceService.#readChain(script, index));
		case "return": return OccurrenceService.#toText(script, OccurrenceService.#readReturns(script, index));
		default: return [];
		}
	}

	static #toText(script: Script, indices: readonly number[]): DocumentHighlight[] {
		return indices.map(index => ({ range: script.toRange(script.tokens[index]), kind: DocumentHighlightKind.Text }));
	}

	static #readLoop({ tokens }: Script, index: number): number[] {
		const loops = OccurrenceService.#findLoops(tokens);
		const owner = OccurrenceService.#innermost(loops, index);
		if (owner === null) return [index];
		const marks = [owner.start];
		for (let number = owner.start; number <= owner.end; number++) {
			const token = tokens[number];
			if ((token.is("break") || token.is("continue")) && OccurrenceService.#innermost(loops, number) === owner) marks.push(number);
		}
		return marks;
	}

	static #findLoops(tokens: readonly Token[]): Span[] {
		const loops: Span[] = [];
		for (const [index, token] of tokens.entries()) {
			if (token.type !== TokenType.keyword || !token.is("while") && !token.is("for")) continue;
			const reader = new ForwardReader(tokens, index + 1);
			if (reader.takePaired("(", ")") === null) continue;
			loops.push(new Span(index, OccurrenceService.#statementEnd(tokens, reader.cursor)));
		}
		return loops;
	}

	static #innermost(loops: readonly Span[], index: number): Span | null {
		return loops.findLast(loop => loop.contains(index)) ?? null;
	}

	static #readChain({ tokens }: Script, index: number): number[] {
		for (const [start, token] of tokens.entries()) {
			if (!token.is("if") || tokens[start - 1]?.is("else") === true) continue;
			const chain = OccurrenceService.#chainFrom(tokens, start);
			if (chain.includes(index)) return chain;
		}
		return [index];
	}

	static #chainFrom(tokens: readonly Token[], start: number): number[] {
		const chain: number[] = [];
		for (let index = start; tokens[index]?.is("if") === true;) {
			chain.push(index);
			const reader = new ForwardReader(tokens, index + 1);
			if (reader.takePaired("(", ")") === null) return chain;
			const next = OccurrenceService.#statementEnd(tokens, reader.cursor) + 1;
			if (tokens[next]?.is("else") !== true) return chain;
			chain.push(next);
			index = next + 1;
		}
		return chain;
	}

	static #readReturns({ tokens }: Script, index: number): number[] {
		let start = -1;
		let depth = 0;
		for (let number = index - 1; number >= 0; number--) {
			depth += tokens[number].depth;
			if (depth <= 0) continue;
			start = number;
			depth = 0;
		}
		if (start === -1) return [index];
		const reader = new ForwardReader(tokens, start);
		reader.takePaired("{", "}");
		const marks: number[] = [];
		for (let number = start + 1; number < reader.cursor; number++) {
			if (tokens[number].is("return")) marks.push(number);
		}
		return marks;
	}

	static #statementEnd(tokens: readonly Token[], start: number): number {
		const first = tokens[start];
		if (first === undefined) return start;
		if (first.is("{")) {
			const reader = new ForwardReader(tokens, start);
			reader.takePaired("{", "}");
			return reader.cursor - 1;
		}
		if (first.is("if") || first.is("while") || first.is("for")) {
			const reader = new ForwardReader(tokens, start + 1);
			reader.takePaired("(", ")");
			const end = OccurrenceService.#statementEnd(tokens, reader.cursor);
			return first.is("if") && tokens[end + 1]?.is("else") === true ? OccurrenceService.#statementEnd(tokens, end + 2) : end;
		}
		const reader = new ForwardReader(tokens, start);
		for (let token = reader.peek(); token !== null && !token.is(";"); token = reader.peek()) {
			if (token.is("}")) return reader.cursor - 1;
			const leave = token.isText ? undefined : OccurrenceService.#pairs.get(token.value);
			if (leave === undefined) reader.advance();
			else reader.takePaired(token.value, leave);
		}
		return reader.cursor;
	}
}
//#endregion
