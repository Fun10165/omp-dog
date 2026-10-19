/** GAN generator path: examples become an explicit tree of candidate nodes. */

import { readFile } from "node:fs/promises";
import { checkOneSentence } from "./definition.ts";
import { childrenOf } from "./model.ts";
import type { DdogGraph, DdogNode, FailureSource } from "./model.ts";
import { loadDdogGraph, nowIso, saveDdogGraph } from "./persistence.ts";
import { loadDdogPrompt } from "./prompts.ts";
import { runStructuredAgent } from "./rpc-agent.ts";

export interface ExpandDdogOptions {
	readonly projectDir: string;
	readonly parentId: string;
	readonly source: FailureSource;
	readonly inputFile: string;
	readonly ompBin: string;
	readonly timeoutMs: number;
	readonly model?: string;
	readonly thinking?: string;
}

export interface ExpansionNode {
	readonly key: string;
	readonly definition: string;
	readonly parent: string;
	readonly level: number;
	/** 1-based index of the non-empty example line that triggered this node. */
	readonly exampleIndex: number;
	/** Excerpt copied from that example line. */
	readonly trigger: string;
	readonly rationale: string;
}

export interface RootSlotSubmission {
	readonly slot: string;
	readonly candidates: readonly string[];
}

export interface ExpansionSubmission {
	readonly nodes: readonly ExpansionNode[];
	/** Required when the parent is the root: every conjunct must be covered. */
	readonly rootSlots?: readonly RootSlotSubmission[];
}

const EXPANSION_TOOL_PARAMETERS = {
	type: "object",
	properties: {
		nodes: {
			type: "array",
			minItems: 1,
			maxItems: 20,
			items: {
				type: "object",
				properties: {
					key: { type: "string" },
					definition: { type: "string" },
					parent: { type: "string" },
					level: { type: "integer", minimum: 1 },
					exampleIndex: { type: "integer", minimum: 1 },
					trigger: { type: "string" },
					rationale: { type: "string" },
				},
				required: ["key", "definition", "parent", "level", "exampleIndex", "trigger"],
				additionalProperties: false,
			},
		},
		rootSlots: {
			type: "array",
			items: {
				type: "object",
				properties: {
					slot: { type: "string" },
					candidates: { type: "array", minItems: 1, items: { type: "string" } },
				},
				required: ["slot", "candidates"],
				additionalProperties: false,
			},
		},
	},
	required: ["nodes"],
	additionalProperties: false,
} as const;

function isExpansionNode(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate a submitted tree. Every node names its direct parent and its level;
 * levels are checked against the parent chain, so a path that skips an
 * intermediate abstraction is rejected. Siblings do not have to cover a level.
 */
export function parseExpansionSubmission(
	args: Record<string, unknown>,
	parentId: string,
	parentLevel: number,
	examples: readonly string[],
	knownIds: readonly string[] = [],
): { readonly ok: true; readonly value: ExpansionSubmission } | { readonly ok: false; readonly error: string } {
	if (examples.length === 0) return { ok: false, error: "examples must be non-empty" };
	if (!Array.isArray(args.nodes) || args.nodes.length === 0) {
		return { ok: false, error: "nodes must be a non-empty array" };
	}
	if (args.nodes.length > 20) return { ok: false, error: "submit at most 20 nodes" };
	const nodes: ExpansionNode[] = [];
	const byKey = new Map<string, ExpansionNode>();
	for (const [index, value] of args.nodes.entries()) {
		if (!isExpansionNode(value)) return { ok: false, error: `node ${index} must be an object` };
		const key = typeof value.key === "string" ? value.key.trim() : "";
		if (key.length === 0) return { ok: false, error: `node ${index} has no key` };
		if (key === parentId) return { ok: false, error: `node key ${key} collides with the parent` };
		if (knownIds.includes(key)) return { ok: false, error: `node key ${key} collides with an existing node` };
		if (byKey.has(key)) return { ok: false, error: `duplicate node key ${key}` };
		const definition = typeof value.definition === "string" ? value.definition.trim() : "";
		if (definition.length === 0) return { ok: false, error: `node ${key} has no definition` };
		const parent = typeof value.parent === "string" ? value.parent.trim() : "";
		if (parent.length === 0) return { ok: false, error: `node ${key} has no parent` };
		const level = typeof value.level === "number" && Number.isInteger(value.level) ? value.level : Number.NaN;
		if (!Number.isInteger(level) || level < 1) return { ok: false, error: `node ${key} has an invalid level` };
		const exampleIndex =
			typeof value.exampleIndex === "number" && Number.isInteger(value.exampleIndex) ? value.exampleIndex : Number.NaN;
		if (!Number.isInteger(exampleIndex) || exampleIndex < 1 || exampleIndex > examples.length) {
			return { ok: false, error: `node ${key} has an exampleIndex outside 1..${examples.length}` };
		}
		const trigger = typeof value.trigger === "string" ? value.trigger.trim() : "";
		if (trigger.length === 0) return { ok: false, error: `node ${key} has no trigger` };
		const exampleLine = (examples[exampleIndex - 1] ?? "").replace(/\s+/g, " ").trim();
		if (!exampleLine.includes(trigger.replace(/\s+/g, " ").trim())) {
			return { ok: false, error: `node ${key} trigger is not present in example ${exampleIndex}` };
		}
		const node: ExpansionNode = {
			key,
			definition,
			parent,
			level,
			exampleIndex,
			trigger,
			rationale: typeof value.rationale === "string" ? value.rationale : "",
		};
		nodes.push(node);
		byKey.set(key, node);
	}

	const levels = new Map<string, number>();
	const visiting = new Set<string>();
	const resolveLevel = (
		key: string,
	): { readonly ok: true; readonly level: number } | { readonly ok: false; readonly error: string } => {
		const cached = levels.get(key);
		if (cached !== undefined) return { ok: true, level: cached };
		const node = byKey.get(key);
		if (node === undefined) return { ok: false, error: `unknown node ${key}` };
		if (visiting.has(key)) return { ok: false, error: `parent cycle at ${key}` };
		visiting.add(key);
		let parentLevelValue: number;
		if (node.parent === parentId) {
			parentLevelValue = parentLevel;
		} else {
			if (!byKey.has(node.parent)) {
				return { ok: false, error: `node ${key} has unknown parent ${node.parent}` };
			}
			const parentResult = resolveLevel(node.parent);
			if (!parentResult.ok) return parentResult;
			parentLevelValue = parentResult.level;
		}
		visiting.delete(key);
		const expected = parentLevelValue + 1;
		if (node.level !== expected) {
			return { ok: false, error: `node ${key} has level ${node.level}; expected ${expected}` };
		}
		levels.set(key, expected);
		return { ok: true, level: expected };
	};

	for (const node of nodes) {
		const result = resolveLevel(node.key);
		if (!result.ok) return result;
	}

	let rootSlots: RootSlotSubmission[] | undefined;
	if (args.rootSlots !== undefined) {
		if (parentLevel !== 0) return { ok: false, error: "rootSlots are only allowed when expanding the root" };
		if (!Array.isArray(args.rootSlots) || args.rootSlots.length === 0) {
			return { ok: false, error: "rootSlots must be a non-empty array" };
		}
		rootSlots = [];
		for (const [index, value] of args.rootSlots.entries()) {
			if (value === null || typeof value !== "object" || Array.isArray(value)) {
				return { ok: false, error: `root slot ${index} must be an object` };
			}
			const record = value as Record<string, unknown>;
			const slot = typeof record.slot === "string" ? record.slot.trim() : "";
			if (slot.length === 0) return { ok: false, error: `root slot ${index} has no text` };
			if (!Array.isArray(record.candidates) || record.candidates.length === 0) {
				return { ok: false, error: `root slot ${index} has no candidates` };
			}
			const candidates: string[] = [];
			for (const candidate of record.candidates) {
				if (typeof candidate !== "string" || candidate.trim().length === 0) {
					return { ok: false, error: `root slot ${index} has an empty candidate key` };
				}
				const key = candidate.trim();
				if (!byKey.has(key) && !knownIds.includes(key)) {
					return { ok: false, error: `root slot ${index} references unknown key ${key}` };
				}
				if (!candidates.includes(key)) candidates.push(key);
			}
			rootSlots.push({ slot, candidates });
		}
	} else if (parentLevel === 0) {
		return { ok: false, error: "rootSlots are required when expanding the root" };
	}

	return { ok: true, value: { nodes, ...(rootSlots === undefined ? {} : { rootSlots }) } };
}

export async function expandDdog(
	options: ExpandDdogOptions,
): Promise<{ readonly graph: DdogGraph; readonly added: readonly string[] }> {
	const graph = await loadDdogGraph(options.projectDir);
	const parent = graph.nodes[options.parentId];
	if (parent === undefined) throw new Error(`unknown parent ${options.parentId}`);
	const failureText = await readFile(options.inputFile, "utf8");
	if (failureText.trim().length === 0) throw new Error(`failure file ${options.inputFile} is empty`);
	const exampleLines = failureText
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	const existing = childrenOf(graph, parent.id).filter((node) => node.kind !== "retired");
	const numberedExamples = exampleLines.map((line, index) => `${index + 1}. ${line}`).join("\n");
	const rootSlotInstruction =
		parent.level === 0
			? "\n根槽位：父节点是 root。额外提交 rootSlots，把根定义拆成合取项；每个 slot 的 candidates 写覆盖它的提交 key 或现有子节点 id。每个槽位至少有一个候选；没有就先生成。"
			: "";
	const brief = `父节点 id：${parent.id}
父节点类型：${parent.kind}
父节点 level：${parent.level}
父节点定义：${parent.definition}

不要预设总层数。每个提交节点必须给出 key、definition、parent、level、exampleIndex、trigger；parent 是父节点 id 或本次提交的另一个 key；level 必须等于 parent.level + 1；所有节点必须能沿 parent 链走到父节点。不要补全同层所有节点，只提交例子支持的路径。中间节点可以先建出来，再把更具体的候选挂在它下面。

exampleIndex 是下面例子的编号（从 1 开始）；trigger 必须是该编号行里出现的原文摘录，用来把候选追溯到具体例子。${rootSlotInstruction}

现有子节点：
${existing.length === 0 ? "（没有）" : existing.map((node) => `- ${node.id} [L${node.level}]：${node.definition}`).join("\n")}

失败来源：${options.source}
实际例子（每行一条，编号从 1 开始）：
${numberedExamples}

按生成方 prompt 提交一个节点树，然后调用 ddog_submit_candidates。`;
	const systemPrompt = await loadDdogPrompt("expand");
	const submission = await runStructuredAgent<ExpansionSubmission>({
		projectDir: options.projectDir,
		ompBin: options.ompBin,
		systemPrompt,
		prompt: brief,
		purpose: "expand",
		toolName: "ddog_submit_candidates",
		toolDescription: "Submit a candidate tree; every node states its direct parent and abstraction level.",
		parameters: EXPANSION_TOOL_PARAMETERS,
		parse: (args) =>
			parseExpansionSubmission(
				args,
				parent.id,
				parent.level,
				exampleLines,
				existing.map((node) => node.id),
			),
		timeoutMs: options.timeoutMs,
		...(options.model === undefined ? {} : { model: options.model }),
		...(options.thinking === undefined ? {} : { thinking: options.thinking }),
	});

	const nodes: Record<string, DdogNode> = { ...graph.nodes };
	const used = new Set(Object.keys(nodes));
	let counter = 1;
	const allocateId = (): string => {
		while (used.has(`candidate-${counter}`)) counter += 1;
		const id = `candidate-${counter}`;
		used.add(id);
		return id;
	};
	const idByKey = new Map<string, string>();
	for (const node of submission.nodes) idByKey.set(node.key, allocateId());

	const added: string[] = [];
	const at = nowIso();
	for (const node of submission.nodes) {
		const check = checkOneSentence(node.definition);
		if (!check.ok) throw new Error(`candidate ${node.key} is invalid: ${check.reasons.join("; ")}`);
		const id = idByKey.get(node.key);
		if (id === undefined) throw new Error(`candidate ${node.key} has no allocated id`);
		const parentId = node.parent === parent.id ? parent.id : idByKey.get(node.parent);
		if (parentId === undefined) throw new Error(`candidate ${node.key} has an unresolved parent ${node.parent}`);
		nodes[id] = {
			id,
			definition: node.definition,
			kind: "candidate",
			parentId,
			level: node.level,
			createdAt: at,
			candidate: {
				source: options.source,
				failureDescription: failureText,
				exampleIndex: node.exampleIndex,
				trigger: node.trigger,
				observations: [],
			},
		};
		added.push(id);
	}
	const rootSlots = submission.rootSlots?.map((slot) => ({
		slot: slot.slot,
		candidates: slot.candidates.map((key) => idByKey.get(key) ?? key),
	}));
	const updated: DdogGraph = {
		...graph,
		updatedAt: nowIso(),
		nodes,
		...(rootSlots === undefined ? {} : { rootSlots }),
	};
	await saveDdogGraph(options.projectDir, updated);
	return { graph: updated, added };
}
