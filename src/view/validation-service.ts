"use strict";

import "adaptive-extender/core";
import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver-types";
import { type ImportDefinition } from "../models/import-definition.js";
import { LanguageVersion } from "../models/language-version.js";
import { type Span } from "../models/span.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "../services/script.js";

//#region Diagnostic rule
interface DiagnosticRule {
	diagnose(script: Script): Diagnostic[];
}
//#endregion

//#region Naming rule
class NamingRule implements DiagnosticRule {
	static #type: RegExp = /^[A-Z]/;
	static #capital: RegExp = /[A-Z]/g;
	static #underscores: RegExp = /_+/g;

	diagnose(script: Script): Diagnostic[] {
		const names = script.tokens.filter(({ type, value }) => type === TokenType.identifier && !LanguageVersion.knows(value));
		return names.flatMap(name => this.#checkName(name));
	}

	#checkName({ value, span }: Token): Diagnostic[] {
		const advice = NamingRule.#type.test(value) ? this.#adviseType(value) : this.#adviseVariable(value);
		if (advice === null) return [];
		return [{ severity: DiagnosticSeverity.Warning, range: span, message: advice, source: "quartz-naming" }];
	}

	#adviseType(name: string): string | null {
		if (!name.includes("_")) return null;
		return `Type "${name}" must be in PascalCase (e.g. ${name.toPascalCase()})`;
	}

	#adviseVariable(name: string): string | null {
		const separated = name.replace(NamingRule.#capital, "_$&");
		if (separated === name) return null;
		return `Variable "${name}" must be in snake_case (e.g. ${separated.toLowerCase().replace(NamingRule.#underscores, "_")})`;
	}
}
//#endregion

//#region Import rule
class ImportRule implements DiagnosticRule {
	diagnose(script: Script): Diagnostic[] {
		const { document, table, version, tokens } = script;
		if (document.uri.endsWith(".header.qrz")) return [];
		return [
			...table.imports.flatMap(definition => this.#checkImport(definition, version)),
			...table.globals.filter(({ value }) => table.isImported(value)).map(({ value, span }) => this.#toDiagnostic(`Symbol "${value}" is already declared`, span)),
			...tokens.flatMap((token, index) => this.#checkUsage(script, token, index))
		];
	}

	#checkImport({ issue, source, module, members }: ImportDefinition, version: LanguageVersion): Diagnostic[] {
		const diagnostics: Diagnostic[] = [];
		if (issue !== null) diagnostics.push(this.#toDiagnostic(issue.message, issue.span));
		if (source === null || module === null) return diagnostics;
		const types = version.findTypes(module);
		if (types === null) return [...diagnostics, this.#toDiagnostic(`Module "${module}" not found`, source.span)];
		const unknown = members.filter(({ value }) => !types.includes(value));
		return [...diagnostics, ...unknown.map(({ value, span }) => this.#toDiagnostic(`Type "${value}" not found in module "${module}"`, span))];
	}

	#checkUsage({ table, tokens, version }: Script, { type, value, span }: Token, index: number): Diagnostic[] {
		const module = version.findModule(value);
		if (type !== TokenType.identifier || module === null || table.isImported(value) || table.declares(value)) return [];
		if (tokens[index - 1]?.value === "." || ["{", "from"].includes(tokens[index + 1]?.value)) return [];
		if (table.imports.some(definition => definition.contains(span.start))) return [];
		return [this.#toDiagnostic(`Type "${value}" is not imported. Add: from "${module}" use { ${value} };`, span)];
	}

	#toDiagnostic(message: string, range: Span): Diagnostic {
		return { severity: DiagnosticSeverity.Error, range, message, source: "quartz-import" };
	}
}
//#endregion

//#region Validation service
export class ValidationService {
	static #rules: readonly DiagnosticRule[] = [new NamingRule(), new ImportRule()];

	static validate(script: Script): Diagnostic[] {
		return ValidationService.#rules.flatMap(rule => rule.diagnose(script));
	}
}
//#endregion
