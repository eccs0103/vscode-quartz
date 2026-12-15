"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { SignatureService } from "../src/services/signature-service.js";
import { type Script } from "../src/services/script.js";
import { Quartz } from "./quartz.js";

//#region Signature probe
class SignatureProbe {
	static #header: string = "from \"system\" use { Random, Console };\nmain() Null {\n\twords Array<String> : [\"a\"];\n\tnumbers Array<Number> : [1];\n\ttext String : \"abc\";\n\tcount Number : 1;\n";

	static help(source: string, number: string = "latest"): string | null {
		const { script, position } = Quartz.at(`${SignatureProbe.#header}${source}\n}`, number);
		const help = SignatureService.getSignatureHelp(script, position);
		if (help === null) return null;
		const { signatures, activeSignature, activeParameter } = help;
		const signature = signatures[activeSignature ?? 0];
		const parameter = signature.parameters?.[activeParameter ?? 0]?.label;
		const label = Array.isArray(parameter) ? signature.label.slice(parameter[0], parameter[1]) : "-";
		return `${signature.label} @${label} of ${signatures.length}`;
	}
}
//#endregion

describe("SignatureService", () => {
	it.each([
		["count.power(‸", "Number.power(exponent Number) Number @exponent Number of 1"],
		["count.power(2‸)", "Number.power(exponent Number) Number @exponent Number of 1"],
		["count.wrap(‸", "Number.wrap(length Number) Number @length Number of 2"],
		["count.wrap(1, ‸", "Number.wrap(start Number, length Number) Number @length Number of 2"],
		["Random.shared().number(‸", "Random.number(maximum Number) Number @maximum Number of 3"],
		["Random.shared().number(1, ‸", "Random.number(minimum Number, maximum Number) Number @maximum Number of 3"],
		["Number.pi(‸", "Number.pi() Number @- of 1"],
		["text.slice(‸", "String.slice(start Number) String @start Number of 2"],
		["main(‸", "@Workspace.main() Null @- of 1"],
		["count.clamp(count.wrap(‸", "Number.wrap(length Number) Number @length Number of 2"],
		["count.clamp(count.wrap(1), ‸", "Number.clamp(minimum Number, maximum Number) Number @maximum Number of 1"],
		["count.clamp([1, 2], ‸", "Number.clamp(minimum Number, maximum Number) Number @maximum Number of 1"],
		["count.clamp(\"a, b\", ‸", "Number.clamp(minimum Number, maximum Number) Number @maximum Number of 1"],
		["count.clamp(1, 2, ‸", "Number.clamp(minimum Number, maximum Number) Number @- of 1"],
		["count.clamp(1 ‸", "Number.clamp(minimum Number, maximum Number) Number @minimum Number of 1"]
	])("%s shows %s", (source, expected) => {
		expect(SignatureProbe.help(source)).toBe(expected);
	});

	it.each([
		["Random.shared().item(words‸)", "Random.item(values ImmutableArray<String>) String @values ImmutableArray<String> of 4"],
		["Random.shared().item(numbers‸)", "Random.item(values ImmutableArray<Number>) Number @values ImmutableArray<Number> of 4"],
		["Random.shared().item(text‸)", "Random.item(values ImmutableArray<Character>) Character @values ImmutableArray<Character> of 4"],
		["Random.shared().item([true]‸)", "Random.item(values ImmutableArray<Boolean>) Boolean @values ImmutableArray<Boolean> of 4"],
		["String.join(\"+\", ‸", "String.join(separator String, values ImmutableArray<Boolean>) String @values ImmutableArray<Boolean> of 8"],
		["String.join(\"+\", words‸)", "String.join(separator String, values ImmutableArray<String>) String @values ImmutableArray<String> of 8"],
		["String.join('+', numbers‸)", "String.join(separator Character, values ImmutableArray<Number>) String @values ImmutableArray<Number> of 8"],
		["String.join(‸\"+\", words)", "String.join(separator String, values ImmutableArray<String>) String @separator String of 8"],
		["count.logarithm(‸", "Number.logarithm(base Number) Number @base Number of 2"],
		["count.logarithm(2‸)", "Number.logarithm(base Number) Number @base Number of 2"]
	])("%s picks the overload by argument types: %s", (source, expected) => {
		expect(SignatureProbe.help(source)).toBe(expected);
	});

	it.each([
		["count.power(2)‸", null],
		["‸count.power(2)", null],
		["missing(‸", null],
		["text.missing(‸", null],
		["// count.power(‸", null],
		["/* count.power(‸ */", null],
		["if (true) { count.power(1 } ‸", null],
		["x : [count.power(2), ‸", null],
		["x : (1 + ‸", null]
	])("%s shows nothing", (source, expected) => {
		expect(SignatureProbe.help(source)).toBe(expected);
	});

	it("shows hints inside the braces of a text", () => {
		expect(SignatureProbe.help("x : \"{count.power(‸\";")).toBe("Number.power(exponent Number) Number @exponent Number of 1");
	});

	it("shows workspace functions before 0.8.0", () => {
		expect(SignatureProbe.help("write(‸", "0.7.0")).toBe("@Workspace.write(arg_1 Any) Null @arg_1 Any of 1");
	});

	it.each(Quartz.versions)("%s gives a hint or nothing at every offset, never an error", (number) => {
		const text = "main(a Number) Null {\n\tx Array<Number?> : [1, 2];\n\tif (a >= 1 and !(a = 2) or a != 3) { y : \"v{a + 1}\".length(); }\n\tfor (i Number in x) write(x[i], f(1, \"(\"), [2, 3]);\n}\n";
		const script = Quartz.open(text, number);
		const { document } = script;
		expect(() => Array.from({ length: text.length + 1 }, (item, offset) => SignatureService.getSignatureHelp(script, document.positionAt(offset)))).not.toThrow();
	});
});

describe("SignatureService spacing (decision 0007)", () => {
	const fixtures: [string, string][] = [
		["0.9.0", "from \"system\" use { Random };\nmain(a Number, words Array<String>) Null {\n\tw : Random.shared().item(words).length() + a.power(a.round(2) + [1, 2].length());\n\ts : String.join(\"+\", words);\n}"],
		["0.7.0", "main(a Number) Null {\n\twrite(a + pi);\n\tx : range(1, read(\"a\").length());\n}"]
	];

	describe.each(fixtures)("%s", (number, fixture) => {
		it.each(Quartz.separators)("gives the same hint after every token with the separator %j", (separator) => {
			const [base, starts] = Quartz.respace(fixture, " ", number);
			const [variant, offsets] = Quartz.respace(fixture, separator, number);
			const original = Quartz.open(base, number);
			const spaced = Quartz.open(variant, number);
			const ends = (script: Script, list: number[]) => list.map((offset, index) => JSON.stringify(SignatureService.getSignatureHelp(script, script.document.positionAt(offset + script.tokens[index].value.length))));
			expect(ends(spaced, offsets)).toEqual(ends(original, starts));
		});
	});
});
