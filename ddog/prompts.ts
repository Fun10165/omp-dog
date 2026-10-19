/** The single DDoG prompt source, sliced by task. */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const CORE_PROMPT = fileURLToPath(new URL("./prompts/core.md", import.meta.url));

export type DdogPromptTask = "root" | "expand" | "parent";

function section(text: string, name: string): string {
	const startTag = `<!-- ${name}:start -->`;
	const endTag = `<!-- ${name}:end -->`;
	const start = text.indexOf(startTag);
	const end = text.indexOf(endTag);
	if (start < 0 || end < 0 || end <= start) {
		throw new Error(`prompt section ${name} is missing or malformed in ${CORE_PROMPT}`);
	}
	return text.slice(start + startTag.length, end).trim();
}

/** Shared principles plus exactly one task; never the whole file. */
export async function loadDdogPrompt(task: DdogPromptTask): Promise<string> {
	const text = await readFile(CORE_PROMPT, "utf8");
	return `${section(text, "shared")}\n\n${section(text, `task:${task}`)}`;
}
