"use strict";

import "adaptive-extender/node";
import FileSystem from "node:fs";
import Path from "node:path";
import { describe, it, expect } from "vitest";
import { HeaderParser } from "../src/services/header-parser.js";
import { Quartz } from "./quartz.js";

//#region Header files
class HeaderFiles {
	static list(): string[][] {
		const root = Quartz.headers.toPath();
		return Quartz.versions.flatMap(number => FileSystem.readdirSync(Path.join(root, number)).map(file => [number, file]));
	}

	static read(number: string, file: string): string {
		return FileSystem.readFileSync(Path.join(Quartz.headers.toPath(), number, file), "utf8");
	}
}
//#endregion

describe("HeaderParser on the real headers", () => {
	it.each(HeaderFiles.list())("%s/%s parses one type per declaration, with every member", (number, file) => {
		const text = HeaderFiles.read(number, file);
		const definitions = new HeaderParser(text).parse();
		const declarations = text.split("\n").filter(line => /^\S.*\{\s*$/.test(line)).length;
		const members = text.split("\n").filter(line => /^\t\S.*;\s*$/.test(line)).length;
		const parsed = definitions.reduce((sum, { members: set }) => sum + set.methods.length + set.fields.length, 0);
		expect([definitions.length, parsed]).toEqual([declarations, members]);
	});

	it.each(HeaderFiles.list())("%s/%s formats every member back as written", (number, file) => {
		const text = HeaderFiles.read(number, file);
		const lines = text.split("\n").filter(line => /^\t\S.*;\s*$/.test(line)).map(line => line.trim().slice(0, -1).replaceAll(/(\w+)\?/g, "Nullable<$1>"));
		const formatted = new HeaderParser(text).parse().flatMap(({ members }) => [...members.methods.map(method => method.format(null)), ...members.fields.map(field => field.format())]);
		expect(formatted.toSorted()).toEqual(lines.toSorted());
	});
});

describe("HeaderParser shapes", () => {
	it("reads generics and the parent", () => {
		const [definition] = new HeaderParser("Map<Key, Value> from Collection<Pair<Key, Value>> {\n}").parse();
		expect([definition.name, definition.generics, `${definition.parent}`]).toEqual(["Map", ["Key", "Value"], "Collection<Pair<Key, Value>>"]);
	});

	it("reads a type without a parent", () => {
		const [definition] = new HeaderParser("Any {\n}").parse();
		expect([definition.parent, definition.generics]).toEqual([null, []]);
	});

	it.each([
		["[+]() T;", "[+]() T"],
		["[+](other T) T;", "[+](other T) T"],
		["[!=](other T) Boolean;", "[!=](other T) Boolean"],
		["[](index Number) T;", "[](index Number) T"],
		["[...]() Sequence<T>;", "[...]() Sequence<T>"],
		["read(message String?) String?;", "read(message Nullable<String>) Nullable<String>"],
		["write() Null;", "write() Null"]
	])("reads the method %j", (line, expected) => {
		const [definition] = new HeaderParser(`T from Any {\n\t${line}\n}`).parse();
		expect(definition.members.methods.map(method => method.format(null))).toEqual([expected]);
	});

	it("reads fields", () => {
		const [definition] = new HeaderParser("T from Any {\n\tpi Number;\n\tlist Array<Number?>;\n}").parse();
		expect(definition.members.fields.map(field => field.format())).toEqual(["pi Number", "list Array<Nullable<Number>>"]);
	});

	it("skips comments", () => {
		const definitions = new HeaderParser("// A note\nT from Any {\n\t/* hidden() Null; */\n\tshown() Null; // tail\n}").parse();
		expect(definitions.map(({ name, members }) => [name, members.methods.map(({ name: method }) => method)])).toEqual([["T", ["shown"]]]);
	});

	it("reads several types", () => {
		expect(new HeaderParser("A {\n}\nB from A {\n\tf() Null;\n}\nC from B {\n}").parse().map(({ name, parent }) => `${name} ${parent}`)).toEqual(["A null", "B A", "C B"]);
	});

	it.each([
		"",
		"T",
		"T from",
		"T from Any {",
		"T from Any {\n\tf(",
		"T from Any {\n\tf(value",
		"T<",
		"{ }",
		"; ; ;",
		"T from Any {\n\t[+\n}"
	])("survives the malformed header %j", (text) => {
		expect(() => new HeaderParser(text).parse()).not.toThrow();
	});
});
