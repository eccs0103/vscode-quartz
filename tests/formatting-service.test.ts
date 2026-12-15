"use strict";

import "adaptive-extender/node";
import { describe, it, expect } from "vitest";
import { FormattingService } from "../src/view/formatting-service.js";
import { Quartz } from "./quartz.js";

//#region Formatting probe
class FormattingProbe {
	static format(text: string, number: string = "0.9.0"): string {
		const [edit] = FormattingService.getEdits(Quartz.open(text, number));
		return edit === undefined ? text : edit.newText;
	}
}
//#endregion

describe("FormattingService indentation", () => {
	it("indents blocks with tabs", () => {
		expect(FormattingProbe.format("main() Null {\nx;\nif (a) {\ny;\n}\n}")).toBe("main() Null {\n\tx;\n\tif (a) {\n\t\ty;\n\t}\n}");
	});

	it("re-indents wrong indentation", () => {
		expect(FormattingProbe.format("    main() Null {\n          x;\n  }")).toBe("main() Null {\n\tx;\n}");
	});

	it("indents } else { at the level of its if", () => {
		expect(FormattingProbe.format("main() Null {\nif (a) {\nx;\n} else {\ny;\n}\n}")).toBe("main() Null {\n\tif (a) {\n\t\tx;\n\t} else {\n\t\ty;\n\t}\n}");
	});

	it("indents the lines of an array literal", () => {
		expect(FormattingProbe.format("main() Null {\nx : [\n1,\n2\n];\n}")).toBe("main() Null {\n\tx : [\n\t\t1,\n\t\t2\n\t];\n}");
	});

	it("keeps empty lines empty", () => {
		expect(FormattingProbe.format("main() Null {\n\n\t\nx;\n}")).toBe("main() Null {\n\n\n\tx;\n}");
	});

	it("never indents below zero on extra closing braces", () => {
		expect(FormattingProbe.format("}\n}\nx;")).toBe("}\n}\nx;");
	});

	it("ignores braces in texts and comments for indentation", () => {
		expect(FormattingProbe.format("main() Null {\nx : \"{\";\n// {\ny;\n}")).toBe("main() Null {\n\tx : \"{\";\n\t// {\n\ty;\n}");
	});
});

describe("FormattingService spacing", () => {
	it.each([
		["x:1+2*3-4/5%6;", "x : 1 + 2 * 3 - 4 / 5 % 6;"],
		["x  :  1  +  2 ;", "x : 1 + 2;"],
		["x:a=b;", "x : a = b;"],
		["x:a!=b;", "x : a != b;"],
		["x:a<=b;", "x : a <= b;"],
		["x:a>=b;", "x : a >= b;"],
		["x:a<b;", "x : a < b;"],
		["x:a>b;", "x : a > b;"],
		["x:a and b or c;", "x : a and b or c;"],
		["x:-1;", "x : -1;"],
		["x:- 1;", "x : -1;"],
		["x:a- -1;", "x : a - -1;"],
		["x:!a;", "x : !a;"],
		["x:! a;", "x : !a;"],
		["x:a*-b;", "x : a * -b;"],
		["return -1;", "return -1;"],
		["return-1;", "return -1;"],
		["f( a ,b );", "f(a, b);"],
		["f (a);", "f (a);"],
		["a . b ( ) ;", "a . b ();"],
		["x Array<Number>;", "x Array<Number>;"],
		["x Array < Number >;", "x Array<Number>;"],
		["x Map<String,Array<Number?>>;", "x Map<String, Array<Number?>>;"],
		["x Number?:null;", "x Number? : null;"],
		["if(a){x;}", "if (a) { x; }"],
		["while(a){}", "while (a) {}"],
		["for(x Number in a){}", "for (x Number in a) {}"],
		["else{x;}", "else { x; }"],
		["x : a[ 0 ];", "x : a[0];"],
		["x : [1,2];", "x : [1, 2];"]
	])("formats %j as %j", (line, expected) => {
		expect(FormattingProbe.format(line)).toBe(expected);
	});
});

describe("FormattingService keeps what is written", () => {
	it.each([
		["x:\"a  +  b\";", "x : \"a  +  b\";"],
		["x:\"{ a+b }\";", "x : \"{ a+b }\";"],
		["x:'+';", "x : '+';"],
		["x:1;// a  +  b", "x : 1; // a  +  b"],
		["x:1;/* a  +  b */y:2;", "x : 1;/* a  +  b */y : 2;"],
		["[+](other Number) Number;", "[+](other Number) Number;"],
		["[...]() Sequence<Number>;", "[...]() Sequence<Number>;"],
		["[]( index Number ) Number;", "[](index Number) Number;"]
	])("formats %j as %j", (line, expected) => {
		expect(FormattingProbe.format(line)).toBe(expected);
	});

	it("leaves the lines inside a block comment as they are", () => {
		const text = "/*\n   a  +  b\n      c\n*/\nx:1;";
		expect(FormattingProbe.format(text)).toBe("/*\n   a  +  b\n      c\n*/\nx : 1;");
	});

	it("keeps CRLF line ends", () => {
		expect(FormattingProbe.format("main() Null {\r\nx:1;\r\n}")).toBe("main() Null {\r\n\tx : 1;\r\n}");
	});

	it("keeps lone CR lines apart", () => {
		expect(FormattingProbe.format("main() Null {\rx:1;\r}")).toBe("main() Null {\n\tx : 1;\n}");
	});

	it("gives no edit for formatted code", () => {
		expect(FormattingService.getEdits(Quartz.open("main() Null {\n\tx : 1 + 2;\n}"))).toEqual([]);
	});

	it("spaces Unicode names before 0.9.0 like any name", () => {
		expect(FormattingProbe.format("x:café-1;", "0.8.1")).toBe("x : café - 1;");
	});
});

describe("FormattingService stability", () => {
	it.each(Quartz.versions)("%s gives the same text when formatting twice", (number) => {
		const text = "from \"system\" use{Math,Random};\nmain(a Number)Null{\nx Array<Number?>:[1,2];\nif(a>=1 and!(a=2)or a!=3){y:\"v{a+1}\".length()*-Math.pi();}else{z:'a';}\nfor(i Number in Iterator.range(3))Console.write(x[i]);// done\n}\n";
		const once = FormattingProbe.format(text, number);
		expect(FormattingProbe.format(once, number)).toBe(once);
	});
});

describe("FormattingService templates and comparisons", () => {
	it.each([
		["x:count<limit;", "x : count < limit;"],
		["x:count < limit;", "x : count < limit;"],
		["x:a>b and c<d;", "x : a > b and c < d;"],
		["x Array <Number> : [];", "x Array<Number> : [];"],
		["x Map < String , Array < Number ? > > ;", "x Map<String, Array<Number?>>;"],
		["x : ( a ) ;", "x : (a);"],
		["x : [ ];", "x : [];"],
		["f ( );", "f ();"],
		["main()Null;", "main() Null;"],
		["f(x Number)Number;", "f(x Number) Number;"],
		["f(g(a))Null;", "f(g(a)) Null;"],
		["x : (a)and b;", "x : (a) and b;"],
		["x : f(a).b;", "x : f(a).b;"],
		["x : f(a);", "x : f(a);"],
		["x : (f(a));", "x : (f(a));"]
	])("formats %j as %j", (line, expected) => {
		expect(FormattingProbe.format(line)).toBe(expected);
	});
});
