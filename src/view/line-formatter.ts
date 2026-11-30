"use strict";

import "adaptive-extender/core";

//#region Line formatter
export class LineFormatter {
	static #indent: RegExp = /^\s*/;
	static #keyword: RegExp = /\b(if|else|while|for|in)$/;
	static #operator: RegExp = /[:=!&|<>+\-*/%]/;
	static #operand: RegExp = /[a-zA-Z0-9_)\]"'>?]$/;
	static #statement: RegExp = /\b(return|in|else)$/;
	static #pascal: RegExp = /[A-Z][a-zA-Z0-9_]*$/;
	static #capital: RegExp = /^[A-Z]/;
	static #before: RegExp = /[a-zA-Z0-9_)\]"'>?/]/;
	static #after: RegExp = /[a-zA-Z0-9_"'(<[+\-!]/;
	static #tight: RegExp = /[\s;,).]/;
	static #literal: RegExp = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/y;
	static #block: RegExp = /\/\*.*?\*\//y;
	static #signature: RegExp = /\[(?:\.\.\.|[<>!=]=?|[-+*/%&|])?\]/y;
	static #spaces: RegExp = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\*.*?\*\/)|\s+(?=[;,)])|(\s+)/g;

	static format(line: string): string {
		const indent = line.match(LineFormatter.#indent)?.[0] ?? String.empty;
		const content = line.trim();

		let result = String.empty;
		let rest = String.empty;
		let depth = 0;
		const headers: boolean[] = [];

		for (let offset = 0; offset < content.length; offset++) {
			const char = content[offset];
			const next = offset < content.length - 1 ? content[offset + 1] : String.empty;

			const verbatim = LineFormatter.#readVerbatim(content, offset);
			if (verbatim !== null) {
				result += verbatim;
				offset += verbatim.length - 1;
				continue;
			}

			if (char === "\"" || char === "'" || (char === "/" && (next === "/" || next === "*"))) {
				rest = content.substring(offset);
				if (char === "/" && result.length > 0 && result[result.length - 1] !== " ") result += " ";
				break;
			}

			if (char === "(") {
				const isHeader = LineFormatter.#keyword.test(result.trimEnd());
				if (isHeader && result[result.length - 1] !== " ") result += " ";
				headers.push(isHeader);
				result += char;
				continue;
			}

			if (char === ")") {
				result += char;
				if (headers.pop() === true && !String.isEmpty(next) && !/[\s;)]/.test(next)) result += " ";
				continue;
			}

			if (char === ",") {
				result += char;
				if (next && next !== " ") result += " ";
				continue;
			}

			if (char === "{" || char === "}") {
				const last = result[result.length - 1];
				if (last && last !== " " && !(char === "}" && last === "{")) result += " ";
				result += char;
				if (next && !LineFormatter.#tight.test(next) && !(char === "{" && next === "}")) result += " ";
				continue;
			}

			if (!LineFormatter.#operator.test(char)) {
				result += char;
				continue;
			}

			if ((char === "+" || char === "-" || char === "!" && next !== "=") && LineFormatter.#isUnary(result)) {
				if (LineFormatter.#statement.test(result)) result += " ";
				result += char;
				while (content[offset + 1] === " " || content[offset + 1] === "\t") offset++;
				continue;
			}

			const last = result[result.length - 1];
			if (char === "<" && (LineFormatter.#pascal.test(result) || LineFormatter.#capital.test(next))) {
				depth++;
				result += char;
				continue;
			}
			if (char === ">" && depth > 0) {
				depth--;
				result += char;
				continue;
			}
			if (last && last !== " " && LineFormatter.#before.test(last)) result += " ";
			result += char;
			if ((char === "<" || char === ">" || char === "!") && next === "=") {
				result += next;
				offset++;
			}
			const following = content[offset + 1];
			if (following && LineFormatter.#after.test(following)) result += " ";
		}

		const code = result.replace(LineFormatter.#spaces, (match, text: string | undefined, space: string | undefined) => {
			if (text !== undefined) return text;
			return space !== undefined ? " " : String.empty;
		});
		return indent + code + rest;
	}

	static #isUnary(result: string): boolean {
		const text = result.trimEnd();
		return !LineFormatter.#operand.test(text) || LineFormatter.#statement.test(text);
	}

	static #readVerbatim(content: string, offset: number): string | null {
		for (const pattern of [LineFormatter.#literal, LineFormatter.#block, LineFormatter.#signature]) {
			pattern.lastIndex = offset;
			const match = pattern.exec(content);
			if (match !== null) return match[0];
		}
		return null;
	}
}
//#endregion
