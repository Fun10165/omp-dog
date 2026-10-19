/** The run plan: formal goals run independently; candidates are judged by their parent. */

import type { DdogGraph } from "./model.ts";
import { childrenOf, graphNodes } from "./model.ts";

export interface ParentJudgment {
	readonly parentId: string;
	readonly candidateIds: readonly string[];
	readonly retiredIds: readonly string[];
}

export interface DdogPlan {
	/** Formal children get their own verifier session. */
	readonly independentGoals: readonly string[];
	/** Parents with candidates judge those candidates inside their own session. */
	readonly parentJudgments: readonly ParentJudgment[];
}

export function buildDdogPlan(graph: DdogGraph): DdogPlan {
	const independentGoals = graphNodes(graph)
		.filter((node) => node.kind === "formal")
		.map((node) => node.id)
		.sort();
	const parentJudgments: ParentJudgment[] = [];
	for (const parent of graphNodes(graph)) {
		if (parent.kind !== "root" && parent.kind !== "formal") continue;
		const candidateIds = childrenOf(graph, parent.id)
			.filter((node) => node.kind === "candidate")
			.map((node) => node.id)
			.sort();
		const retiredIds = childrenOf(graph, parent.id)
			.filter((node) => node.kind === "retired")
			.map((node) => node.id)
			.sort();
		if (candidateIds.length > 0 || retiredIds.length > 0) {
			parentJudgments.push({ parentId: parent.id, candidateIds, retiredIds });
		}
	}
	parentJudgments.sort((left, right) => left.parentId.localeCompare(right.parentId));
	return { independentGoals, parentJudgments };
}
