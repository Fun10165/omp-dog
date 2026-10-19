/** `ddog init`: turn a user requirement file into one root node with a one-sentence definition. */

import { readFile } from "node:fs/promises";
import { checkDefinition } from "./definition.ts";
import { DDOG_SCHEMA_VERSION } from "./model.ts";
import type { DdogGraph } from "./model.ts";
import { nowIso, saveDdogGraph } from "./persistence.ts";
import { loadDdogPrompt } from "./prompts.ts";
import { runStructuredAgent } from "./rpc-agent.ts";

export interface InitDdogOptions {
	readonly projectDir: string;
	readonly inputFile: string;
	readonly ompBin: string;
	readonly timeoutMs: number;
	readonly model?: string;
	readonly thinking?: string;
}

interface RootSubmission {
	readonly definition: string;
	readonly rationale: string;
}

const ROOT_TOOL_PARAMETERS = {
	type: "object",
	properties: {
		definition: { type: "string" },
		rationale: { type: "string" },
	},
	required: ["definition"],
	additionalProperties: false,
} as const;

function parseRootSubmission(
	args: Record<string, unknown>,
): { readonly ok: true; readonly value: RootSubmission } | { readonly ok: false; readonly error: string } {
	const definition = typeof args.definition === "string" ? args.definition.trim() : "";
	if (definition.length === 0) return { ok: false, error: "definition must be a non-empty string" };
	return {
		ok: true,
		value: { definition, rationale: typeof args.rationale === "string" ? args.rationale : "" },
	};
}

export function createRootGraph(inputFile: string, inputText: string, definition: string): DdogGraph {
	const at = nowIso();
	return {
		schemaVersion: DDOG_SCHEMA_VERSION,
		id: "ddog",
		root: "root",
		input: { file: inputFile, text: inputText },
		createdAt: at,
		updatedAt: at,
		nodes: {
			root: { id: "root", definition, kind: "root", parentId: null, level: 0, createdAt: at },
		},
	};
}

async function generateRootDefinition(options: InitDdogOptions, inputText: string): Promise<string> {
	const brief = `用户需求文件：${options.inputFile}

用户需求原文：
${inputText}

先按苏格拉底式追问把根节点逼成一句话定义，然后调用 ddog_submit_root。`;
	const systemPrompt = await loadDdogPrompt("root");
	const first = await runStructuredAgent<RootSubmission>({
		projectDir: options.projectDir,
		ompBin: options.ompBin,
		systemPrompt,
		prompt: brief,
		purpose: "init",
		toolName: "ddog_submit_root",
		toolDescription: "Submit the root node definition and the answers to the Socratic questions.",
		parameters: ROOT_TOOL_PARAMETERS,
		parse: parseRootSubmission,
		timeoutMs: options.timeoutMs,
		...(options.model === undefined ? {} : { model: options.model }),
		...(options.thinking === undefined ? {} : { thinking: options.thinking }),
	});
	const firstCheck = checkDefinition(first.definition, inputText);
	if (firstCheck.ok) return first.definition;

	const retry = await runStructuredAgent<RootSubmission>({
		projectDir: options.projectDir,
		ompBin: options.ompBin,
		systemPrompt,
		prompt: `${brief}

上一次定义不合格：${firstCheck.reasons.join("；")}
请修正后重新提交。`,
		purpose: "init-retry",
		toolName: "ddog_submit_root",
		toolDescription: "Submit the corrected root node definition.",
		parameters: ROOT_TOOL_PARAMETERS,
		parse: parseRootSubmission,
		timeoutMs: options.timeoutMs,
		...(options.model === undefined ? {} : { model: options.model }),
		...(options.thinking === undefined ? {} : { thinking: options.thinking }),
	});
	const retryCheck = checkDefinition(retry.definition, inputText);
	if (!retryCheck.ok) {
		throw new Error(`agent produced an invalid root definition: ${retryCheck.reasons.join("; ")}`);
	}
	return retry.definition;
}

export async function initDdog(options: InitDdogOptions): Promise<DdogGraph> {
	const inputText = await readFile(options.inputFile, "utf8");
	if (inputText.trim().length === 0) throw new Error(`input file ${options.inputFile} is empty`);
	const definition = await generateRootDefinition(options, inputText);
	const graph = createRootGraph(options.inputFile, inputText, definition);
	await saveDdogGraph(options.projectDir, graph);
	return graph;
}
