/** One OMP RPC session that must submit a structured result through a host tool. */

import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { RpcSession } from "../omp/rpc.ts";
import { ddogSessionRoot } from "./persistence.ts";

export interface StructuredAgentOptions<T> {
	readonly projectDir: string;
	readonly ompBin: string;
	readonly systemPromptPath?: string;
	readonly systemPrompt?: string;
	readonly prompt: string;
	readonly purpose: string;
	readonly toolName: string;
	readonly toolDescription: string;
	readonly parameters: Record<string, unknown>;
	readonly parse: (
		args: Record<string, unknown>,
	) => { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };
	readonly timeoutMs: number;
	readonly model?: string;
	readonly thinking?: string;
}

export async function runStructuredAgent<T>(options: StructuredAgentOptions<T>): Promise<T> {
	const systemPrompt =
		options.systemPrompt ??
		(options.systemPromptPath === undefined ? undefined : await readFile(options.systemPromptPath, "utf8"));
	if (systemPrompt === undefined) throw new Error("systemPrompt or systemPromptPath is required");
	const sessionDirectory = join(ddogSessionRoot(options.projectDir), `${options.purpose}-${Date.now()}-${process.pid}`);
	await mkdir(sessionDirectory, { recursive: true });
	const session = await RpcSession.start({
		command: [
			options.ompBin,
			"--mode",
			"rpc",
			"--no-ui",
			"--no-extensions",
			"--no-skills",
			"--no-rules",
			"--tools",
			"read,grep,glob",
			"--cwd",
			options.projectDir,
			"--session-dir",
			sessionDirectory,
			"--append-system-prompt",
			systemPrompt,
			...(options.model === undefined ? [] : ["--model", options.model]),
			...(options.thinking === undefined ? [] : ["--thinking", options.thinking]),
		],
		cwd: options.projectDir,
	});
	const submitted = Promise.withResolvers<T>();
	try {
		await session.registerHostTools(
			[
				{
					name: options.toolName,
					label: options.toolName,
					description: options.toolDescription,
					parameters: options.parameters,
					loadMode: "essential",
				},
			],
			async (call) => {
				const parsed = options.parse(call.arguments);
				if (!parsed.ok) return { text: parsed.error, isError: true };
				submitted.resolve(parsed.value);
				return { text: "Recorded. Stop now." };
			},
		);
		const timedOut = new Promise<never>((_resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error(`structured agent timed out after ${options.timeoutMs}ms`)),
				options.timeoutMs,
			);
			timer.unref();
		});
		const finishedWithoutSubmission = session.prompt(options.prompt, { timeoutMs: options.timeoutMs }).then(() => {
			throw new Error("agent finished without calling the submission tool");
		});
		return await Promise.race([submitted.promise, finishedWithoutSubmission, timedOut]);
	} finally {
		await session.close();
	}
}
