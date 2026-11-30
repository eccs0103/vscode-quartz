"use strict";

import "adaptive-extender/core";
import { TextDocument } from "vscode-languageserver-textdocument";
import { Diagnostic, DiagnosticSeverity } from "vscode-languageserver-types";
import { LanguageKeywords } from "../models/language-keywords.js";
import { NamingConventions } from "../models/naming-conventions.js";
import { TokenType } from "../models/token.js";
import { Lexer } from "../services/lexer.js";
import { type DiagnosticRule } from "../models/diagnostic-rule.js";

//#region Naming rule
export class NamingRule implements DiagnosticRule {
	static #upper: RegExp = /^[A-Z]/;

	diagnose(document: TextDocument): Diagnostic[] {
		const text = document.getText();
		const diagnostics: Diagnostic[] = [];

		for (const { type, value: identifier, span } of new Lexer().tokenize(text)) {
			if (type !== TokenType.identifier) continue;
			if (LanguageKeywords.has(identifier)) continue;

			const isUpper = NamingRule.#upper.test(identifier);
			const isInvalid = isUpper ? !NamingConventions.isPascalCase(identifier) : !NamingConventions.isSnakeCase(identifier);
			if (!isInvalid) continue;

			const message = isUpper
				? `Type "${identifier}" must be in PascalCase (e.g. ${NamingConventions.toPascalCase(identifier)})`
				: `Variable "${identifier}" must be in snake_case (e.g. ${NamingConventions.toSnakeCase(identifier)})`;
			diagnostics.push({ severity: DiagnosticSeverity.Warning, range: span.toRange(), message, source: "quartz-naming" });
		}

		return diagnostics;
	}
}
//#endregion
