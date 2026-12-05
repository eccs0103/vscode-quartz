"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { Issue, Span } from "../src/models/span.js";

describe("Span", () => {
	it("contains both of its ends", () => {
		const span = new Span(2, 5);
		expect([1, 2, 3, 5, 6].map(offset => span.contains(offset))).toEqual([false, true, true, true, false]);
	});

	it("covers its start but not its end", () => {
		const span = new Span(2, 5);
		expect([1, 2, 4, 5].map(offset => span.covers(offset))).toEqual([false, true, true, false]);
	});

	it("covers nothing when empty, but contains its point", () => {
		const span = new Span(3, 3);
		expect([span.covers(3), span.contains(3), span.contains(2), span.contains(4)]).toEqual([false, true, false, false]);
	});

	it("reaches any offset with an infinite end", () => {
		const span = new Span(0, Infinity);
		expect([span.contains(0), span.contains(Number.MAX_SAFE_INTEGER), span.contains(-1)]).toEqual([true, true, false]);
	});

	it("stretches its end only", () => {
		const span = new Span(1, 2);
		span.stretch(9);
		expect([span.start, span.end]).toEqual([1, 9]);
	});
});

describe("Issue", () => {
	it("keeps its message and span", () => {
		const span = new Span(4, 7);
		const issue = new Issue("Unexpected character '#'", span);
		expect([issue.message, issue.span]).toEqual(["Unexpected character '#'", span]);
	});
});
