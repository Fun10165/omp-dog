#!/usr/bin/env node
/** omp-ddog — dynamic DoG commands. */

import { resolve } from "node:path";
import type { FailureSource } from "./ddog/model.ts";
import { expandDdog } from "./ddog/feedback.ts";
import { initDdog } from "./ddog/init.ts";
import { loadDdogGraph } from "./ddog/persistence.ts";
import { formatDdogRun, runDdog } from "./ddog/run.ts";
import { formatDdogStatus } from "./ddog/status.ts";
import { resolveOmpBin } from "./omp/config.ts";

interface DdogOptions {
	readonly project: string;
	readonly input?: string;
	readonly parent?: string;
	readonly source?: FailureSource;
	readonly ompBin: string;
	readonly model?: string;
	readonly thinking?: string;
	readonly timeoutMs: number;
	readonly rest: readonly string[];
}

const USAGE = `omp-ddog — dynamic DoG

Usage:
  omp-ddog init --project <dir> --input <file>       create a root node from a requirement file
  omp-ddog status --project <dir>                    print the graph, root, and definition
  omp-ddog expand --project <dir> --parent <id> --source production|simulation --input <file>
                                                     turn a set of examples into all candidate child nodes
  omp-ddog feedback ...                              alias of expand for one example
  omp-ddog run --project <dir> [--input <artifact>]  judge parents and their candidates on one artifact

Agile loop: init -> expand -> run -> expand on newly promoted parents.

Options:
  --project <dir>      project directory (default: the current directory)
  --input <file>       requirement file (init) or failure case file (feedback)
  --parent <id>        parent node id (feedback)
  --source <kind>      production or simulation (feedback)
  --omp <path>         omp executable (default: $OMP_BIN, then "omp")
  --model <model>      model for agent sessions
  --thinking <level>   thinking level for agent sessions
  --timeout <seconds>  budget for one agent session (default 900)
  --help, -h           this text`;

function usageError(message: string): number {
	process.stderr.write(`${message}\n\n${USAGE}\n`);
	return 2;
}

function positiveInteger(value: string, flag: string): number {
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${flag} must be a positive integer`);
	return parsed;
}

function parseDdogArgs(args: readonly string[]): DdogOptions | Error {
	let project = process.cwd();
	let input: string | undefined;
	let parent: string | undefined;
	let source: FailureSource | undefined;
	let ompBin: string | undefined;
	let model: string | undefined;
	let thinking: string | undefined;
	let timeoutSeconds = 900;
	const rest: string[] = [];
	for (let index = 0; index < args.length; index++) {
		const arg = args[index] ?? "";
		const value = (): string => {
			const next = args[++index];
			if (next === undefined) throw new Error(`${arg} needs a value`);
			return next;
		};
		try {
			if (arg === "--") {
				rest.push(...args.slice(index + 1));
				break;
			}
			if (arg === "--project") project = resolve(value());
			else if (arg === "--input") input = value();
			else if (arg === "--parent") parent = value();
			else if (arg === "--source") {
				const next = value();
				if (next !== "production" && next !== "simulation") {
					return new Error("--source must be production or simulation");
				}
				source = next;
			} else if (arg === "--omp") ompBin = value();
			else if (arg === "--model") model = value();
			else if (arg === "--thinking") thinking = value();
			else if (arg === "--timeout") timeoutSeconds = positiveInteger(value(), "--timeout");
			else if (arg.startsWith("--")) return new Error(`unknown option ${arg}`);
			else rest.push(arg);
		} catch (error) {
			return error instanceof Error ? error : new Error(String(error));
		}
	}
	return {
		project,
		...(input === undefined ? {} : { input: resolve(project, input) }),
		...(parent === undefined ? {} : { parent }),
		...(source === undefined ? {} : { source }),
		ompBin: resolveOmpBin(ompBin),
		...(model === undefined ? {} : { model }),
		...(thinking === undefined ? {} : { thinking }),
		timeoutMs: timeoutSeconds * 1_000,
		rest,
	};
}

export async function mainDdog(argv: readonly string[]): Promise<number> {
	const [command, ...args] = argv;
	if (command === undefined || command === "--help" || command === "-h" || command === "help") {
		process.stdout.write(`${USAGE}\n`);
		return command === undefined ? 2 : 0;
	}
	const parsed = parseDdogArgs(args);
	if (parsed instanceof Error) return usageError(parsed.message);
	if (parsed.rest.length > 0) return usageError(`unexpected arguments: ${parsed.rest.join(" ")}`);

	switch (command) {
		case "init": {
			if (parsed.input === undefined) return usageError("init needs --input <file>");
			const graph = await initDdog({
				projectDir: parsed.project,
				inputFile: parsed.input,
				ompBin: parsed.ompBin,
				timeoutMs: parsed.timeoutMs,
				...(parsed.model === undefined ? {} : { model: parsed.model }),
				...(parsed.thinking === undefined ? {} : { thinking: parsed.thinking }),
			});
			const root = graph.nodes[graph.root];
			if (root === undefined) throw new Error(`root ${graph.root} is missing`);
			process.stdout.write(`${root.id}: ${root.definition}\n`);
			return 0;
		}
		case "status": {
			const graph = await loadDdogGraph(parsed.project);
			process.stdout.write(`${formatDdogStatus(graph)}\n`);
			return 0;
		}
		case "expand":
		case "feedback": {
			if (parsed.parent === undefined) return usageError(`${command} needs --parent <id>`);
			if (parsed.source === undefined) return usageError(`${command} needs --source production|simulation`);
			if (parsed.input === undefined) return usageError(`${command} needs --input <file>`);
			const result = await expandDdog({
				projectDir: parsed.project,
				parentId: parsed.parent,
				source: parsed.source,
				inputFile: parsed.input,
				ompBin: parsed.ompBin,
				timeoutMs: parsed.timeoutMs,
				...(parsed.model === undefined ? {} : { model: parsed.model }),
				...(parsed.thinking === undefined ? {} : { thinking: parsed.thinking }),
			});
			process.stdout.write(`added: ${result.added.join(", ")}\n`);
			return 0;
		}
		case "run": {
			const result = await runDdog({
				projectDir: parsed.project,
				...(parsed.input === undefined ? {} : { artifactFile: parsed.input }),
				ompBin: parsed.ompBin,
				timeoutMs: parsed.timeoutMs,
				...(parsed.model === undefined ? {} : { model: parsed.model }),
				...(parsed.thinking === undefined ? {} : { thinking: parsed.thinking }),
			});
			process.stdout.write(`${formatDdogRun(result)}\n`);
			return result.rootVerdict === "pass" ? 0 : 1;
		}
		default:
			return usageError(`unknown command ${command}`);
	}
}

if (import.meta.main) {
	try {
		process.exitCode = await mainDdog(process.argv.slice(2));
	} catch (error) {
		process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
		process.exitCode = 1;
	}
}
