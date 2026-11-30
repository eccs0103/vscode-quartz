"use strict";

import "adaptive-extender/core";

//#region Language version
export class LanguageVersion {
	static #basic: ReadonlySet<string> = new Set(["true", "false", "null", "if", "else", "while", "for", "in", "continue", "break", "return"]);
	static #modular: ReadonlySet<string> = new Set(["from", "use"]);

	#modules: ReadonlyMap<string, readonly string[]>;

	constructor(modules: ReadonlyMap<string, readonly string[]> = new Map()) {
		this.#modules = modules;
	}

	get hasModules(): boolean { return this.#modules.size > 0; }
	get modules(): Iterable<string> { return this.#modules.keys(); }

	findTypes(module: string): readonly string[] | null {
		return this.#modules.get(module) ?? null;
	}

	findModule(type: string): string | null {
		for (const [module, types] of this.#modules) {
			if (types.includes(type)) return module;
		}
		return null;
	}

	isKeyword(word: string): boolean {
		if (LanguageVersion.#basic.has(word)) return true;
		return this.hasModules && LanguageVersion.#modular.has(word);
	}
}
//#endregion
