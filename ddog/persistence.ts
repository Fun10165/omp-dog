/** Project-scoped `.omp/ddog` store, written atomically. */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isDdogGraph } from "./model.ts";
import type { DdogGraph } from "./model.ts";

export function ddogRootFor(projectDir: string): string {
	return join(projectDir, ".omp", "ddog");
}

export function ddogGraphPath(projectDir: string): string {
	return join(ddogRootFor(projectDir), "graph.json");
}

export function ddogSessionRoot(projectDir: string): string {
	return join(ddogRootFor(projectDir), "sessions");
}

export async function loadDdogGraph(projectDir: string): Promise<DdogGraph> {
	const path = ddogGraphPath(projectDir);
	const text = await readFile(path, "utf8");
	let parsed: unknown;
	try {
		parsed = JSON.parse(text) as unknown;
	} catch (error) {
		throw new Error(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
	if (!isDdogGraph(parsed)) throw new Error(`${path} is not a valid ddog graph`);
	return parsed;
}

export async function saveDdogGraph(projectDir: string, graph: DdogGraph): Promise<void> {
	const path = ddogGraphPath(projectDir);
	await mkdir(dirname(path), { recursive: true });
	const temporary = `${path}.tmp.${process.pid}.${Date.now()}`;
	await writeFile(temporary, `${JSON.stringify(graph, undefined, "\t")}\n`, "utf8");
	await rename(temporary, path);
}

export function nowIso(): string {
	return new Date().toISOString();
}
