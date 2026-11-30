"use strict";

import "adaptive-extender/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { Diagnostic } from "vscode-languageserver-types";
import { type DiagnosticRule } from "../models/diagnostic-rule.js";
import { SymbolService } from "../services/symbol-service.js";
import { ImportRule } from "./import-rule.js";
import { NamingRule } from "./naming-rule.js";

//#region Validation service
export class ValidationService {
	#rules: DiagnosticRule[];

	constructor(symbols: SymbolService) {
		this.#rules = [new NamingRule(), new ImportRule(symbols)];
	}

	validate(document: TextDocument): Diagnostic[] {
		return this.#rules.flatMap(rule => rule.diagnose(document));
	}
}
//#endregion
