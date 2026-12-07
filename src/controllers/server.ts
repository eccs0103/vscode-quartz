"use strict";

import "adaptive-extender/node";
import { Controller, URI } from "adaptive-extender/node";
import { createConnection, TextDocuments, ProposedFeatures, TextDocumentSyncKind, DidChangeConfigurationNotification, SemanticTokensBuilder, type InitializeParams, type InitializeResult, type Range, type SemanticTokens, type TextDocumentIdentifier } from "vscode-languageserver/node.js";
import { TextDocument } from "vscode-languageserver-textdocument";
import { CompletionService } from "../services/completion-service.js";
import { HoverService } from "../services/hover-service.js";
import { type Script } from "../services/script.js";
import { SignatureService } from "../services/signature-service.js";
import { SymbolService } from "../services/symbol-service.js";
import { FoldingService } from "../view/folding-service.js";
import { FormattingService } from "../view/formatting-service.js";
import { HighlightService } from "../view/highlight-service.js";
import { OccurrenceService } from "../view/occurrence-service.js";
import { ValidationService } from "../view/validation-service.js";

//#region Language server
interface Responder<T> {
	(script: Script): T;
}

class LanguageServer extends Controller {
	#connection = createConnection(ProposedFeatures.all);
	#documents: TextDocuments<TextDocument> = new TextDocuments(TextDocument);
	#isConfigurable: boolean = false;
	#isRefreshable: boolean = false;
	#symbols: SymbolService = new SymbolService();
	#number: string = "latest";
	#headers: URI = new URI("../../resources/headers/", import.meta.url);

	async run(): Promise<void> {
		const connection = this.#connection;
		const documents = this.#documents;
		connection.onInitialize(event => this.#onInitialize(event));
		connection.onInitialized(event => this.#onInitialized());
		connection.onDidChangeConfiguration(event => this.#loadVersion());
		documents.onDidClose(event => connection.sendDiagnostics({ uri: event.document.uri, diagnostics: [] }));
		documents.onDidChangeContent(event => this.#sendDiagnostics(event.document));
		connection.onCompletion(event => this.#respond(event.textDocument, [], script => CompletionService.getCompletions(script, event.position)));
		connection.onSignatureHelp(event => this.#respond(event.textDocument, null, script => SignatureService.getSignatureHelp(script, event.position)));
		connection.onHover(event => this.#respond(event.textDocument, null, script => HoverService.getHover(script, event.position)));
		connection.onDocumentFormatting(event => this.#respond(event.textDocument, [], script => FormattingService.getEdits(script)));
		connection.onDocumentHighlight(event => this.#respond(event.textDocument, [], script => OccurrenceService.getOccurrences(script, event.position)));
		connection.onFoldingRanges(event => this.#respond(event.textDocument, [], script => FoldingService.getRanges(script)));
		connection.languages.semanticTokens.onRange(event => this.#respond(event.textDocument, { data: [] }, script => this.#highlight(script, event.range)));
		documents.listen(connection);
		connection.listen();
	}

	#onInitialize(params: InitializeParams): InitializeResult {
		const { workspace } = params.capabilities;
		this.#symbols.load(this.#headers, this.#number);
		this.#isConfigurable = workspace?.configuration !== undefined;
		this.#isRefreshable = workspace?.semanticTokens?.refreshSupport === true;
		const hasWorkspaceFolders = workspace?.workspaceFolders !== undefined;
		const result: InitializeResult = {
			capabilities: {
				textDocumentSync: TextDocumentSyncKind.Incremental,
				completionProvider: { resolveProvider: false, triggerCharacters: [".", "\""] },
				signatureHelpProvider: { triggerCharacters: ["(", ","], retriggerCharacters: [","] },
				documentFormattingProvider: true,
				hoverProvider: true,
				documentHighlightProvider: true,
				foldingRangeProvider: true,
				semanticTokensProvider: { legend: { tokenTypes: Array.from(HighlightService.types), tokenModifiers: [] }, range: true }
			}
		};
		if (hasWorkspaceFolders) result.capabilities.workspace = { workspaceFolders: { supported: true } };
		return result;
	}

	#onInitialized(): void {
		if (!this.#isConfigurable) return;
		this.#connection.client.register(DidChangeConfigurationNotification.type, undefined);
		void this.#loadVersion();
	}

	async #loadVersion(): Promise<void> {
		const connection = this.#connection;
		const version: unknown = await connection.workspace.getConfiguration("quartz.version");
		const number = typeof version === "string" ? version : "latest";
		if (number === this.#number) return;
		this.#number = number;
		if (!this.#symbols.load(this.#headers, number)) connection.window.showWarningMessage(`Quartz version "${number}" is not supported. The latest version is used.`);
		for (const document of this.#documents.all()) this.#sendDiagnostics(document);
		if (this.#isRefreshable) connection.languages.semanticTokens.refresh();
	}

	#highlight(script: Script, range: Range): SemanticTokens {
		const builder = new SemanticTokensBuilder();
		HighlightService.paint(script, range, builder);
		return builder.build();
	}

	#sendDiagnostics(document: TextDocument): void {
		this.#connection.sendDiagnostics({ uri: document.uri, diagnostics: ValidationService.validate(this.#symbols.open(document)) });
	}

	#respond<T>({ uri }: TextDocumentIdentifier, fallback: T, responder: Responder<T>): T {
		const document = this.#documents.get(uri);
		const script = document !== undefined ? this.#symbols.find(document) : null;
		return script !== null ? responder(script) : fallback;
	}
}
//#endregion

void LanguageServer.launch();
