"use strict";

import "adaptive-extender/node";
import { URI } from "adaptive-extender/node";
import ChildProcess from "node:child_process";
import { describe, it, expect, vi } from "vitest";
import { CompletionRequest, ConfigurationRequest, DidChangeConfigurationNotification, DidCloseTextDocumentNotification, DidOpenTextDocumentNotification, DocumentFormattingRequest, DocumentHighlightRequest, ExitNotification, FoldingRangeRequest, HoverRequest, InitializedNotification, InitializeRequest, type InitializeResult, type ProtocolConnection, type PublishDiagnosticsParams, PublishDiagnosticsNotification, RegistrationRequest, SemanticTokensRangeRequest, SemanticTokensRefreshRequest, ShowMessageRequest, type ShowMessageRequestParams, ShutdownRequest, SignatureHelpRequest } from "vscode-languageserver-protocol";
import { createProtocolConnection, StreamMessageReader, StreamMessageWriter } from "vscode-languageserver-protocol/node.js";

//#region Server session
class ServerSession {
	static #server: URI = new URI("../dist/controllers/server.js", import.meta.url);

	#child: ChildProcess.ChildProcess;
	#connection: ProtocolConnection;
	#diagnostics: PublishDiagnosticsParams[] = [];
	#messages: ShowMessageRequestParams[] = [];
	#version: string = "latest";
	#refreshes: number = 0;
	#errors: string = String.empty;

	constructor() {
		const child = this.#child = ChildProcess.spawn(process.execPath, [ServerSession.#server.toPath(), "--stdio"], { stdio: "pipe" });
		child.stderr.on("data", event => this.#errors += String(event));
		const connection = this.#connection = createProtocolConnection(new StreamMessageReader(child.stdout), new StreamMessageWriter(child.stdin));
		connection.onNotification(PublishDiagnosticsNotification.type, event => this.#diagnostics.push(event));
		connection.onRequest(ShowMessageRequest.type, (event) => {
			this.#messages.push(event);
			return null;
		});
		connection.onRequest(ConfigurationRequest.type, event => event.items.map(item => this.#version));
		connection.onRequest(RegistrationRequest.type, event => null);
		connection.onRequest(SemanticTokensRefreshRequest.type, (event) => {
			this.#refreshes++;
			return null;
		});
		connection.listen();
	}

	get connection(): ProtocolConnection { return this.#connection; }
	get messages(): readonly ShowMessageRequestParams[] { return this.#messages; }
	get refreshes(): number { return this.#refreshes; }
	get errors(): string { return this.#errors; }

	set version(value: string) {
		this.#version = value;
	}

	async start(): Promise<InitializeResult> {
		const connection = this.#connection;
		const result = await connection.sendRequest(InitializeRequest.type, { processId: process.pid, rootUri: null, capabilities: { workspace: { configuration: true, workspaceFolders: true, semanticTokens: { refreshSupport: true } } } });
		await connection.sendNotification(InitializedNotification.type, {});
		return result;
	}

	async diagnostics(uri: string, count: number): Promise<PublishDiagnosticsParams> {
		return await vi.waitFor(() => {
			const published = this.#diagnostics.filter(event => event.uri === uri);
			if (published.length < count) throw new ReferenceError(`Diagnostics ${count} of ${uri} not published yet`);
			return published[count - 1];
		}, { timeout: 10000 });
	}

	async stop(): Promise<void> {
		const connection = this.#connection;
		const child = this.#child;
		try {
			if (child.exitCode !== null) return;
			await connection.sendRequest(ShutdownRequest.type);
			await connection.sendNotification(ExitNotification.type);
		} finally {
			connection.dispose();
			child.kill();
		}
	}
}
//#endregion

describe("Language server over stdio", () => {
	it("answers every feature on a real document, follows the version setting and clears on close", async () => {
		const session = new ServerSession();
		const { connection } = session;
		const uri = "file:///server-test.qrz";
		const text = "from \"system\" use { Console };\nmain() Null {\n\tmyValue Number : Number.pi();\n\tx:1;\n}\n";
		try {
			const { capabilities } = await session.start();
			expect([capabilities.hoverProvider, capabilities.documentHighlightProvider, capabilities.documentFormattingProvider, capabilities.foldingRangeProvider, capabilities.completionProvider?.triggerCharacters, capabilities.signatureHelpProvider?.triggerCharacters, capabilities.semanticTokensProvider?.legend.tokenTypes, capabilities.workspace?.workspaceFolders?.supported]).toEqual([true, true, true, true, [".", "\""], ["(", ","], ["function", "method", "variable", "property"], true]);

			await connection.sendNotification(DidOpenTextDocumentNotification.type, { textDocument: { uri, languageId: "qrz", version: 1, text } });
			const opened = await session.diagnostics(uri, 1);
			expect(opened.diagnostics.map(({ message }) => message)).toEqual(["Variable \"myValue\" must be in snake_case (e.g. my_value)"]);

			const hover = await connection.sendRequest(HoverRequest.type, { textDocument: { uri }, position: { line: 2, character: 25 } });
			expect(hover?.contents).toEqual({ kind: "markdown", value: "```quartz\nNumber.pi() Number\n```" });

			const marks = await connection.sendRequest(DocumentHighlightRequest.type, { textDocument: { uri }, position: { line: 2, character: 2 } });
			expect(marks).toEqual([{ range: { start: { line: 2, character: 1 }, end: { line: 2, character: 8 } }, kind: 3 }]);

			const completion = await connection.sendRequest(CompletionRequest.type, { textDocument: { uri }, position: { line: 2, character: 25 } });
			expect(Array.isArray(completion) && completion.some(({ label }) => label === "pi")).toBe(true);

			const help = await connection.sendRequest(SignatureHelpRequest.type, { textDocument: { uri }, position: { line: 2, character: 28 } });
			expect(help?.signatures[0].label).toBe("Number.pi() Number");

			const edits = await connection.sendRequest(DocumentFormattingRequest.type, { textDocument: { uri }, options: { tabSize: 4, insertSpaces: false } });
			expect(edits?.[0].newText).toBe("from \"system\" use { Console };\nmain() Null {\n\tmyValue Number : Number.pi();\n\tx : 1;\n}\n");

			const ranges = await connection.sendRequest(FoldingRangeRequest.type, { textDocument: { uri } });
			expect(ranges).toEqual([{ startLine: 1, endLine: 4 }]);

			const tokens = await connection.sendRequest(SemanticTokensRangeRequest.type, { textDocument: { uri }, range: { start: { line: 0, character: 0 }, end: { line: 5, character: 0 } } });
			expect(tokens?.data).toEqual([1, 0, 4, 0, 0, 1, 1, 7, 2, 0, 0, 24, 2, 1, 0]);

			session.version = "9.9.9";
			await connection.sendNotification(DidChangeConfigurationNotification.type, { settings: null });
			const refreshed = await session.diagnostics(uri, 2);
			expect([refreshed.diagnostics.length, session.messages.map(({ message }) => message)]).toEqual([1, ["Quartz version \"9.9.9\" is not supported. The latest version is used."]]);
			await vi.waitFor(() => expect(session.refreshes).toBe(1));

			session.version = "0.7.0";
			await connection.sendNotification(DidChangeConfigurationNotification.type, { settings: null });
			const older = await session.diagnostics(uri, 3);
			expect(older.diagnostics.map(({ message }) => message)).toEqual(["Variable \"myValue\" must be in snake_case (e.g. my_value)"]);

			await connection.sendNotification(DidCloseTextDocumentNotification.type, { textDocument: { uri } });
			const closed = await session.diagnostics(uri, 4);
			expect(closed.diagnostics).toEqual([]);

			const gone = await connection.sendRequest(HoverRequest.type, { textDocument: { uri }, position: { line: 2, character: 25 } });
			expect([gone, session.errors]).toEqual([null, String.empty]);
		} finally {
			await session.stop();
		}
	}, 30000);
});
