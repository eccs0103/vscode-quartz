"use strict";

import "adaptive-extender/core";
import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver-types";
import { GenericType } from "../models/generic-type.js";
import { LanguageVersion } from "../models/language-version.js";
import { Issue } from "../models/span.js";
import { type MemberSet } from "../models/symbol-definitions.js";
import { type Token, TokenType } from "../models/token.js";
import { NullGuard } from "../services/null-guard.js";
import { type Script } from "../services/script.js";
import { ForwardReader } from "../services/token-reader.js";
import { TypeResolver } from "../services/type-resolver.js";

//#region Diagnostic rule
interface DiagnosticRule {
	get severity(): DiagnosticSeverity;
	get source(): string;
	find(script: Script): readonly Issue[];
}
//#endregion

//#region Syntax rule
class SyntaxRule implements DiagnosticRule {
	get severity(): DiagnosticSeverity { return DiagnosticSeverity.Error; }
	get source(): string { return "quartz-syntax"; }

	find({ isHeader, issues }: Script): readonly Issue[] {
		return isHeader ? [] : issues;
	}
}
//#endregion

//#region Naming rule
class NamingRule implements DiagnosticRule {
	static #capital: RegExp = /[A-Z]/g;
	static #underscores: RegExp = /_+/g;

	get severity(): DiagnosticSeverity { return DiagnosticSeverity.Warning; }
	get source(): string { return "quartz-naming"; }

	find(script: Script): Issue[] {
		const issues: Issue[] = [];
		for (const token of script.tokens) {
			const advice = this.#checkName(token);
			if (advice !== null) issues.push(new Issue(advice, token));
		}
		return issues;
	}

	#checkName(token: Token): string | null {
		const { type, value } = token;
		if (type !== TokenType.identifier || LanguageVersion.knows(value)) return null;
		return token.isType ? this.#fixType(value) : this.#fixVariable(value);
	}

	#fixType(name: string): string | null {
		if (!name.includes("_")) return null;
		return `Type "${name}" must be in PascalCase (e.g. ${name.toPascalCase()})`;
	}

	#fixVariable(name: string): string | null {
		const capital = NamingRule.#capital;
		if (name.search(capital) === -1) return null;
		const separated = name.replace(capital, "_$&");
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
		if (type !== TokenType.identifier) return [];
		const module = version.findModule(value);
		if (module === null || table.isImported(value) || table.declares(value)) return [];
		if (tokens[index - 1]?.value === "." || ["{", "from"].includes(tokens[index + 1]?.value)) return [];
		if (table.imports.some(definition => definition.contains(start))) return [];
		return [new Issue(`Type "${value}" is not imported. Add: from "${module}" use { ${value} };`, token)];
	}
}
//#endregion

//#region Null rule
class NullRule implements DiagnosticRule {
	get severity(): DiagnosticSeverity { return DiagnosticSeverity.Error; }
	get source(): string { return "quartz-null"; }

	find(script: Script): Issue[] {
		const { isHeader, tokens, table, version } = script;
		const nulls = script.findMembers(new GenericType("Null"));
		if (isHeader || nulls === null) return [];
		const issues: Issue[] = [];
		let guard: NullGuard | null = null;
		for (const [index, token] of tokens.entries()) {
			const receiver = this.#receiverAt(tokens, index, nulls);
			if (receiver === null) continue;
			const value = tokens[receiver];
			const isVariable = value.type === TokenType.identifier && tokens[receiver - 1]?.is(".") !== true;
			if (isVariable && !table.mayBeNull(value.value) && !version.mayBeNull(value.value)) continue;
			if (new TypeResolver(script, value.end).declaredAt(receiver)?.isNullable !== true) continue;
			const label = NullRule.#labelOf(tokens, index);
			if (!isVariable) {
				issues.push(new Issue(`The value may be null. Check it before "${label}"`, token));
				continue;
			}
			guard ??= new NullGuard(tokens);
			if (!guard.isChecked(receiver)) issues.push(new Issue(`"${value.value}" may be null. Check it before "${label}"`, value));
		}
		return issues;
	}

	#receiverAt(tokens: readonly Token[], index: number, nulls: MemberSet): number | null {
		const token = tokens[index];
		if (token.is(".")) {
			const member = tokens[index + 1];
			if (member === undefined || !member.isName || nulls.findMethods(member.value).length > 0 || nulls.findField(member.value) !== null) return null;
			return index - 1;
		}
		const isIndexer = token.is("[");
		if (!isIndexer && !token.isOperator || token.is(":") || token.is("?")) return null;
		const previous = tokens[index - 1];
		if (previous !== undefined && NullRule.#isValue(previous)) {
			if (isIndexer) return nulls.findIndexer() === null ? index - 1 : null;
			return nulls.findBinaries(token.symbol).length > 0 ? null : index - 1;
		}
		if (isIndexer || token.type !== TokenType.operator || nulls.findUnary(token.value) !== null) return null;
		const reader = new ForwardReader(tokens, index + 1);
		reader.skipOperand();
		return reader.cursor > index + 1 ? reader.cursor - 1 : null;
	}

	static #labelOf(tokens: readonly Token[], index: number): string {
		const token = tokens[index];
		if (token.is(".")) return tokens[index + 1].value;
		return token.is("[") ? "[]" : token.symbol;
	}

	static #isValue(token: Token): boolean {
		const { type } = token;
		if (type === TokenType.closing || type === TokenType.character) return true;
		if (type === TokenType.keyword) return LanguageVersion.typeOf(token) !== null;
		return token.isWord || token.is(")") || token.is("]");
	}
}
//#endregion

//#region Validation service
export class ValidationService {
	static #rules: readonly DiagnosticRule[] = [new SyntaxRule(), new NamingRule(), new ImportRule(), new NullRule()];

	static validate(script: Script): Diagnostic[] {
		return ValidationService.#rules.flatMap(rule => rule.find(script).map(({ message, span }) => ({ severity: rule.severity, range: script.toRange(span), message, source: rule.source })));
	}
}
//#endregion
