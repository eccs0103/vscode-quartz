"use strict";

import "adaptive-extender/core";

//#region Place
export enum Place {
	code = "Code",
	string = "String",
	comment = "Comment",
	block = "Block"
}
//#endregion

//#region Source scan
export class SourceScan {
	#place: Place = Place.code;
	#code: string = String.empty;
	#skeleton: string = String.empty;
	#frozen: Set<number> = new Set();

	constructor(text: string) {
		let place: Place = Place.code;
		let quote = String.empty;
		let line = 0;
		const frozen = this.#frozen;
		const code: string[] = [];
		const skeleton: string[] = [];
		for (let offset = 0; offset < text.length; offset++) {
			const char = text[offset];
			const next = text[offset + 1];
			if (char === "\n") {
				line++;
				if (place !== Place.block) place = Place.code;
				if (place === Place.block) frozen.add(line);
				code.push(char);
				skeleton.push(char);
				continue;
			}
			switch (place) {
			case Place.code: {
				if (char === "/" && (next === "/" || next === "*")) {
					place = next === "/" ? Place.comment : Place.block;
					offset++;
					code.push("  ");
					skeleton.push("  ");
					continue;
				}
				if (char === "\"" || char === "'") {
					place = Place.string;
					quote = char;
				}
				code.push(char);
				skeleton.push(char);
				continue;
			}
			case Place.string: {
				code.push(char);
				if (char === "\\" && next !== undefined && next !== "\r" && next !== "\n") {
					offset++;
					code.push(next);
					skeleton.push("  ");
					continue;
				}
				if (char === quote) place = Place.code;
				skeleton.push(char === quote ? char : " ");
				continue;
			}
			default: {
				const blank = char === "\r" ? char : " ";
				code.push(blank);
				skeleton.push(blank);
				if (place !== Place.block || char !== "*" || next !== "/") continue;
				place = Place.code;
				offset++;
				code.push(" ");
				skeleton.push(" ");
				continue;
			}
			}
		}
		this.#place = place;
		this.#code = code.join(String.empty);
		this.#skeleton = skeleton.join(String.empty);
	}

	get place(): Place { return this.#place; }
	get isComment(): boolean {
		const place = this.#place;
		return place === Place.comment || place === Place.block;
	}
	get code(): string { return this.#code; }
	get skeleton(): string { return this.#skeleton; }

	isFrozen(line: number): boolean {
		return this.#frozen.has(line);
	}
}
//#endregion
