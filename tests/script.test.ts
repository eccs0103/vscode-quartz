"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { GenericType } from "../src/models/generic-type.js";
import { Span } from "../src/models/span.js";
import { Quartz } from "./quartz.js";

describe("Script", () => {
	const text = "ab  c // note\n\"x\"";
	const script = Quartz.open(text, "0.9.0");

	it("keeps comments apart from code tokens", () => {
		expect([script.tokens.map(({ value }) => value), script.comments.map(({ value }) => value)]).toEqual([["ab", "c", "\"", "x", "\""], ["// note"]]);
	});

	it.each([[0, 0], [1, 0], [2, null], [3, null], [4, 1], [5, null], [14, 2], [15, 3], [16, 4], [17, null], [99, null], [-1, null]])("the token at offset %i is %s", (offset, expected) => {
		expect(script.indexAt(offset)).toBe(expected);
	});

	it.each([[0, 0], [1, 1], [2, 1], [4, 1], [5, 2], [99, 5]])("before offset %i there are %i tokens", (offset, count) => {
		expect(script.tokensBefore(offset).length).toBe(count);
	});

	it.each([[5, false], [7, true], [13, true], [14, false]])("offset %i is in a comment: %s", (offset, expected) => {
		expect(script.isComment(offset)).toBe(expected);
	});

	it("gives its text, document, version and issues", () => {
		expect([script.text, script.document.getText(), script.version.hasHoles, script.issues]).toEqual([text, text, true, []]);
	});

	it("knows a header by its file name", () => {
		expect([Quartz.open("a", "latest", "file:///global.header.qrz").isHeader, script.isHeader]).toEqual([true, false]);
	});

	it("caches members by type name, unknown ones too", () => {
		const first = script.findMembers(new GenericType("Number"));
		expect([script.findMembers(new GenericType("Number")) === first, script.findMembers(new GenericType("Missing")), script.findMembers(new GenericType("Missing"))]).toEqual([true, null, null]);
	});

	it("turns a span into a range across lines", () => {
		expect(script.toRange(new Span(3, 15))).toEqual({ start: { line: 0, character: 3 }, end: { line: 1, character: 1 } });
	});

	it("is empty on an empty document", () => {
		const empty = Quartz.open(String.empty);
		expect([empty.tokens, empty.indexAt(0), empty.tokensBefore(0), empty.isComment(0)]).toEqual([[], null, [], false]);
	});
});
