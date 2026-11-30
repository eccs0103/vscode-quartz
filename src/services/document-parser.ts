"use strict";

import "adaptive-extender/core";
import { ImportDefinition } from "../models/import-definition.js";
import { LanguageVersion } from "../models/language-version.js";
import { Cursor, Span } from "../models/span.js";
import { type Declaration, FunctionDefinition, VariableDefinition } from "../models/symbol-definitions.js";
import { ScriptTable } from "../models/symbol-table.js";
import { type Token, TokenType } from "../models/token.js";
import { TokenReader } from "./token-reader.js";

//#region Document parser
export class DocumentParser {
	#reader: TokenReader;
	#table: ScriptTable = new ScriptTable();

	constructor(tokens: readonly Token[]) {
		this.#reader = new TokenReader(tokens);
	}

	parse(): ScriptTable {
		const reader = this.#reader;
		while (this.#isImport()) this.#readImport();
		for (let token = reader.peek(); token !== null; token = reader.peek()) this.#readTop(token);
		return this.#table;
	}

	//#region Top level
	#readTop(token: Token): void {
		const reader = this.#reader;
		const next = reader.peek(1);
		if (this.#isImport() && next?.type === TokenType.string) return this.#readImport().reject("An import must be at the top of the file");
		if (reader.isName() && next?.value === "(") return this.#readFunction(token);
		if (!this.#isVariable()) {
			reader.advance();
			return;
		}
		this.#table.addGlobal(token);
		this.#readVariable(token, Cursor.end);
	}

	#isVariable(): boolean {
		const reader = this.#reader;
		return reader.isName() && reader.isName(1) && reader.peek()?.span.start.line === reader.peek(1)?.span.start.line;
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
		const source = reader.peek();
		if (source?.type !== TokenType.string || !source.isClosed) return definition.expect("module name");
		definition.readSource(source);
		reader.advance();
		if (!this.#readPart(definition, "use") || !this.#readPart(definition, "{")) return;
		do {
			const member = reader.peek();
			if (member?.type !== TokenType.identifier) return definition.expect("type name");
			if (reader.peek(1)?.value === "(") return definition.expect("}");
			definition.readMember(member);
			reader.advance();
		} while (reader.isAt(",") && this.#readPart(definition, ","));
		if (this.#readPart(definition, "}")) this.#readPart(definition, ";");
	}

	#readPart(definition: ImportDefinition, value: string): boolean {
		const token = this.#reader.take(value);
		if (token !== null) definition.read(token);
		else definition.expect(value);
		return token !== null;
	}

	#skipLine(definition: ImportDefinition): void {
		const reader = this.#reader;
		const { line } = definition.end;
		for (let token = reader.peek(); token !== null; token = reader.peek()) {
			const { value, span } = token;
			if (span.start.line !== line && value !== "}" && value !== ";") return;
			definition.read(token);
			reader.advance();
			if (value === ";") return;
		}
	}
	//#endregion
	//#region Function
	#readFunction(name: Token): void {
		const reader = this.#reader;
		reader.advance();
		const parameters = reader.readParameters();
		this.#table.addFunction(new FunctionDefinition(name.value, parameters, reader.readType(), LanguageVersion.workspace));
		const { end: start } = name.span;
		if (reader.isAt("{")) {
			this.#addParameters(parameters, new Span(start, reader.findClosing()));
			return this.#readBlock();
		}
		this.#readStatement(Cursor.end);
		const last = reader.peek(-1) ?? name;
		this.#addParameters(parameters, new Span(start, last.value === ";" ? last.span.start : last.span.end));
	}

	#addParameters(parameters: readonly Declaration[], scope: Span): void {
		for (const parameter of parameters) this.#table.addVariable(new VariableDefinition(parameter, scope));
	}
	//#endregion
	//#region Statement
	#readStatement(end: Cursor): void {
		const reader = this.#reader;
		const token = reader.peek();
		if (token === null) return;
		if (this.#isVariable()) return this.#readVariable(token, end);
		switch (token.value) {
		case "{": return this.#readBlock();
		case "if": return this.#readIf(end);
		case "while": return this.#readBranch(end);
		case "for": return this.#readFor(end);
		case "break":
		case "continue": return this.#readJump();
		default: return this.#skipStatement();
		}
	}

	#readBlock(): void {
		const reader = this.#reader;
		const end = reader.findClosing();
		reader.advance();
		while (!reader.isEnd && reader.take("}") === null) this.#readStatement(end);
	}

	#readVariable(token: Token, end: Cursor): void {
		const reader = this.#reader;
		const declaration = reader.readDeclaration();
		if (reader.take(":") !== null) this.#skipStatement();
		reader.take(";");
		if (declaration !== null) this.#table.addVariable(new VariableDefinition(declaration, new Span(token.span.end, end)));
	}

	#readIf(end: Cursor): void {
		this.#readBranch(end);
		if (this.#reader.take("else") !== null) this.#readStatement(end);
	}

	#readBranch(end: Cursor): void {
		const reader = this.#reader;
		reader.advance();
		if (reader.take("(") !== null) this.#skipGroup();
		this.#readStatement(end);
	}

	#readFor(end: Cursor): void {
		const reader = this.#reader;
		reader.advance();
		if (reader.take("(") === null) return this.#skipStatement();
		const start = reader.peek()?.span.end ?? end;
		const variable = reader.readDeclaration();
		this.#skipGroup();
		const scope = new Span(start, reader.isAt("{") ? reader.findClosing() : end);
		if (variable !== null) this.#table.addVariable(new VariableDefinition(variable, scope));
		this.#readStatement(end);
	}

	#readJump(): void {
		const reader = this.#reader;
		reader.advance();
		reader.take(";");
	}

	#skipStatement(): void {
		const reader = this.#reader;
		while (!reader.isEnd && !reader.isAt("}")) {
			if (reader.advance()?.value === ";") return;
		}
	}

	#skipGroup(): void {
		const reader = this.#reader;
		for (let depth = 1; depth > 0 && !reader.isEnd;) {
			const token = reader.advance();
			if (token?.value === "(") depth++;
			if (token?.value === ")") depth--;
		}
	}
	//#endregion
}
//#endregion
