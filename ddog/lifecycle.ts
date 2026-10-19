/** Candidate promotion, formal-child retirement, and the cross-entropy consistency test. */

import type { DdogGraph, DdogNode, DdogVerdict, Observation } from "./model.ts";
import { nowIso } from "./persistence.ts";

export const PROMOTION_FAILURES = 2;
export const PROMOTION_FAILURE_RATE = 0.2;
export const RETIREMENT_SUCCESS_RATE = 0.9;
export const RETIREMENT_CONSISTENCY = 0.8;
export const RETIREMENT_MIN_RUNS = 5;

export interface RateStats {
	readonly total: number;
	readonly pass: number;
	readonly fail: number;
	readonly rate: number;
}

export function verdictStats(observations: readonly Observation[]): RateStats {
	const decisive = observations.filter((observation) => observation.verdict !== "inconclusive");
	const pass = decisive.filter((observation) => observation.verdict === "pass").length;
	const fail = decisive.filter((observation) => observation.verdict === "fail").length;
	const total = decisive.length;
	return { total, pass, fail, rate: total === 0 ? 0 : fail / total };
}

/** A candidate becomes formal only after more than two failures and a failure rate above 20%. */
export function shouldPromote(node: DdogNode): boolean {
	if (node.kind !== "candidate") return false;
	const stats = verdictStats(node.candidate?.observations ?? []);
	return stats.fail > PROMOTION_FAILURES && stats.rate > PROMOTION_FAILURE_RATE;
}

/** A formal child with more than 90% successes starts the retirement evaluation. */
export function shouldStartRetirement(node: DdogNode): boolean {
	if (node.kind !== "formal") return false;
	if (node.formal?.retirement !== undefined) return false;
	const stats = verdictStats(node.formal?.observations ?? []);
	return stats.total > 0 && stats.pass / stats.total > RETIREMENT_SUCCESS_RATE;
}

/**
 * Binary cross-entropy between the child's historical verdict distribution and
 * the parent's joint verdict distribution. `1` means identical, `0` means the
 * parent is no better than an opposite predictor. Inconclusive pairs are
 * discarded; fewer than five decisive pairs is not enough evidence.
 */
export function crossEntropyConsistency(
	parentVerdicts: readonly DdogVerdict[],
	childVerdicts: readonly DdogVerdict[],
): number | undefined {
	const pairs: Array<readonly [DdogVerdict, DdogVerdict]> = [];
	for (let index = 0; index < Math.min(parentVerdicts.length, childVerdicts.length); index++) {
		const parent = parentVerdicts[index];
		const child = childVerdicts[index];
		if (parent === undefined || child === undefined) continue;
		if (parent === "inconclusive" || child === "inconclusive") continue;
		pairs.push([parent, child]);
	}
	if (pairs.length < RETIREMENT_MIN_RUNS) return undefined;
	const parentPass = pairs.filter(([parent]) => parent === "pass").length / pairs.length;
	const childPass = pairs.filter(([, child]) => child === "pass").length / pairs.length;
	const clamp = (value: number): number => Math.min(1 - 1e-9, Math.max(1e-9, value));
	const q = clamp(parentPass);
	const p = clamp(childPass);
	const entropy = -(p * Math.log2(q) + (1 - p) * Math.log2(1 - q));
	return Math.max(0, Math.min(1, 1 - entropy));
}

export function applyObservation(graph: DdogGraph, nodeId: string, observation: Observation): DdogGraph {
	const node = graph.nodes[nodeId];
	if (node === undefined) throw new Error(`unknown node ${nodeId}`);
	const updatedAt = nowIso();
	if (node.kind === "candidate") {
		const candidate = node.candidate;
		if (candidate === undefined) throw new Error(`candidate ${nodeId} has no candidate state`);
		const observations = [...candidate.observations, observation];
		const updated: DdogNode = {
			...node,
			candidate: { ...candidate, observations },
		};
		if (shouldPromote(updated)) {
			const promoted: DdogNode = {
				...updated,
				kind: "formal",
				candidate: undefined,
				formal: {
					observations,
					...(candidate.exampleIndex === undefined ? {} : { exampleIndex: candidate.exampleIndex }),
					...(candidate.trigger === undefined ? {} : { trigger: candidate.trigger }),
				},
			};
			return { ...graph, updatedAt, nodes: { ...graph.nodes, [nodeId]: promoted } };
		}
		return { ...graph, updatedAt, nodes: { ...graph.nodes, [nodeId]: updated } };
	}
	if (node.kind === "formal") {
		const formal = node.formal ?? { observations: [] };
		const observations = [...formal.observations, observation];
		const formalState = { ...formal, observations };
		const base: DdogNode = { ...node, formal: formalState };
		const updated: DdogNode = shouldStartRetirement(base)
			? { ...base, formal: { ...formalState, retirement: { startedAt: updatedAt, jointVerdicts: [] } } }
			: base;
		return { ...graph, updatedAt, nodes: { ...graph.nodes, [nodeId]: updated } };
	}
	if (node.kind === "retired") {
		const formal = node.formal ?? { observations: [] };
		const observations = [...formal.observations, observation];
		return {
			...graph,
			updatedAt,
			nodes: { ...graph.nodes, [nodeId]: { ...node, formal: { ...formal, observations } } },
		};
	}
	throw new Error(`node ${nodeId} is ${node.kind} and cannot accept observations`);
}

export function applyRetirement(
	graph: DdogGraph,
	nodeId: string,
	jointVerdicts: readonly DdogVerdict[],
	childVerdicts?: readonly DdogVerdict[],
): DdogGraph {
	const node = graph.nodes[nodeId];
	if (node === undefined) throw new Error(`unknown node ${nodeId}`);
	if (node.kind !== "formal" || node.formal === undefined) throw new Error(`node ${nodeId} is not formal`);
	const retirement = node.formal.retirement;
	if (retirement === undefined) throw new Error(`node ${nodeId} has not started retirement`);
	const verdicts = childVerdicts ?? node.formal.observations.map((observation) => observation.verdict);
	const consistency = crossEntropyConsistency(jointVerdicts, verdicts);
	if (consistency === undefined) {
		throw new Error(`node ${nodeId} needs at least ${RETIREMENT_MIN_RUNS} paired verdicts`);
	}
	const nextRetirement = {
		...retirement,
		jointVerdicts,
		consistency,
		...(consistency > RETIREMENT_CONSISTENCY ? { retiredAt: nowIso() } : {}),
	};
	const updated: DdogNode =
		consistency > RETIREMENT_CONSISTENCY
			? { ...node, kind: "retired", formal: { observations: node.formal.observations, retirement: nextRetirement } }
			: { ...node, formal: { ...node.formal, retirement: nextRetirement } };
	return { ...graph, updatedAt: nowIso(), nodes: { ...graph.nodes, [nodeId]: updated } };
}
