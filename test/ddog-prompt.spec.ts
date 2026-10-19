import { describe, expect, it } from "vitest";
import { loadDdogPrompt } from "../ddog/prompts.ts";

describe("DDoG prompt slices", () => {
	it("root sees shared principles and only the root task", async () => {
		const prompt = await loadDdogPrompt("root");
		expect(prompt).toContain("## 共同原则");
		expect(prompt).toContain("父节点不许被已有候选限制");
		expect(prompt).toContain("## 任务：根定义");
		expect(prompt).toContain("ddog_submit_root");
		expect(prompt).not.toContain("## 任务：生成候选");
		expect(prompt).not.toContain("## 任务：父项判定");
		expect(prompt).not.toContain("ddog_submit_candidates");
		expect(prompt).not.toContain("ddog_submit_parent_verdict");
		expect(prompt).not.toContain("<!-- shared:start -->");
	});

	it("expand sees shared principles and only the candidate task", async () => {
		const prompt = await loadDdogPrompt("expand");
		expect(prompt).toContain("## 共同原则");
		expect(prompt).toContain("## 任务：生成候选");
		expect(prompt).toContain("ddog_submit_candidates");
		expect(prompt).not.toContain("## 任务：根定义");
		expect(prompt).not.toContain("## 任务：父项判定");
		expect(prompt).not.toContain("ddog_submit_root");
		expect(prompt).not.toContain("ddog_submit_parent_verdict");
	});

	it("parent sees shared principles and only the parent task", async () => {
		const prompt = await loadDdogPrompt("parent");
		expect(prompt).toContain("## 共同原则");
		expect(prompt).toContain("## 任务：父项判定");
		expect(prompt).toContain("ddog_submit_parent_verdict");
		expect(prompt).not.toContain("## 任务：根定义");
		expect(prompt).not.toContain("## 任务：生成候选");
		expect(prompt).not.toContain("ddog_submit_root");
		expect(prompt).not.toContain("ddog_submit_candidates");
	});
});
