/** Human-readable status for one dynamic DoG graph. */

import type { DdogGraph } from "./model.ts";
import { graphNodes } from "./model.ts";

export function formatDdogStatus(graph: DdogGraph): string {
	const root = graph.nodes[graph.root];
	if (root === undefined) throw new Error(`root ${graph.root} is missing`);
	const nodes = [...graphNodes(graph)].sort((left, right) => {
		if (left.level !== right.level) return left.level - right.level;
		const leftParent = left.parentId ?? "";
		const rightParent = right.parentId ?? "";
		if (leftParent !== rightParent) {
			return leftParent.localeCompare(rightParent, undefined, { numeric: true });
		}
		if (left.createdAt !== right.createdAt) return left.createdAt.localeCompare(right.createdAt);
		return left.id.localeCompare(right.id, undefined, { numeric: true });
	});
	const count = (kind: string): number => nodes.filter((node) => node.kind === kind).length;
	const rootSlots = graph.rootSlots ?? [];
	const lines = [
		`ddog ${graph.id}`,
		`root: ${root.id}`,
		`definition: ${root.definition}`,
		`nodes: ${nodes.length}`,
		`candidates: ${count("candidate")}`,
		`formal: ${count("formal")}`,
		`retired: ${count("retired")}`,
		"",
		...(rootSlots.length === 0
			? []
			: ["root slots:", ...rootSlots.map((slot) => `- ${slot.slot} -> ${slot.candidates.join(", ")}`), ""]),
		...nodes.map((node) => `- [L${node.level}] ${node.id} [${node.kind}] ${node.definition}`),
	];
	return lines.join("\n");
}
