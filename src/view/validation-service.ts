"use strict";

import "adaptive-extender/core";
import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver-types";
import { LanguageVersion } from "../models/language-version.js";
import { Issue } from "../models/span.js";
import { type Token, TokenType } from "../models/token.js";
import { type Script } from "../services/script.js";

//#region Diagnostic rule
interface DiagnosticRule {
	get severity(): DiagnosticSeverity;
	get source(): string;
	find(script: Script): Issue[];
}
//#endregion

//#region Naming rule
class NamingRule implements DiagnosticRule {
	static #capital: RegExp = /[A-Z]/g;
	static #underscores: RegExp = /_+/g;

	get severity(): DiagnosticSeverity { return DiagnosticSeverity.Warning; }
	get source(): string { return "quartz-naming"; }

	find(script: Script): Issue[] {
		const names = script.tokens.filter(({ type, value }) => type === TokenType.identifier && !LanguageVersion.knows(value));
		return names.flatMap(name => this.#checkName(name));
	}

	#checkName(token: Token): Issue[] {
		const { value } = token;
		const advice = token.isType ? this.#fixType(value) : this.#fixVariable(value);
		return advice !== null ? [new Issue(advice, token)] : [];
	}

	#fixType(name: string): string | null {
		if (!name.includes("_")) return null;
		return `Type "${name}" must be in PascalCase (e.g. ${name.toPascalCase()})`;
	}

	#fixVariable(name: string): string | null {
		const separated = name.replace(NamingRule.#capital, "_$&");
		if (separated === name) return null;
		return `Variable "${name}" must be in snake_case (e.g. ${separated.toLowerCase().replace(NamingRule.#underscores, "_")})`;
	}
}
//#endregion

//#region Import rule
class ImportRule implements DiagnosticRule {
	get severity(): DiagnosticSeverity { return DiagnosticSeverity.Error; }
	get source(): string { return "quartz-import"; }

	find(script: Script): Issue[] {
		const { isHeader, table, version, tokens } = script;
		if (isHeader) return [];
		return [
			...table.imports.flatMap(definition => definition.check(version)),
			...table.globals.filter(({ value }) => table.isImported(value)).map(token => new Issue(`Symbol "${token.value}" is already declared`, token)),
			...tokens.flatMap((token, index) => this.#checkUsage(script, token, index))
		];
	}

	#checkUsage({ table, tokens, version }: Script, token: Token, index: number): Issue[] {
		const { type, value, start } = token;
		const module = version.findModule(value);
		if (type !== TokenType.identifier || module === null || table.isImported(value) || table.declares(value)) return [];
		if (tokens[index - 1]?.value === "." || ["{", "from"].includes(tokens[index + 1]?.value)) return [];
		if (table.imports.some(definition => definition.contains(start))) return [];
		return [new Issue(`Type "${value}" is not imported. Add: from "${module}" use { ${value} };`, token)];
	}
}
//#endregion

//#region Validation service
export class ValidationService {
	static #rules: readonly DiagnosticRule[] = [new NamingRule(), new ImportRule()];

	static validate(script: Script): Diagnostic[] {
		return ValidationService.#rules.flatMap(rule => rule.find(script).map(({ message, span }) => ({ severity: rule.severity, range: script.toRange(span), message, source: rule.source })));
	}
}
//#endregion
