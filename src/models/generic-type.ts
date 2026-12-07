"use strict";

import "adaptive-extender/core";

//#region Generic type
export class GenericType {
	static #nullable: string = "Nullable";
	static #operation: string = "Function";
	static #any: string = "Any";
	static #array: string = "Array";

	#base: string;
	#inner: readonly GenericType[];

	constructor(base: string, inner: readonly GenericType[] = []) {
		this.#base = base;
		this.#inner = inner;
	}

	static get operation(): GenericType { return new GenericType(GenericType.#operation); }
	static get nullable(): string { return GenericType.#nullable; }

	static array(items: readonly GenericType[]): GenericType {
		const [first] = items;
		const isUniform = first !== undefined && items.every(item => `${item}` === `${first}`);
		return new GenericType(GenericType.#array, [isUniform ? first : new GenericType(GenericType.#any)]);
	}

	get base(): string { return this.#base; }
	get inner(): readonly GenericType[] { return this.#inner; }

	get content(): GenericType {
		const inner = this.#inner;
		return this.#base === GenericType.#nullable && inner.length === 1 ? inner[0].content : this;
	}

	get isOperation(): boolean { return this.content.base === GenericType.#operation; }
	get isNullable(): boolean { return this.#base === GenericType.#nullable; }

	toNullable(): GenericType {
		return new GenericType(GenericType.#nullable, [this]);
	}

	toString(): string {
		const base = this.#base;
		const inner = this.#inner;
		return inner.length > 0 ? `${base}<${inner.join(", ")}>` : base;
	}
}
//#endregion

//#region Substitution
export class Substitution {
	#generics: readonly string[];
	#types: readonly GenericType[];

	constructor(generics: readonly string[], types: readonly GenericType[]) {
		this.#generics = generics;
		this.#types = types;
	}

	apply({ base, inner }: GenericType): GenericType {
		return this.#types[this.#generics.indexOf(base)] ?? new GenericType(base, inner.map(type => this.apply(type)));
	}
}
//#endregion
