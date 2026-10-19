/** Dynamic run: each parent judges its candidates and retired children inside the same session. */

import { randomUUID } from "node:crypto";
import { checkOneSentence } from "./definition.ts";
import { applyObservation, applyRetirement, RETIREMENT_MIN_RUNS, shouldStartRetirement } from "./lifecycle.ts";
import type { DdogGraph, DdogNode, DdogVerdict, Observation } from "./model.ts";
import { childrenOf, graphNodes } from "./model.ts";
import { buildDdogPlan } from "./plan.ts";
import { loadDdogGraph, nowIso, saveDdogGraph } from "./persistence.ts";
import { loadDdogPrompt } from "./prompts.ts";
import { runStructuredAgent } from "./rpc-agent.ts";

export interface RunDdogOptions {
	readonly projectDir: string;
	readonly artifactFile?: string;
	readonly ompBin: string;
	readonly timeoutMs: number;
	readonly model?: string;
	readonly thinking?: string;
}

interface JointVerdict {
	readonly id: string;
	readonly verdict: DdogVerdict;
	readonly evidence: string;
}

export interface NewCandidateSubmission {
	readonly definition: string;
	readonly evidence: string;
}

export interface NewCandidateResult {
	readonly id: string;
	readonly definition: string;
}

interface ParentSubmission {
	readonly verdict: DdogVerdict;
	readonly evidence: string;
	readonly candidates: readonly JointVerdict[];
	/** Failure modes found during this judgment that no existing child covers. */
	readonly newCandidates?: readonly NewCandidateSubmission[];
	readonly retirementVerdicts?: readonly DdogVerdict[];
}

export interface NodeRunResult {
	readonly id: string;
	readonly verdict: DdogVerdict;
	readonly evidence: string;
	readonly candidates: readonly JointVerdict[];
	readonly newCandidates: readonly NewCandidateResult[];
	readonly retirementVerdicts?: readonly DdogVerdict[];
}

export interface DdogRunResult {
	readonly runId: string;
	readonly graph: DdogGraph;
	readonly rootVerdict: DdogVerdict;
	readonly results: readonly NodeRunResult[];
}

const PARENT_TOOL_PARAMETERS = {
	type: "object",
	properties: {
		verdict: { type: "string", enum: ["pass", "fail", "inconclusive"] },
		evidence: { type: "string" },
		candidates: {
			type: "array",
			items: {
				type: "object",
				properties: {
					id: { type: "string" },
					verdict: { type: "string", enum: ["pass", "fail", "inconclusive"] },
					evidence: { type: "string" },
				},
				required: ["id", "verdict"],
				additionalProperties: false,
			},
		},
		newCandidates: {
			type: "array",
			maxItems: 10,
			items: {
				type: "object",
				properties: {
					definition: { type: "string" },
					evidence: { type: "string" },
				},
				required: ["definition", "evidence"],
				additionalProperties: false,
			},
		},
		retirementVerdicts: {
			type: "array",
			items: { type: "string", enum: ["pass", "fail", "inconclusive"] },
		},
	},
	required: ["verdict", "candidates"],
	additionalProperties: false,
} as const;

function isVerdict(value: unknown): value is DdogVerdict {
	return value === "pass" || value === "fail" || value === "inconclusive";
}

export function parseParentSubmission(
	args: Record<string, unknown>,
	jointIds: readonly string[],
	retirementCaseCount: number,
): { readonly ok: true; readonly value: ParentSubmission } | { readonly ok: false; readonly error: string } {
	if (!isVerdict(args.verdict)) return { ok: false, error: "verdict must be pass, fail, or inconclusive" };
	if (!Array.isArray(args.candidates)) return { ok: false, error: "candidates must be an array" };
	const candidates: JointVerdict[] = [];
	for (const [index, value] of args.candidates.entries()) {
		if (value === null || typeof value !== "object" || Array.isArray(value)) {
			return { ok: false, error: `joint verdict ${index} must be an object` };
		}
		const record = value as Record<string, unknown>;
		const id = typeof record.id === "string" ? record.id : "";
		if (!jointIds.includes(id)) return { ok: false, error: `unknown child id ${id}` };
		if (!isVerdict(record.verdict)) return { ok: false, error: `child ${id} has an invalid verdict` };
		candidates.push({
			id,
			verdict: record.verdict,
			evidence: typeof record.evidence === "string" ? record.evidence : "",
		});
	}
	for (const id of jointIds) {
		if (!candidates.some((candidate) => candidate.id === id)) {
			return { ok: false, error: `child ${id} is missing from the submission` };
		}
	}

	let newCandidates: NewCandidateSubmission[] | undefined;
	if (args.newCandidates !== undefined) {
		if (!Array.isArray(args.newCandidates)) return { ok: false, error: "newCandidates must be an array" };
		if (args.newCandidates.length > 10) return { ok: false, error: "submit at most 10 new candidates" };
		newCandidates = [];
		for (const [index, value] of args.newCandidates.entries()) {
			if (value === null || typeof value !== "object" || Array.isArray(value)) {
				return { ok: false, error: `new candidate ${index} must be an object` };
			}
			const record = value as Record<string, unknown>;
			const definition = typeof record.definition === "string" ? record.definition.trim() : "";
			if (definition.length === 0) return { ok: false, error: `new candidate ${index} has no definition` };
			const evidence = typeof record.evidence === "string" ? record.evidence.trim() : "";
			if (evidence.length === 0) return { ok: false, error: `new candidate ${index} has no evidence` };
			const check = checkOneSentence(definition);
			if (!check.ok) {
				return { ok: false, error: `new candidate ${index}: ${check.reasons.join("; ")}` };
			}
			newCandidates.push({ definition, evidence });
		}
		if (newCandidates.length > 0 && args.verdict !== "fail") {
			return { ok: false, error: "a parent that finds an uncovered failure mode must submit a fail verdict" };
		}
	}

	let retirementVerdicts: DdogVerdict[] | undefined;
	if (retirementCaseCount > 0) {
		if (!Array.isArray(args.retirementVerdicts) || args.retirementVerdicts.length !== retirementCaseCount) {
			return {
				ok: false,
				error: `retirementVerdicts must contain ${retirementCaseCount} verdicts, one per past failure`,
			};
		}
		retirementVerdicts = [];
		for (const value of args.retirementVerdicts) {
			if (!isVerdict(value)) return { ok: false, error: "each retirement verdict must be pass, fail, or inconclusive" };
			retirementVerdicts.push(value);
		}
	}

	return {
		ok: true,
		value: {
			verdict: args.verdict,
			evidence: typeof args.evidence === "string" ? args.evidence : "",
			candidates,
			...(newCandidates === undefined ? {} : { newCandidates }),
			...(retirementVerdicts === undefined ? {} : { retirementVerdicts }),
		},
	};
}

function retirementCasesFor(node: DdogNode): readonly Observation[] {
	if (node.kind !== "formal") return [];
	if (node.formal?.retirement === undefined && !shouldStartRetirement(node)) return [];
	const failures = (node.formal?.observations ?? []).filter((observation) => observation.verdict === "fail");
	return failures.length >= RETIREMENT_MIN_RUNS ? failures : [];
}

/**
 * Add pending children for failure modes the parent found beyond its existing
 * children. The new child records the artifact evidence as its trigger and a
 * fail observation, so the next run can judge it like any other candidate.
 */
export function appendNewCandidates(
	graph: DdogGraph,
	parentId: string,
	candidates: readonly NewCandidateSubmission[],
	runId: string,
	at: string,
): { readonly graph: DdogGraph; readonly added: readonly NewCandidateResult[] } {
	const parent = graph.nodes[parentId];
	if (parent === undefined) throw new Error(`unknown parent ${parentId}`);
	const nodes: Record<string, DdogNode> = { ...graph.nodes };
	const used = new Set(Object.keys(nodes));
	const definitions = new Set(graphNodes(graph).map((node) => node.definition.replace(/\s+/g, " ").trim()));
	let counter = 1;
	const added: NewCandidateResult[] = [];
	for (const candidate of candidates) {
		const definition = candidate.definition.trim();
		const check = checkOneSentence(definition);
		if (!check.ok) throw new Error(`new candidate is invalid: ${check.reasons.join("; ")}`);
		const key = definition.replace(/\s+/g, " ").trim();
		if (definitions.has(key)) throw new Error(`new candidate duplicates an existing child: ${definition}`);
		definitions.add(key);
		while (used.has(`candidate-${counter}`)) counter += 1;
		const id = `candidate-${counter}`;
		used.add(id);
		nodes[id] = {
			id,
			definition,
			kind: "candidate",
			parentId,
			level: parent.level + 1,
			createdAt: at,
			candidate: {
				source: "production",
				failureDescription: candidate.evidence,
				trigger: candidate.evidence,
				observations: [{ runId, at, verdict: "fail", evidence: candidate.evidence }],
			},
		};
		added.push({ id, definition });
	}
	return { graph: { ...graph, updatedAt: at, nodes }, added };
}

async function judgeNode(
	options: RunDdogOptions,
	graph: DdogGraph,
	runId: string,
	nodeId: string,
): Promise<{ readonly graph: DdogGraph; readonly result: NodeRunResult }> {
	const node = graph.nodes[nodeId];
	if (node === undefined) throw new Error(`unknown node ${nodeId}`);
	const candidates = childrenOf(graph, nodeId).filter((child) => child.kind === "candidate");
	const formalChildren = childrenOf(graph, nodeId).filter((child) => child.kind === "formal");
	const retired = childrenOf(graph, nodeId).filter((child) => child.kind === "retired");
	const jointChildren = [...candidates, ...retired];
	const jointIds = jointChildren.map((child) => child.id);
	const retirementCases = retirementCasesFor(node);
	const rootSlots = node.level === 0 ? (graph.rootSlots ?? []) : [];
	const slotCandidates =
		node.level === 0
			? [...new Set(rootSlots.flatMap((slot) => slot.candidates))]
					.map((id) => graph.nodes[id])
					.filter((candidate): candidate is DdogNode => candidate !== undefined)
			: [];
	const deeperSlotCandidates = slotCandidates.filter((candidate) => !jointIds.includes(candidate.id));
	const brief = [
		`父节点 id：${node.id}`,
		`父节点 level：${node.level}`,
		`父节点定义：${node.definition}`,
		`本次运行的交付物：${options.artifactFile ?? "项目目录中的交付物"}`,
		"",
		...(rootSlots.length === 0
			? []
			: [
					"根定义槽位覆盖：",
					rootSlots
						.map(
							(slot) =>
								`- ${slot.slot} -> ${slot.candidates
									.map((id) => {
										const candidate = graph.nodes[id];
										return candidate === undefined ? id : `${id} [L${candidate.level}] ${candidate.definition}`;
									})
									.join("；")}`,
						)
						.join("\n"),
					"",
				]),
		...(deeperSlotCandidates.length === 0
			? []
			: [
					"根槽位引用的更深候选（root 会话不单独判定，但用于检查槽位覆盖）：",
					deeperSlotCandidates
						.map((candidate) => `- ${candidate.id} [L${candidate.level}]：${candidate.definition}`)
						.join("\n"),
					"",
				]),
		"候选子节点：",
		candidates.length === 0
			? "（没有）"
			: candidates.map((candidate) => `- ${candidate.id} [L${candidate.level}]：${candidate.definition}`).join("\n"),
		...(formalChildren.length === 0
			? []
			: [
					"",
					"正式子项（独立判定；这里只用于检查新失败方式是否已被覆盖，不在本次 candidates 里）：",
					formalChildren.map((child) => `- ${child.id} [L${child.level}]：${child.definition}`).join("\n"),
				]),
		...(retired.length === 0
			? []
			: [
					"",
					"退休节点（只在父节点判定）：",
					retired.map((child) => `- ${child.id} [L${child.level}]：${child.definition}`).join("\n"),
				]),
		...(retirementCases.length === 0
			? []
			: [
					"",
					"过往失败案例（按顺序，给每个案例一个 retirementVerdicts 项）：",
					retirementCases.map((failure, index) => `${index + 1}. ${failure.evidence ?? "（没有证据文本）"}`).join("\n"),
				]),
		"",
		"本次运行的交付物在项目目录中。按父节点 prompt 判断父节点、每个候选和退休节点，然后调用 ddog_submit_parent_verdict。",
	].join("\n");
	const submission = await runStructuredAgent<ParentSubmission>({
		projectDir: options.projectDir,
		ompBin: options.ompBin,
		systemPrompt: await loadDdogPrompt("parent"),
		prompt: brief,
		purpose: `run-${nodeId}`,
		toolName: "ddog_submit_parent_verdict",
		toolDescription: "Submit the parent verdict, one verdict per joint child, and one verdict per past failure.",
		parameters: PARENT_TOOL_PARAMETERS,
		parse: (args) => parseParentSubmission(args, jointIds, retirementCases.length),
		timeoutMs: options.timeoutMs,
		...(options.model === undefined ? {} : { model: options.model }),
		...(options.thinking === undefined ? {} : { thinking: options.thinking }),
	});
	let updated = graph;
	for (const child of submission.candidates) {
		updated = applyObservation(updated, child.id, {
			runId,
			at: nowIso(),
			verdict: child.verdict,
			...(child.evidence.length === 0 ? {} : { evidence: child.evidence }),
		});
	}
	if (node.kind === "formal") {
		updated = applyObservation(updated, node.id, {
			runId,
			at: nowIso(),
			verdict: submission.verdict,
			...(submission.evidence.length === 0 ? {} : { evidence: submission.evidence }),
		});
		if (retirementCases.length > 0 && submission.retirementVerdicts !== undefined) {
			const latest = updated.nodes[node.id];
			if (latest?.formal?.retirement !== undefined) {
				updated = applyRetirement(
					updated,
					node.id,
					submission.retirementVerdicts,
					retirementCases.map(() => "fail"),
				);
			}
		}
	}
	const appended =
		submission.newCandidates === undefined
			? { graph: updated, added: [] as NewCandidateResult[] }
			: appendNewCandidates(updated, node.id, submission.newCandidates, runId, nowIso());
	updated = appended.graph;
	return {
		graph: updated,
		result: {
			id: node.id,
			verdict: submission.verdict,
			evidence: submission.evidence,
			candidates: submission.candidates,
			newCandidates: appended.added,
			...(submission.retirementVerdicts === undefined ? {} : { retirementVerdicts: submission.retirementVerdicts }),
		},
	};
}

export async function runDdog(options: RunDdogOptions): Promise<DdogRunResult> {
	let graph = await loadDdogGraph(options.projectDir);
	const plan = buildDdogPlan(graph);
	const targets = [...new Set([graph.root, ...plan.independentGoals])];
	const runId = randomUUID();
	const results: NodeRunResult[] = [];
	for (const target of targets) {
		const judged = await judgeNode(options, graph, runId, target);
		graph = judged.graph;
		results.push(judged.result);
		await saveDdogGraph(options.projectDir, graph);
	}
	const rootResult = results.find((result) => result.id === graph.root);
	return {
		runId,
		graph,
		rootVerdict: rootResult?.verdict ?? "inconclusive",
		results,
	};
}

export function formatDdogRun(result: DdogRunResult): string {
	const lines = [`ddog run ${result.runId}`, `root: ${result.rootVerdict}`, "", "nodes:"];
	for (const node of result.results) {
		lines.push(`- ${node.id} | ${node.verdict} | ${node.evidence}`);
		for (const child of node.candidates) {
			lines.push(`  - ${child.id} | ${child.verdict} | ${child.evidence}`);
		}
		for (const child of node.newCandidates) {
			lines.push(`  new: ${child.id} | ${child.definition}`);
		}
		if (node.retirementVerdicts !== undefined) {
			lines.push(`  retirement: ${node.retirementVerdicts.join(", ")}`);
		}
	}
	lines.push("", `graph nodes: ${graphNodes(result.graph).length}`);
	return lines.join("\n");
}
