"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { type ImportDefinition } from "../src/models/import-definition.js";
import { Quartz } from "./quartz.js";

//#region Import probe
class ImportProbe {
	static first(text: string): ImportDefinition {
		const [definition] = Quartz.open(text, "0.9.0").table.imports;
		if (definition === undefined) throw new ReferenceError("Import is missing");
		return definition;
	}

	static issues(text: string): string[] {
		return ImportProbe.first(text).check(Quartz.version("0.9.0")).map(({ message }) => message);
	}
}
//#endregion

describe("ImportDefinition", () => {
	it("reads a complete import", () => {
		const text = "from \"system\" use { Math, Random };";
		const definition = ImportProbe.first(text);
		expect([definition.module, definition.members.map(({ value }) => value), definition.isComplete, definition.start, definition.end, definition.imports("Math"), definition.imports("Console")]).toEqual(["system", ["Math", "Random"], true, 0, text.length, true, false]);
	});

	it.each([
		["from", "Expected module name"],
		["from system", "Expected module name"],
		["from \"\"", "Expected module name"],
		["from \"system\"", "Expected use"],
		["from \"system\" use", "Expected {"],
		["from \"system\" use {", "Expected type name"],
		["from \"system\" use { Math", "Expected }"],
		["from \"system\" use { Math,", "Expected type name"],
		["from \"system\" use { Math }", "Expected ;"],
		["from \"system\" use { Math() }", "Expected }"]
	])("an unfinished %j says %j", (text, message) => {
		expect(ImportProbe.issues(text)[0]).toBe(message);
	});

	it("marks the last character it read", () => {
		const text = "from \"system\" use";
		const [issue] = ImportProbe.first(text).check(Quartz.version("0.9.0"));
		expect([issue.span.start, issue.span.end]).toEqual([text.length - 1, text.length]);
	});

	it("reports an unknown module at its name", () => {
		const text = "from \"files\" use { Reader };";
		const [issue] = ImportProbe.first(text).check(Quartz.version("0.9.0"));
		expect([issue.message, text.slice(issue.span.start, issue.span.end)]).toEqual(["Module \"files\" not found", "files"]);
	});

	it("reports each unknown type at its name", () => {
		const text = "from \"system\" use { Console, Clock, Random, Timer };";
		const issues = ImportProbe.first(text).check(Quartz.version("0.9.0"));
		expect(issues.map(({ message, span }) => [message, text.slice(span.start, span.end)])).toEqual([["Type \"Clock\" not found in module \"system\"", "Clock"], ["Type \"Timer\" not found in module \"system\"", "Timer"]]);
	});

	it.each([
		["sys\\tem", "sys\tem"],
		["sys\\nem", "sys\nem"],
		["sys\\rem", "sys\rem"],
		["sys\\0em", "sys\0em"],
		["sys\\\\tem", "sys\\tem"],
		["sys\\\"tem", "sys\"tem"],
		["sys\\'tem", "sys'tem"],
		["sys\\{tem\\}", "sys{tem}"],
		["system", "system"]
	])("reads the escapes of the module %j", (source, expected) => {
		expect(ImportProbe.first(`from "${source}" use { Math };`).module).toBe(expected);
	});

	it("rejects an import below the code", () => {
		const text = "main() Null { }\nfrom \"system\" use { Console };";
		const definitions = Quartz.open(text, "0.9.0").table.imports;
		expect(definitions.map(definition => definition.check(Quartz.version("0.9.0")).map(({ message }) => message))).toEqual([["An import must be at the top of the file"]]);
	});
});
