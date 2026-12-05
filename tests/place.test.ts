"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { Place, PlaceKind } from "../src/models/place.js";

describe("Place", () => {
	it.each([
		[Place.none, PlaceKind.none, []],
		[Place.from, PlaceKind.none, ["from"]],
		[Place.module, PlaceKind.module, []],
		[Place.use, PlaceKind.none, ["use"]],
		[Place.import, PlaceKind.import, []],
		[Place.type, PlaceKind.type, []],
		[Place.name, PlaceKind.type, ["to", "as", "is"]],
		[Place.in, PlaceKind.none, ["in"]],
		[Place.value, PlaceKind.value, ["true", "false", "null", "nan", "infinity", "this"]],
		[Place.statement, PlaceKind.value, ["true", "false", "null", "nan", "infinity", "this", "if", "while", "for", "return"]],
		[Place.loop, PlaceKind.value, ["true", "false", "null", "nan", "infinity", "this", "if", "while", "for", "return", "break", "continue"]],
		[Place.after, PlaceKind.none, ["to", "as", "is", "and", "or"]],
		[Place.member, PlaceKind.member, []]
	])("place %# has its kind and words", (place, kind, keywords) => {
		expect([place.kind, place.keywords]).toEqual([kind, keywords]);
	});

	it("adds words without changing the original", () => {
		const place = Place.statement.with("else");
		expect([place.kind, place.keywords.at(-1), Place.statement.keywords.includes("else")]).toEqual([PlaceKind.value, "else", false]);
	});

	it("lists the conversion words", () => {
		expect(Place.conversions).toEqual(["to", "as", "is"]);
	});
});
