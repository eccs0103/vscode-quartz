"use strict";

import "adaptive-extender/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { Diagnostic, DiagnosticSeverity } from "vscode-languageserver-types";
import { type DiagnosticRule } from "../models/diagnostic-rule.js";
import { ImportDefinition } from "../models/import-definition.js";
import { Span } from "../models/span.js";
import { Token, TokenType } from "../models/token.js";
import { Lexer } from "../services/lexer.js";
import { SymbolService } from "../services/symbol-service.js";
import { SymbolTable } from "../services/symbol-table.js";

//#region Import rule
export class ImportRule implements DiagnosticRule {
	#symbols: SymbolService;

	constructor(symbols: SymbolService) {
		this.#symbols = symbols;
	}

	diagnose(document: TextDocument): Diagnostic[] {
		const symbols = this.#symbols;
		const { version } = symbols;
		if (!version.hasModules || document.uri.endsWith(".header.qrz")) return [];
		const table = symbols.getDocumentTable(document);
		const tokens = new Lexer(version).tokenize(document.getText());
		return [
			...table.imports.flatMap(definition => this.#checkImport(definition)),
			...this.#checkGlobals(table),
			...this.#checkUsages(tokens, table)
		];
	}

	#checkImport(definition: ImportDefinition): Diagnostic[] {
		const diagnostics: Diagnostic[] = [];
		const { issue, source, module } = definition;
		if (issue !== null) diagnostics.push(this.#toDiagnostic(issue.message, issue.span));
		if (source === null || module === null) return diagnostics;
		const types = this.#symbols.version.findTypes(module);
		if (types === null) return [...diagnostics, this.#toDiagnostic(`Module "${module}" not found`, source.span)];
		for (const { value, span } of definition.members) {
			if (types.includes(value)) continue;
			diagnostics.push(this.#toDiagnostic(`Type "${value}" not found in module "${module}"`, span));
		}
		return diagnostics;
	}

	#checkGlobals(table: SymbolTable): Diagnostic[] {
		return table.globals.filter(({ value }) => table.isImported(value)).map(({ value, span }) => this.#toDiagnostic(`Symbol "${value}" is already declared`, span));
	}

	#checkUsages(tokens: readonly Token[], table: SymbolTable): Diagnostic[] {
		const diagnostics: Diagnostic[] = [];
		const { version } = this.#symbols;
		for (let index = 0; index < tokens.length; index++) {
			const { type, value, span } = tokens[index];
			if (type !== TokenType.identifier) continue;
			const module = version.findModule(value);
			if (module === null || table.isImported(value) || table.declares(value)) continue;
			if (index > 0 && tokens[index - 1].value === ".") continue;
			if (index + 1 < tokens.length && ["{", "from"].includes(tokens[index + 1].value)) continue;
			if (table.imports.some(definition => definition.contains(span.begin))) continue;
			diagnostics.push(this.#toDiagnostic(`Type "${value}" is not imported. Add: from "${module}" use { ${value} };`, span));
		}
		return diagnostics;
	}

	#toDiagnostic(message: string, span: Span): Diagnostic {
		return { severity: DiagnosticSeverity.Error, range: span.toRange(), message, source: "quartz-import" };
	}
}
//#endregion
