"use strict";

import "adaptive-extender/core";

//#region Place
export enum PlaceKind {
	none = "None",
	module = "Module",
	import = "Import",
	type = "Type",
	value = "Value",
	member = "Member"
}

export class Place {
	static #conversions: readonly string[] = ["to", "as", "is"];
	static #none: Place = new Place(PlaceKind.none);
	static #from: Place = new Place(PlaceKind.none, ["from"]);
	static #module: Place = new Place(PlaceKind.module);
	static #use: Place = new Place(PlaceKind.none, ["use"]);
	static #import: Place = new Place(PlaceKind.import);
	static #type: Place = new Place(PlaceKind.type);
	static #name: Place = new Place(PlaceKind.type, Place.#conversions);
	static #in: Place = new Place(PlaceKind.none, ["in"]);
	static #value: Place = new Place(PlaceKind.value, ["true", "false", "null", "nan", "infinity", "this"]);
	static #statement: Place = Place.#value.with("if", "while", "for", "return");
	static #loop: Place = Place.#statement.with("break", "continue");
	static #after: Place = new Place(PlaceKind.none, [...Place.#conversions, "and", "or"]);
	static #member: Place = new Place(PlaceKind.member);

	#kind: PlaceKind;
	#keywords: readonly string[];

	constructor(kind: PlaceKind, keywords: readonly string[] = []) {
		this.#kind = kind;
		this.#keywords = keywords;
	}

	static get conversions(): readonly string[] { return Place.#conversions; }
	static get none(): Place { return Place.#none; }
	static get from(): Place { return Place.#from; }
	static get module(): Place { return Place.#module; }
	static get use(): Place { return Place.#use; }
	static get import(): Place { return Place.#import; }
	static get type(): Place { return Place.#type; }
	static get name(): Place { return Place.#name; }
	static get in(): Place { return Place.#in; }
	static get value(): Place { return Place.#value; }
	static get statement(): Place { return Place.#statement; }
	static get loop(): Place { return Place.#loop; }
	static get after(): Place { return Place.#after; }
	static get member(): Place { return Place.#member; }

	get kind(): PlaceKind { return this.#kind; }
	get keywords(): readonly string[] { return this.#keywords; }

	with(...keywords: readonly string[]): Place {
		return new Place(this.#kind, [...this.#keywords, ...keywords]);
	}
}
//#endregion
