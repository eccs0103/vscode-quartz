"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { FoldingService } from "../src/view/folding-service.js";
import { Quartz } from "./quartz.js";

//#region Folding probe
class FoldingProbe {
	static ranges(text: string, number: string = "0.9.0"): string[] {
		return FoldingService.getRanges(Quartz.open(text, number)).map(({ startLine, endLine, kind }) => `${startLine}-${endLine}${kind !== undefined ? ` ${kind}` : String.empty}`);
	}
}
//#endregion

describe("FoldingService blocks", () => {
	it("folds a block over lines", () => {
		expect(FoldingProbe.ranges("main() Null {\n\tx;\n}")).toEqual(["0-2"]);
	});

	it("never folds a block on one line", () => {
		expect(FoldingProbe.ranges("main() Null { x; }")).toEqual([]);
	});

	it("folds nested blocks", () => {
		expect(FoldingProbe.ranges("main() Null {\n\tif (a) {\n\t\tx;\n\t}\n}")).toEqual(["0-4", "1-3"]);
	});

	it("keeps } else { as two blocks", () => {
		expect(FoldingProbe.ranges("main() Null {\n\tif (a) {\n\t\tx;\n\t} else {\n\t\ty;\n\t}\n}")).toEqual(["0-6", "1-2", "3-5"]);
	});

	it("keeps nested blocks on one line from breaking the outer one", () => {
		expect(FoldingProbe.ranges("main() Null {\n\t{ { } }\n\tx;\n}")).toEqual(["0-3"]);
	});

	it("ignores braces in texts, characters and comments", () => {
		expect(FoldingProbe.ranges("main() Null {\n\tx : \"{\";\n\ty : '{';\n\t// {\n}")).toEqual(["0-4"]);
	});

	it("ignores an unmatched brace", () => {
		expect(FoldingProbe.ranges("}\nmain() Null {\n\tx;\n}\n{")).toEqual(["1-3"]);
	});

	it("folds code in a hole spread over lines like a block", () => {
		expect(FoldingProbe.ranges("main() Null {\n\tx : \"{f()}\";\n}")).toEqual(["0-2"]);
	});
});

describe("FoldingService regions", () => {
	it("folds regions and nested regions", () => {
		expect(FoldingProbe.ranges("//#region A\n// #region B\nx;\n//#endregion\n//  #endregion")).toEqual(["0-4 region", "1-3 region"]);
	});

	it("ignores an unmatched region marker", () => {
		expect(FoldingProbe.ranges("//#endregion\n//#region A\nx;")).toEqual([]);
	});

	it("needs the whole marker word", () => {
		expect(FoldingProbe.ranges("//#regions\nx;\n//#endregions")).toEqual([]);
	});

	it.each([["\r\n", "CRLF"], ["\r", "CR"]])("counts lines the editor's way with %s line ends (%s)", (end) => {
		expect(FoldingProbe.ranges(["//#region A", "main() Null {", "\tx;", "}", "//#endregion"].join(end))).toEqual(["0-4 region", "1-3"]);
	});

	it("sorts regions and blocks by their first line", () => {
		expect(FoldingProbe.ranges("main() Null {\n\t//#region A\n\tx;\n\t//#endregion\n}")).toEqual(["0-4", "1-3 region"]);
	});
});
