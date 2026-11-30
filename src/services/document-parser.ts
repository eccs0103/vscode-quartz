"use strict";

import "adaptive-extender/core";
import { LanguageVersion } from "../models/language-version.js";
import { ImportDefinition } from "../models/import-definition.js";
import { TokenType } from "../models/token.js";
import { FunctionDefinition, ParameterDefinition, VariableDefinition } from "../models/symbol-definitions.js";
import { SymbolTable } from "./symbol-table.js";
import { TokenStream } from "./token-stream.js";
import { TypeReader } from "./type-reader.js";

//#region Document parser
export class DocumentParser {
	#stream: TokenStream;
	#reader: TypeReader;
	#table: SymbolTable = new SymbolTable();

	constructor(code: string, version: LanguageVersion = new LanguageVersion()) {
		const stream = new TokenStream(code, version);
		this.#stream = stream;
		this.#reader = new TypeReader(stream);
	}

	parse(): SymbolTable {
		this.#readProgram();
		return this.#table;
	}

	//#region Top level
	#readProgram(): void {
		const stream = this.#stream;
		while (this.#isFrom()) this.#readImport();
		while (stream.current() !== null) {
			if (this.#isFrom() && stream.peek(1)?.type === TokenType.string) {
				this.#readImport().reject("An import must be at the top of the file");
				continue;
			}
			if (this.#isFunctionDeclaration()) {
				this.#readFunctionDeclaration();
				continue;
			}
			if (this.#isVariableDeclaration()) {
				const name = stream.current();
				if (name !== null) this.#table.addGlobal(name);
				this.#readVariableDeclaration(0, Number.MAX_SAFE_INTEGER);
				stream.skipSemicolon();
				continue;
			}
			stream.advance();
		}
	}

	#isFunctionDeclaration(): boolean {
		const stream = this.#stream;
		const current = stream.current();
		const next = stream.peek(1);
		return current !== null && next !== null && current.type === TokenType.identifier && next.type === TokenType.bracket && next.value === "(";
	}

	#isVariableDeclaration(): boolean {
		const stream = this.#stream;
		const current = stream.current();
		const next = stream.peek(1);
		return current !== null && next !== null && current.type === TokenType.identifier && next.type === TokenType.identifier && current.span.begin.line === next.span.begin.line;
	}
	//#endregion
	//#region Import
	#isFrom(): boolean {
		const token = this.#stream.current();
		return token !== null && token.type === TokenType.keyword && token.value === "from";
	}

	#isAt(type: TokenType, value: string): boolean {
		const token = this.#stream.current();
		return token !== null && token.type === type && token.value === value;
	}

	#readImport(): ImportDefinition {
		const stream = this.#stream;
		const begin = stream.advance();
		if (begin === null) throw new ReferenceError("Import keyword is missing");
		const definition = new ImportDefinition(begin);
		this.#table.addImport(definition);
		this.#readImportParts(definition);
		if (!definition.isComplete) this.#skipLine(definition);
		return definition;
	}

	#readImportParts(definition: ImportDefinition): void {
		const stream = this.#stream;
		const source = stream.current();
		if (source === null || source.type !== TokenType.string) return definition.expect("module name");
		definition.readSource(source);
		stream.advance();
		if (!this.#readPart(definition, TokenType.keyword, "use")) return;
		if (!this.#readPart(definition, TokenType.bracket, "{")) return;
		while (true) {
			const member = stream.current();
			const next = stream.peek(1);
			if (member === null || member.type !== TokenType.identifier) return definition.expect("type name");
			if (next !== null && next.type === TokenType.bracket && next.value === "(") return definition.expect("}");
			definition.readMember(member);
			stream.advance();
			if (!this.#isAt(TokenType.separator, ",")) break;
			this.#readPart(definition, TokenType.separator, ",");
		}
		if (!this.#readPart(definition, TokenType.bracket, "}")) return;
		this.#readPart(definition, TokenType.separator, ";");
	}

	#readPart(definition: ImportDefinition, type: TokenType, value: string): boolean {
		const stream = this.#stream;
		const token = stream.current();
		if (token === null || !this.#isAt(type, value)) {
			definition.expect(value);
			return false;
		}
		definition.read(token);
		stream.advance();
		return true;
	}

	#skipLine(definition: ImportDefinition): void {
		const stream = this.#stream;
		const { line } = definition.end;
		while (true) {
			const token = stream.current();
			if (token === null) return;
			const isClosing = token.value === "}" || token.value === ";";
			if (token.span.begin.line !== line && !isClosing) return;
			definition.read(token);
			stream.advance();
			if (token.value === ";") return;
		}
	}
	//#endregion
	//#region Function declaration
	#readFunctionDeclaration(): void {
		const stream = this.#stream;
		const reader = this.#reader;
		const table = this.#table;
		const nameToken = stream.advance();
		if (nameToken === null) return;
		const params = reader.readParams();
		const result = reader.readType();

		const bodyOpen = stream.current();
		const bodyStart = bodyOpen?.span.begin.line ?? 0;
		const isBlock = bodyOpen !== null && bodyOpen.type === TokenType.bracket && bodyOpen.value === "{";
		if (!isBlock) {
			this.#readStatement(bodyStart, Number.MAX_SAFE_INTEGER);
			const bodyEnd = stream.peek(-1)?.span.end.line ?? bodyStart;
			this.#addParameters(params, nameToken.span.begin.line, bodyEnd);
			table.addFunction(new FunctionDefinition(nameToken.value, params, result, "@Workspace", FunctionDefinition.scopeSpan(nameToken.span.begin.line, bodyEnd)));
			return;
		}

		const bodyEnd = stream.findMatchingBrace();

		table.addFunction(new FunctionDefinition(nameToken.value, params, result, "@Workspace", FunctionDefinition.scopeSpan(nameToken.span.begin.line, bodyEnd)));

		stream.advance();
		this.#readBlock(params, bodyStart, bodyEnd);
		const closing = stream.current();
		if (closing !== null && closing.type === TokenType.bracket && closing.value === "}") stream.advance();
	}
	//#endregion
	//#region Block and statements
	#readBlock(parameters: ParameterDefinition[], blockStart: number, blockEnd: number): void {
		const stream = this.#stream;
		this.#addParameters(parameters, blockStart, blockEnd);
		while (true) {
			const token = stream.current();
			if (token === null || (token.type === TokenType.bracket && token.value === "}")) break;
			this.#readStatement(blockStart, blockEnd);
		}
	}

	#addParameters(parameters: ParameterDefinition[], begin: number, end: number): void {
		for (const { name, typeName } of parameters) this.#table.addVariable(new VariableDefinition(name, typeName, FunctionDefinition.scopeSpan(begin, end), null));
	}

	#readStatement(scopeStart: number, scopeEnd: number): void {
		const stream = this.#stream;
		if (this.#isVariableDeclaration()) {
			this.#readVariableDeclaration(scopeStart, scopeEnd);
			stream.skipSemicolon();
			return;
		}

		const token = stream.current();
		if (token === null) return;

		if (token.type === TokenType.keyword) {
			switch (token.value) {
			case "if": this.#readIf(scopeStart, scopeEnd); return;
			case "while": this.#readWhile(scopeStart, scopeEnd); return;
			case "for": this.#readFor(scopeStart, scopeEnd); return;
			case "return": this.#skipToSemicolon(); return;
			case "break": stream.advance(); stream.skipSemicolon(); return;
			case "continue": stream.advance(); stream.skipSemicolon(); return;
			}
		}

		if (token.type === TokenType.bracket && token.value === "{") {
			const blockStart = token.span.begin.line;
			const blockEnd = stream.findMatchingBrace();
			stream.advance();
			this.#readBlock([], blockStart, blockEnd);
			const closing = stream.current();
			if (closing !== null && closing.type === TokenType.bracket && closing.value === "}") stream.advance();
			return;
		}

		if (token.type === TokenType.separator && token.value === ";") {
			stream.advance();
			return;
		}

		this.#skipToSemicolon();
	}
	//#endregion
	//#region Control flow
	#readIf(scopeStart: number, scopeEnd: number): void {
		const stream = this.#stream;
		stream.advance();
		this.#skipBalanced("(", ")");
		this.#readStatement(scopeStart, scopeEnd);
		const token = stream.current();
		if (token !== null && token.type === TokenType.keyword && token.value === "else") {
			stream.advance();
			this.#readStatement(scopeStart, scopeEnd);
		}
	}

	#readWhile(scopeStart: number, scopeEnd: number): void {
		this.#stream.advance();
		this.#skipBalanced("(", ")");
		this.#readStatement(scopeStart, scopeEnd);
	}

	#readFor(scopeStart: number, scopeEnd: number): void {
		const stream = this.#stream;
		stream.advance();
		const open = stream.current();
		if (open === null || !(open.type === TokenType.bracket && open.value === "(")) {
			this.#skipToSemicolon();
			return;
		}
		stream.advance();

		let name = String.empty;
		let typeName = String.empty;

		const nameToken = stream.current();
		if (nameToken !== null && nameToken.type === TokenType.identifier) {
			name = nameToken.value;
			stream.advance();
			typeName = this.#reader.readType();
			const inKeyword = stream.current();
			if (inKeyword !== null && inKeyword.type === TokenType.keyword && inKeyword.value === "in") stream.advance();
		}

		this.#skipToClose("(", ")");

		const bodyToken = stream.current();
		const hasBody = bodyToken !== null && bodyToken.type === TokenType.bracket && bodyToken.value === "{";
		const bodyEnd = hasBody ? stream.findMatchingBrace() : scopeEnd;

		if (!String.isEmpty(name)) this.#table.addVariable(new VariableDefinition(name, typeName, FunctionDefinition.scopeSpan(bodyToken?.span.begin.line ?? 0, bodyEnd), null));

		this.#readStatement(scopeStart, scopeEnd);
	}
	//#endregion
	//#region Declarations
	#readVariableDeclaration(scopeStart: number, scopeEnd: number): void {
		const stream = this.#stream;
		const reader = this.#reader;
		const nameToken = stream.advance();
		if (nameToken === null) return;
		const typeName = reader.readType();

		const colon = stream.current();
		if (colon !== null && colon.type === TokenType.operator && colon.value === ":") {
			stream.advance();
			this.#skipToSemicolon();
		}

		this.#table.addVariable(new VariableDefinition(nameToken.value, typeName, FunctionDefinition.scopeSpan(nameToken.span.begin.line, scopeEnd), null));
	}
	//#endregion
	//#region Utilities
	#skipToSemicolon(): void {
		const stream = this.#stream;
		while (true) {
			const token = stream.current();
			if (token === null) return;
			if (token.type === TokenType.separator && token.value === ";") { stream.advance(); return; }
			if (token.type === TokenType.bracket && token.value === "}") return;
			stream.advance();
		}
	}

	#skipToClose(open: string, close: string): void {
		let depth = 1;
		const stream = this.#stream;
		while (depth > 0) {
			const token = stream.current();
			if (token === null) break;
			if (token.type === TokenType.bracket && token.value === open) depth++;
			if (token.type === TokenType.bracket && token.value === close) depth--;
			stream.advance();
		}
	}

	#skipBalanced(open: string, close: string): void {
		const stream = this.#stream;
		const first = stream.current();
		if (first === null || !(first.type === TokenType.bracket && first.value === open)) return;
		stream.advance();
		this.#skipToClose(open, close);
	}
	//#endregion
}
//#endregion
