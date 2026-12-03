"use strict";

import "adaptive-extender/core";
import { ImportDefinition } from "../models/import-definition.js";
import { LanguageVersion } from "../models/language-version.js";
import { Place } from "../models/place.js";
import { Span } from "../models/span.js";
import { FunctionDefinition, VariableDefinition } from "../models/symbol-definitions.js";
import { ScriptTable } from "../models/symbol-table.js";
import { type Token, TokenType } from "../models/token.js";
import { BackwardReader, DeclarationReader } from "./token-reader.js";

//#region Document parser
class PlaceReader extends BackwardReader {
	get isGeneric(): boolean { return this.findGeneric() !== null; }

	get type(): Place {
		if (this.isGeneric) return this.isAt("<") || this.isAt(",") ? Place.type : Place.none;
		if (this.peek()?.type !== TokenType.identifier) return Place.none;
		const previous = this.peek(-1);
		return previous?.type === TokenType.identifier ? Place.none : Place.type;
	}

	get value(): Place {
		const token = this.peek();
		if (token === null) return Place.none;
		const { type, value } = token;
		if (this.findGeneric()?.isType === true) return value === "<" || value === "," ? Place.type : Place.none;
		if (value === ">" && this.findTemplate()?.isType === true) return Place.none;
		if (value === ".") return Place.member;
		if (type === TokenType.hole && value === "{") return Place.value;
		if (LanguageVersion.typeOf(token) !== null) return Place.after;
		if (type === TokenType.keyword) return value === "return" || value === "in" ? Place.value : Place.none;
		if (type === TokenType.operator || ["(", "[", ","].includes(value)) return Place.value;
		if (value === "{") return Place.none;
		return this.#isConversion(value) ? Place.type : Place.after;
	}

	#isConversion(word: string): boolean {
		const previous = this.peek(-1);
		if (previous === null || previous.type === TokenType.keyword || !Place.after.keywords.includes(word)) return false;
		return previous.isWord || previous.isText || /^[)\]]$/.test(previous.value);
	}
}

export class DocumentParser {
	#reader: DeclarationReader;
	#text: string;
	#table: ScriptTable = new ScriptTable();
	#place: Place | null = null;
	#outer: Place = Place.none;
	#loops: number = 0;

	constructor(tokens: readonly Token[], text: string) {
		this.#reader = new DeclarationReader(tokens);
		this.#text = text;
	}

	parse(version: LanguageVersion): ScriptTable {
		const reader = this.#reader;
		while (this.#isImport()) this.#readImport();
		if (version.hasModules) this.#stop(Place.from);
		for (let token = reader.peek(); token !== null; token = reader.peek()) this.#readTop(token);
		return this.#table;
	}

	//#region Top level
	#readTop(token: Token): void {
		const reader = this.#reader;
		const table = this.#table;
		const next = reader.peek(1);
		if (this.#isImport() && next?.type === TokenType.opening) {
			this.#readImport().reject("An import must be at the top of the file");
			if (reader.isEnd) this.#place = Place.none;
			return;
		}
		if (reader.isName() && next?.value === "(") return this.#readFunction(token);
		if (!this.#isVariable()) {
			const isName = reader.isName();
			reader.advance();
			return this.#stop(isName ? Place.type : Place.none);
		}
		table.addGlobal(token);
		this.#readVariable(token, Infinity);
	}

	#isVariable(): boolean {
		const reader = this.#reader;
		return reader.isName() && reader.isName(1);
	}
	//#endregion
	//#region Import
	#isImport(): boolean {
		const token = this.#reader.peek();
		return token?.type === TokenType.keyword && token.value === "from";
	}

	#readImport(): ImportDefinition {
		const definition = new ImportDefinition(ReferenceError.suppress(this.#reader.advance(), "Import keyword is missing"));
		this.#table.addImport(definition);
		this.#readParts(definition);
		if (!definition.isComplete) this.#skipLine(definition);
		return definition;
	}

	#readParts(definition: ImportDefinition): void {
		const reader = this.#reader;
		this.#stop(Place.module);
		if (reader.peek()?.type !== TokenType.opening) return definition.expect("module name");
		reader.advance();
		this.#stop(Place.module);
		const source = reader.peek();
		const closing = reader.peek(1);
		if (source?.type !== TokenType.literal || closing?.type !== TokenType.closing) return definition.expect("module name");
		definition.readSource(source);
		definition.read(closing);
		reader.advance();
		reader.advance();
		this.#stop(Place.use);
		if (!this.#readPart(definition, "use")) return;
		this.#stop(Place.none);
		if (!this.#readPart(definition, "{")) return;
		do {
			this.#stop(Place.import);
			const member = reader.peek();
			if (member?.type !== TokenType.identifier) return definition.expect("type name");
			if (reader.peek(1)?.value === "(") return definition.expect("}");
			definition.readMember(member);
			reader.advance();
			this.#stop(Place.none);
		} while (reader.isAt(",") && this.#readPart(definition, ","));
		if (!this.#readPart(definition, "}")) return;
		this.#stop(Place.none);
		this.#readPart(definition, ";");
	}

	#readPart(definition: ImportDefinition, value: string): boolean {
		const token = this.#reader.take(value);
		if (token !== null) definition.read(token);
		else definition.expect(value);
		return token !== null;
	}

	#skipLine(definition: ImportDefinition): void {
		const reader = this.#reader;
		const { end } = definition;
		for (let token = reader.peek(); token !== null; token = reader.peek()) {
			const isEnd = token.is(";");
			if (!isEnd && !token.is("}") && this.#text.slice(end, token.start).includes("\n")) return;
			definition.read(token);
			reader.advance();
			if (isEnd) return;
		}
	}
	//#endregion
	//#region Function
	#readFunction(name: Token): void {
		const reader = this.#reader;
		const table = this.#table;
		reader.advance();
		const parameters = reader.readParameters();
		this.#stop(reader.peek(-1)?.value === ")" ? Place.type : this.#placeType);
		table.addFunction(new FunctionDefinition(name.value, parameters, reader.readType(), LanguageVersion.workspace));
		this.#stop(this.#isGeneric ? this.#placeType : this.#placeStatement);
		const isBlock = reader.isAt("{");
		const scope = new Span(name.end, isBlock ? reader.findClosing() : Infinity);
		for (const parameter of parameters) table.addVariable(new VariableDefinition(parameter, scope));
		this.#readStatement(Infinity);
		if (isBlock) return;
		const last = reader.peek(-1) ?? name;
		scope.stretch(last.value === ";" ? last.start : last.end);
	}
	//#endregion
	//#region Statement
	#readStatement(end: number): void {
		const reader = this.#reader;
		const token = reader.peek();
		if (token === null) return this.#stop(this.#placeStatement);
		if (this.#isVariable()) return this.#readVariable(token, end);
		if (reader.isName() && reader.peek(1) === null && token.value !== "this") {
			reader.advance();
			return this.#stop(Place.name);
		}
		switch (token.value) {
		case "{": return this.#readBlock();
		case "if": return this.#readIf(end);
		case "while": return this.#readLoop(end);
		case "for": return this.#readFor(end);
		case "break":
		case "continue": return this.#readJump();
		default: return this.#skipStatement();
		}
	}

	#readBlock(): void {
		const reader = this.#reader;
		const end = reader.findClosing();
		const outer = this.#outer;
		const inner = this.#placeStatement;
		this.#outer = inner;
		reader.advance();
		this.#stop(inner);
		while (!reader.isEnd && reader.take("}") === null) {
			this.#readStatement(end);
			this.#stop(inner);
		}
		this.#outer = outer;
	}

	#readVariable(token: Token, end: number): void {
		const reader = this.#reader;
		const declaration = reader.readDeclaration();
		this.#stop(this.#placeType);
		if (reader.take(":") !== null) this.#skipStatement();
		reader.take(";");
		if (declaration !== null) this.#table.addVariable(new VariableDefinition(declaration, new Span(token.end, end)));
	}

	#readIf(end: number): void {
		this.#readBranch(end);
		this.#stop(this.#outer.with("else"));
		if (this.#reader.take("else") !== null) this.#readStatement(end);
	}

	#readLoop(end: number): void {
		this.#loops++;
		this.#readBranch(end);
		this.#loops--;
	}

	#readBranch(end: number): void {
		const reader = this.#reader;
		reader.advance();
		this.#stop(Place.none);
		if (reader.isAt("(") && reader.takePaired("(", ")") === null) this.#stop(this.#placeValue);
		this.#readStatement(end);
	}

	#readFor(end: number): void {
		const reader = this.#reader;
		reader.advance();
		this.#stop(Place.none);
		if (reader.take("(") === null) return this.#skipStatement();
		const start = reader.peek()?.end ?? end;
		const variable = reader.readDeclaration();
		const place = this.#placeType;
		this.#stop(variable !== null && place === Place.none && !this.#isGeneric ? Place.in : place);
		if (reader.takePaired("(", ")", 1) === null) this.#stop(this.#placeValue);
		const scope = new Span(start, reader.isAt("{") ? reader.findClosing() : end);
		if (variable !== null) this.#table.addVariable(new VariableDefinition(variable, scope));
		this.#loops++;
		this.#readStatement(end);
		this.#loops--;
	}

	#readJump(): void {
		const reader = this.#reader;
		reader.advance();
		this.#stop(Place.none);
		reader.take(";");
	}

	#skipStatement(): void {
		const reader = this.#reader;
		while (!reader.isEnd && !reader.isAt("}")) {
			if (reader.advance()?.is(";") === true) return;
		}
		this.#stop(this.#placeValue);
	}
	//#endregion
	//#region Place
	get place(): Place { return this.#place ?? Place.none; }

	#stop(place: Place): void {
		if (this.#reader.isEnd) this.#place ??= place;
	}

	get #last(): PlaceReader {
		const { tokens, cursor } = this.#reader;
		return new PlaceReader(tokens, cursor - 1);
	}

	get #isGeneric(): boolean { return this.#reader.isEnd && this.#last.isGeneric; }
	get #placeType(): Place { return this.#reader.isEnd ? this.#last.type : Place.none; }
	get #placeValue(): Place { return this.#reader.isEnd ? this.#last.value : Place.none; }
	get #placeStatement(): Place { return this.#loops > 0 ? Place.loop : Place.statement; }
	//#endregion
}
//#endregion
