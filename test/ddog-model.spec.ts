import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkDefinition } from "../ddog/definition.ts";
import { parseExpansionSubmission } from "../ddog/feedback.ts";
import { createRootGraph } from "../ddog/init.ts";
import {
	applyObservation,
	applyRetirement,
	crossEntropyConsistency,
	shouldPromote,
	shouldStartRetirement,
	verdictStats,
} from "../ddog/lifecycle.ts";
import { DDOG_SCHEMA_VERSION, isDdogGraph } from "../ddog/model.ts";
import type { DdogGraph, DdogNode, DdogVerdict, Observation } from "../ddog/model.ts";
import { loadDdogGraph, saveDdogGraph } from "../ddog/persistence.ts";
import { buildDdogPlan } from "../ddog/plan.ts";
import { appendNewCandidates, parseParentSubmission } from "../ddog/run.ts";
import { formatDdogStatus } from "../ddog/status.ts";

const roots: string[] = [];
const AT = "2026-10-18T00:00:00.000Z";
const INPUT = "为学术论文写一个质量验收门禁：读者只读论文就能相信并使用作者的核心判断。";
const DEFINITION = "学术论文是一种用可复核证据让读者相信并采用作者核心判断的论证文本。";

async function testRoot(): Promise<string> {
	await mkdir(join(process.cwd(), ".dog-test"), { recursive: true });
	const root = await mkdtemp(join(process.cwd(), ".dog-test", "ddog-test-"));
	roots.push(root);
	return root;
}

afterEach(async () => {
	await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

function observation(verdict: DdogVerdict, runId: string): Observation {
	return { runId, at: AT, verdict };
}

function rootNode(): DdogNode {
	return { id: "root", definition: DEFINITION, kind: "root", parentId: null, level: 0, createdAt: AT };
}

function formalNode(observations: readonly Observation[] = []): DdogNode {
	return {
		id: "formal",
		definition: "读者只读论文就能相信作者的核心判断。",
		kind: "formal",
		parentId: "root",
		level: 1,
		createdAt: AT,
		formal: { observations },
	};
}

function candidateNode(observations: readonly Observation[] = []): DdogNode {
	return {
		id: "candidate-1",
		definition: "读者能复述作者的核心判断。",
		kind: "candidate",
		parentId: "root",
		level: 1,
		createdAt: AT,
		candidate: { source: "production", failureDescription: "一个真实的失败案例", observations },
	};
}

function graphOf(nodes: Record<string, DdogNode>): DdogGraph {
	return {
		schemaVersion: DDOG_SCHEMA_VERSION,
		id: "test",
		root: "root",
		input: { file: "input.md", text: INPUT },
		createdAt: AT,
		updatedAt: AT,
		nodes,
	};
}

describe("ddog definitions", () => {
	it("accepts a one-sentence defining proposition tied to the input", () => {
		const check = checkDefinition(DEFINITION, INPUT);
		expect(check.ok).toBe(true);
	});

	it("rejects a definition without a defining predicate or with two sentences", () => {
		expect(checkDefinition("学术论文很好。", INPUT).ok).toBe(false);
		expect(checkDefinition("学术论文是一种论证文本。它让读者相信作者的核心判断。", INPUT).ok).toBe(false);
	});
});

describe("ddog graph", () => {
	it("creates one root node pointing at itself", () => {
		const graph = createRootGraph("input.md", INPUT, DEFINITION);
		expect(Object.keys(graph.nodes)).toEqual(["root"]);
		expect(graph.nodes[graph.root]?.definition).toBe(DEFINITION);
		expect(graph.nodes[graph.root]?.level).toBe(0);
		expect(formatDdogStatus(graph)).toContain(DEFINITION);
	});

	it("rejects a skipped level or a broken parent path", () => {
		const base = createRootGraph("input.md", INPUT, DEFINITION);
		const skipped: DdogGraph = {
			...base,
			nodes: {
				...base.nodes,
				child: {
					id: "child",
					definition: "论文报告了方差。",
					kind: "candidate",
					parentId: "root",
					level: 2,
					createdAt: AT,
				},
			},
		};
		const broken: DdogGraph = {
			...base,
			nodes: {
				...base.nodes,
				child: {
					id: "child",
					definition: "论文报告了方差。",
					kind: "candidate",
					parentId: "missing",
					level: 1,
					createdAt: AT,
				},
			},
		};
		expect(isDdogGraph(skipped)).toBe(false);
		expect(isDdogGraph(broken)).toBe(false);
	});

	it("round-trips through the project store", async () => {
		const project = await testRoot();
		const graph = createRootGraph("input.md", INPUT, DEFINITION);
		await saveDdogGraph(project, graph);
		const loaded = await loadDdogGraph(project);
		expect(loaded.nodes.root?.definition).toBe(DEFINITION);
	});
});

describe("candidate promotion", () => {
	it("stays a candidate after two failures", () => {
		let graph = graphOf({ root: rootNode(), "candidate-1": candidateNode() });
		graph = applyObservation(graph, "candidate-1", observation("fail", "run-1"));
		graph = applyObservation(graph, "candidate-1", observation("fail", "run-2"));
		expect(graph.nodes["candidate-1"]?.kind).toBe("candidate");
	});

	it("promotes after three failures when the failure rate exceeds 20%", () => {
		let graph = graphOf({ root: rootNode(), "candidate-1": candidateNode() });
		for (let index = 1; index <= 3; index++) {
			graph = applyObservation(graph, "candidate-1", observation("fail", `run-${index}`));
		}
		expect(graph.nodes["candidate-1"]?.kind).toBe("formal");
	});

	it("keeps the triggering example when a candidate becomes formal", () => {
		const candidate: DdogNode = {
			...candidateNode(),
			candidate: {
				source: "production",
				failureDescription: "example",
				exampleIndex: 2,
				trigger: "example trigger",
				observations: [],
			},
		};
		let graph = graphOf({ root: rootNode(), "candidate-1": candidate });
		for (let index = 1; index <= 3; index++) {
			graph = applyObservation(graph, "candidate-1", observation("fail", `run-${index}`));
		}
		expect(graph.nodes["candidate-1"]?.kind).toBe("formal");
		expect(graph.nodes["candidate-1"]?.formal?.exampleIndex).toBe(2);
		expect(graph.nodes["candidate-1"]?.formal?.trigger).toBe("example trigger");
	});

	it("keeps a candidate at exactly 20% failures", () => {
		const observations = [
			...Array.from({ length: 3 }, (_, index) => observation("fail", `fail-${index}`)),
			...Array.from({ length: 12 }, (_, index) => observation("pass", `pass-${index}`)),
		];
		expect(shouldPromote(candidateNode(observations))).toBe(false);
	});
});

describe("formal retirement", () => {
	it("starts retirement above 90% successes", () => {
		const formal = formalNode(Array.from({ length: 10 }, (_, index) => observation("pass", `run-${index}`)));
		expect(shouldStartRetirement(formal)).toBe(true);
	});

	it("becomes retired after cross-entropy consistency above 80% over five runs", () => {
		const formal: DdogNode = {
			...formalNode(Array.from({ length: 5 }, (_, index) => observation("pass", `run-${index}`))),
			formal: {
				observations: Array.from({ length: 5 }, (_, index) => observation("pass", `run-${index}`)),
				retirement: { startedAt: AT, jointVerdicts: [] },
			},
		};
		const graph = applyRetirement(
			graphOf({ root: rootNode(), formal }),
			"formal",
			Array.from({ length: 5 }, () => "pass"),
		);
		expect(graph.nodes.formal?.kind).toBe("retired");
	});

	it("keeps a formal node when the parent and child disagree", () => {
		const formal: DdogNode = {
			...formalNode(Array.from({ length: 5 }, (_, index) => observation("pass", `run-${index}`))),
			formal: {
				observations: Array.from({ length: 5 }, (_, index) => observation("pass", `run-${index}`)),
				retirement: { startedAt: AT, jointVerdicts: [] },
			},
		};
		const graph = applyRetirement(
			graphOf({ root: rootNode(), formal }),
			"formal",
			Array.from({ length: 5 }, () => "fail"),
		);
		expect(graph.nodes.formal?.kind).toBe("formal");
	});
});

describe("cross-entropy consistency", () => {
	it("is 1 for identical verdicts and 0 for opposite verdicts", () => {
		const pass = ["pass", "pass", "pass", "pass", "pass"] as const;
		const fail = ["fail", "fail", "fail", "fail", "fail"] as const;
		expect(crossEntropyConsistency(pass, pass)).toBeCloseTo(1, 5);
		expect(crossEntropyConsistency(pass, fail)).toBe(0);
	});

	it("needs at least five decisive pairs", () => {
		expect(crossEntropyConsistency(["pass", "pass", "pass", "pass"], ["pass", "pass", "pass", "pass"])).toBeUndefined();
	});
});

describe("expansion tree", () => {
	const examples = ["论文只报告了单次运行的最佳结果，没有方差。", "论文把相关性写成因果。"];

	it("accepts a path with an explicit intermediate level and covered root slots", () => {
		const parsed = parseExpansionSubmission(
			{
				nodes: [
					{
						key: "aspect",
						definition: "论文的依据足以支持其主张。",
						parent: "root",
						level: 1,
						exampleIndex: 1,
						trigger: "单次运行",
					},
					{
						key: "leaf",
						definition: "论文报告了重复运行和方差。",
						parent: "aspect",
						level: 2,
						exampleIndex: 1,
						trigger: "没有方差",
					},
				],
				rootSlots: [{ slot: "可复核证据", candidates: ["aspect"] }],
			},
			"root",
			0,
			examples,
		);
		expect(parsed.ok).toBe(true);
	});

	it("rejects a skipped level or a broken parent path", () => {
		expect(
			parseExpansionSubmission(
				{
					nodes: [
						{
							key: "leaf",
							definition: "论文报告了方差。",
							parent: "root",
							level: 2,
							exampleIndex: 1,
							trigger: "没有方差",
						},
					],
					rootSlots: [{ slot: "可复核证据", candidates: ["leaf"] }],
				},
				"root",
				0,
				examples,
			).ok,
		).toBe(false);
		expect(
			parseExpansionSubmission(
				{
					nodes: [
						{
							key: "leaf",
							definition: "论文报告了方差。",
							parent: "missing",
							level: 1,
							exampleIndex: 1,
							trigger: "没有方差",
						},
					],
					rootSlots: [{ slot: "可复核证据", candidates: ["leaf"] }],
				},
				"root",
				0,
				examples,
			).ok,
		).toBe(false);
	});

	it("requires root slot coverage when expanding the root", () => {
		const parsed = parseExpansionSubmission(
			{
				nodes: [
					{
						key: "aspect",
						definition: "论文的依据足以支持其主张。",
						parent: "root",
						level: 1,
						exampleIndex: 1,
						trigger: "单次运行",
					},
				],
			},
			"root",
			0,
			examples,
		);
		expect(parsed.ok).toBe(false);
	});

	it("rejects a root slot that references an unknown candidate", () => {
		const parsed = parseExpansionSubmission(
			{
				nodes: [
					{
						key: "aspect",
						definition: "论文的依据足以支持其主张。",
						parent: "root",
						level: 1,
						exampleIndex: 1,
						trigger: "单次运行",
					},
				],
				rootSlots: [{ slot: "可复核证据", candidates: ["missing"] }],
			},
			"root",
			0,
			examples,
		);
		expect(parsed.ok).toBe(false);
	});

	it("rejects a trigger that is absent from the cited example", () => {
		const parsed = parseExpansionSubmission(
			{
				nodes: [
					{
						key: "aspect",
						definition: "论文的依据足以支持其主张。",
						parent: "root",
						level: 1,
						exampleIndex: 1,
						trigger: "这句话不在例子里",
					},
				],
				rootSlots: [{ slot: "可复核证据", candidates: ["aspect"] }],
			},
			"root",
			0,
			examples,
		);
		expect(parsed.ok).toBe(false);
	});

	it("does not require root slots below the root", () => {
		const parsed = parseExpansionSubmission(
			{
				nodes: [
					{
						key: "leaf",
						definition: "论文报告了重复运行和方差。",
						parent: "aspect",
						level: 2,
						exampleIndex: 1,
						trigger: "没有方差",
					},
				],
			},
			"aspect",
			1,
			examples,
		);
		expect(parsed.ok).toBe(true);
	});
});

describe("status order", () => {
	it("orders by level, parentId, creation time, and natural id", () => {
		const at = AT;
		const graph = graphOf({
			root: rootNode(),
			"candidate-2": {
				id: "candidate-2",
				definition: "论文的依据足以支持其主张。",
				kind: "candidate",
				parentId: "root",
				level: 1,
				createdAt: at,
			},
			"candidate-10": {
				id: "candidate-10",
				definition: "论文的报告范围不超过证据。",
				kind: "candidate",
				parentId: "root",
				level: 1,
				createdAt: at,
			},
			"candidate-1": {
				id: "candidate-1",
				definition: "论文报告了重复运行和方差。",
				kind: "candidate",
				parentId: "candidate-2",
				level: 2,
				createdAt: at,
			},
		});
		const lines = formatDdogStatus(graph).split("\n");
		const index = (needle: string): number => lines.findIndex((line) => line.includes(needle));
		expect(index("[L1] candidate-2")).toBeLessThan(index("[L1] candidate-10"));
		expect(index("[L1] candidate-10")).toBeLessThan(index("[L2] candidate-1"));
	});

	it("rejects root slots that point at missing nodes", () => {
		const base = createRootGraph("input.md", INPUT, DEFINITION);
		const withSlot: DdogGraph = {
			...base,
			rootSlots: [{ slot: "可复核证据", candidates: ["missing"] }],
		};
		expect(isDdogGraph(withSlot)).toBe(false);
	});
});

describe("uncovered failure modes", () => {
	const jointVerdicts = [{ id: "candidate-1", verdict: "fail", evidence: "child failed" }] as const;

	it("accepts a new candidate when the parent fails", () => {
		const parsed = parseParentSubmission(
			{
				verdict: "fail",
				evidence: "parent failed",
				candidates: jointVerdicts,
				newCandidates: [{ definition: "父项定义之外的失败方式。", evidence: "交付物证据" }],
			},
			["candidate-1"],
			0,
		);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) expect(parsed.value.newCandidates).toHaveLength(1);
	});

	it("rejects a new candidate with a pass verdict", () => {
		const parsed = parseParentSubmission(
			{
				verdict: "pass",
				evidence: "parent passed",
				candidates: [{ id: "candidate-1", verdict: "pass", evidence: "" }],
				newCandidates: [{ definition: "父项定义之外的失败方式。", evidence: "交付物证据" }],
			},
			["candidate-1"],
			0,
		);
		expect(parsed.ok).toBe(false);
	});

	it("rejects a multi-sentence new candidate", () => {
		const parsed = parseParentSubmission(
			{
				verdict: "fail",
				evidence: "parent failed",
				candidates: jointVerdicts,
				newCandidates: [{ definition: "第一句。第二句。", evidence: "交付物证据" }],
			},
			["candidate-1"],
			0,
		);
		expect(parsed.ok).toBe(false);
	});

	it("appends a pending child with a fail observation and artifact evidence", () => {
		const graph = graphOf({ root: rootNode(), "candidate-1": candidateNode() });
		const result = appendNewCandidates(
			graph,
			"root",
			[{ definition: "另一个失败方式。", evidence: "交付物证据" }],
			"run-1",
			AT,
		);
		expect(result.added).toEqual([{ id: "candidate-2", definition: "另一个失败方式。" }]);
		const node = result.graph.nodes["candidate-2"];
		expect(node?.kind).toBe("candidate");
		expect(node?.parentId).toBe("root");
		expect(node?.level).toBe(1);
		expect(node?.candidate?.trigger).toBe("交付物证据");
		expect(node?.candidate?.observations[0]?.verdict).toBe("fail");
	});

	it("rejects a definition that already exists in the tree", () => {
		const graph = graphOf({ root: rootNode(), "candidate-1": candidateNode() });
		expect(() =>
			appendNewCandidates(
				graph,
				"root",
				[{ definition: "读者能复述作者的核心判断。", evidence: "交付物证据" }],
				"run-1",
				AT,
			),
		).toThrow();
	});

	it("rejects a definition already held by a formal child", () => {
		const graph = graphOf({ root: rootNode(), "candidate-1": candidateNode(), formal: formalNode() });
		expect(() =>
			appendNewCandidates(
				graph,
				"root",
				[{ definition: "读者只读论文就能相信作者的核心判断。", evidence: "交付物证据" }],
				"run-1",
				AT,
			),
		).toThrow();
	});
});

describe("run plan and statistics", () => {
	it("keeps candidates out of the independent goal list", () => {
		const plan = buildDdogPlan(graphOf({ root: rootNode(), formal: formalNode(), "candidate-1": candidateNode() }));
		expect(plan.independentGoals).toEqual(["formal"]);
		expect(plan.parentJudgments).toEqual([{ parentId: "root", candidateIds: ["candidate-1"], retiredIds: [] }]);
	});

	it("counts only decisive verdicts", () => {
		const stats = verdictStats([observation("pass", "a"), observation("fail", "b"), observation("inconclusive", "c")]);
		expect(stats).toEqual({ total: 2, pass: 1, fail: 1, rate: 0.5 });
	});
});
