/** Dynamic DoG model: nodes, candidates, observations, and retirement state. */

import { isRecord } from "../core/model.ts";

export const DDOG_SCHEMA_VERSION = "0.1" as const;

export type DdogVerdict = "pass" | "fail" | "inconclusive";
export type FailureSource = "production" | "simulation";
export type DdogNodeKind = "root" | "formal" | "candidate" | "retired";

export interface Observation {
	readonly runId: string;
	readonly at: string;
	readonly verdict: DdogVerdict;
	readonly evidence?: string;
}

export interface CandidateState {
	readonly source: FailureSource;
	readonly failureDescription: string;
	/** 1-based index of the non-empty example line that triggered this candidate. */
	readonly exampleIndex?: number;
	/** Excerpt copied from that example line. */
	readonly trigger?: string;
	readonly observations: readonly Observation[];
}

export interface RootSlot {
	/** One conjunct of the root definition. */
	readonly slot: string;
	/** Candidate ids whose paths cover this conjunct. */
	readonly candidates: readonly string[];
}

export interface RetirementState {
	readonly startedAt: string;
	readonly jointVerdicts: readonly DdogVerdict[];
	readonly consistency?: number;
	readonly retiredAt?: string;
}

export interface FormalState {
	readonly observations: readonly Observation[];
	/** Carried over from the candidate state on promotion. */
	readonly exampleIndex?: number;
	readonly trigger?: string;
	readonly retirement?: RetirementState;
}

export interface DdogNode {
	readonly id: string;
	readonly definition: string;
	readonly kind: DdogNodeKind;
	readonly parentId: string | null;
	/** Root is level 0; every other node is its parent's level plus one. */
	readonly level: number;
	readonly createdAt: string;
	readonly candidate?: CandidateState;
	readonly formal?: FormalState;
}

export interface DdogGraph {
	readonly schemaVersion: typeof DDOG_SCHEMA_VERSION;
	readonly id: string;
	readonly root: string;
	readonly input: { readonly file: string; readonly text: string };
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly nodes: Record<string, DdogNode>;
	/** Conjuncts of the root definition and the candidates that cover them. */
	readonly rootSlots?: readonly RootSlot[];
}

const KINDS: readonly DdogNodeKind[] = ["root", "formal", "candidate", "retired"];

function isNode(value: unknown): value is DdogNode {
	if (!isRecord(value)) return false;
	if (typeof value.id !== "string" || value.id.length === 0) return false;
	if (typeof value.definition !== "string" || value.definition.trim().length === 0) return false;
	if (typeof value.kind !== "string" || !KINDS.includes(value.kind as DdogNodeKind)) return false;
	if (value.parentId !== null && typeof value.parentId !== "string") return false;
	if (typeof value.level !== "number" || !Number.isInteger(value.level) || value.level < 0) return false;
	if (typeof value.createdAt !== "string" || value.createdAt.length === 0) return false;
	return true;
}

function isRootSlot(value: unknown): value is RootSlot {
	if (!isRecord(value)) return false;
	if (typeof value.slot !== "string" || value.slot.trim().length === 0) return false;
	if (!Array.isArray(value.candidates) || value.candidates.length === 0) return false;
	return value.candidates.every((id) => typeof id === "string" && id.length > 0);
}

function isCandidateState(value: unknown): value is CandidateState {
	if (!isRecord(value)) return false;
	if (value.source !== "production" && value.source !== "simulation") return false;
	if (typeof value.failureDescription !== "string") return false;
	if (
		value.exampleIndex !== undefined &&
		(typeof value.exampleIndex !== "number" || !Number.isInteger(value.exampleIndex) || value.exampleIndex < 1)
	) {
		return false;
	}
	if (value.trigger !== undefined && (typeof value.trigger !== "string" || value.trigger.trim().length === 0)) {
		return false;
	}
	return Array.isArray(value.observations);
}

export function isDdogGraph(value: unknown): value is DdogGraph {
	if (!isRecord(value)) return false;
	if (value.schemaVersion !== DDOG_SCHEMA_VERSION) return false;
	if (typeof value.id !== "string" || value.id.length === 0) return false;
	if (typeof value.root !== "string" || value.root.length === 0) return false;
	if (!isRecord(value.input) || typeof value.input.file !== "string" || typeof value.input.text !== "string")
		return false;
	if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") return false;
	if (!isRecord(value.nodes)) return false;
	const typed: Record<string, DdogNode> = {};
	for (const [id, node] of Object.entries(value.nodes)) {
		if (!isNode(node) || node.id !== id) return false;
		typed[id] = node;
	}
	const root = typed[value.root];
	if (root === undefined || root.kind !== "root" || root.parentId !== null || root.level !== 0) return false;
	for (const node of Object.values(typed)) {
		if (node.candidate !== undefined && !isCandidateState(node.candidate)) return false;
		if (node.id === value.root) continue;
		if (node.parentId === null) return false;
		const parent = typed[node.parentId];
		if (parent === undefined || node.level !== parent.level + 1) return false;
	}
	if (value.rootSlots !== undefined) {
		if (!Array.isArray(value.rootSlots) || value.rootSlots.length === 0) return false;
		for (const slot of value.rootSlots) {
			if (!isRootSlot(slot)) return false;
			for (const id of slot.candidates) {
				if (typed[id] === undefined) return false;
			}
		}
	}
	return true;
}

export function graphNodes(graph: DdogGraph): readonly DdogNode[] {
	return Object.values(graph.nodes);
}

export function childrenOf(graph: DdogGraph, parentId: string): readonly DdogNode[] {
	return graphNodes(graph).filter((node) => node.parentId === parentId);
}
