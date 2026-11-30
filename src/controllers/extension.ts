"use strict";

import "adaptive-extender/node";
import Path from "node:path";
import { type ExtensionContext } from "vscode";
import { LanguageClient, type LanguageClientOptions, type ServerOptions, TransportKind } from "vscode-languageclient/node.js";

//#region Extension controller
class ExtensionController {
	static #instance: ExtensionController | null = null;
	#client: LanguageClient | null = null;

	static get instance(): ExtensionController {
		return ExtensionController.#instance ??= new ExtensionController();
	}

	start(context: ExtensionContext): void {
		const module = context.asAbsolutePath(Path.join("dist", "controllers", "server.js"));
		const options: ServerOptions = {
			run: { module, transport: TransportKind.ipc },
			debug: { module, transport: TransportKind.ipc, options: { execArgv: ["--nolazy", "--inspect=6009"] } }
		};
		const options2: LanguageClientOptions = {
			documentSelector: [{ scheme: "file", language: "qrz" }, { scheme: "untitled", language: "qrz" }]
		};
		const client = this.#client = new LanguageClient("quartzLanguageServer", "Quartz Language Server", options, options2);
		void client.start();
	}

	async stop(): Promise<void> {
		await this.#client?.stop();
	}
}
//#endregion

export function activate(context: ExtensionContext): void {
	ExtensionController.instance.start(context);
}

export function deactivate(): Promise<void> {
	return ExtensionController.instance.stop();
}
