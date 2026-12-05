"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { SymbolService } from "../src/services/symbol-service.js";
import { Quartz } from "./quartz.js";

describe("SymbolService", () => {
	it("loads the newest headers for latest", () => {
		const service = new SymbolService();
		const isKnown = service.load(Quartz.headers, "latest");
		const { version } = service.open(Quartz.document(String.empty));
		expect([isKnown, version.hasHoles, version.isKeyword("and")]).toEqual([true, true, true]);
	});

	it.each(Quartz.versions)("loads %s exactly", (number) => {
		const service = new SymbolService();
		expect(service.load(Quartz.headers, number)).toBe(true);
	});

	it.each([["0.7.0", false], ["0.8.0", true]])("%s has modules: %s", (number, expected) => {
		const service = new SymbolService();
		service.load(Quartz.headers, number);
		expect(service.open(Quartz.document(String.empty)).version.hasModules).toBe(expected);
	});

	it.each(["9.9.9", "", "0.8"])("falls back to the newest headers for %j and says so", (number) => {
		const service = new SymbolService();
		const isKnown = service.load(Quartz.headers, number);
		expect([isKnown, service.open(Quartz.document(String.empty)).version.hasHoles]).toEqual([false, true]);
	});

	it("keeps one script per document until it is opened again", () => {
		const service = Quartz.service();
		const document = Quartz.document("a");
		const other = Quartz.document("a");
		const first = service.open(document);
		expect([service.find(document) === first, service.find(other)]).toEqual([true, null]);
		const second = service.open(document);
		expect([service.find(document) === second, second === first]).toEqual([true, false]);
	});

	it("opens scripts with the version loaded last", () => {
		const service = new SymbolService();
		service.load(Quartz.headers, "0.9.0");
		const document = Quartz.document("a and b");
		const recent = service.open(document);
		service.load(Quartz.headers, "0.7.0");
		const old = service.open(document);
		expect([recent.tokens.map(({ type }) => type), old.tokens.map(({ type }) => type)]).toEqual([["Identifier", "Keyword", "Identifier"], ["Identifier", "Identifier", "Identifier"]]);
	});
});
