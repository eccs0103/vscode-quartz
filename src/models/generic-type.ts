"use strict";

import "adaptive-extender/core";

//#region Generic type
export class GenericType {
	static #nullable: string = "Nullable";

	#base: string;
	#inner: string[];

	constructor(base: string, inner: string[]) {
		this.#base = base;
		this.#inner = inner;
	}

	get base(): string { return this.#base; }
	get inner(): string[] { return this.#inner; }

	get isNullable(): boolean { return this.#base === GenericType.#nullable && this.#inner.length === 1; }

	static parse(text: string): GenericType {
		const index = text.indexOf("<");
		if (index === -1) return new GenericType(text, []);
		const parts = [String.empty];
		let depth = 0;
		for (const char of text.slice(index + 1, text.lastIndexOf(">"))) {
			if (char === "," && depth === 0) {
				parts.push(String.empty);
				continue;
			}
			if (char === "<") depth++;
			if (char === ">") depth--;
			parts[parts.length - 1] += char;
		}
		return new GenericType(text.slice(0, index), parts.map(part => part.trim()).filter(part => !String.isEmpty(part)));
	}

	static toNullable(type: string): string {
		return `${GenericType.#nullable}<${type}>`;
	}
}
//#endregion

//#region Substitution
export class Substitution {
	static #word: RegExp = /\b[A-Za-z_]\w*\b/g;

	#types: Map<string, string>;

	constructor(generics: readonly string[], types: readonly string[]) {
		this.#types = new Map(generics.map((generic, index) => [generic, types[index] ?? generic]));
	}

	apply(type: string): string {
		const types = this.#types;
		return type.replace(Substitution.#word, word => types.get(word) ?? word);
	}
}
//#endregion
