# DoG 图历史清单（2026-08-20 → 至今）

从 DoG 概念落地（DSH 插件 dsh-dog 第一次跑出图）到现在的**全部验收图**，按首次 run 时间排序。
本文件是台账，不是设计文档；设计见 `architecture-0.9.md`。

## 1. 口径与复现

- 「一张图」= 一个 `graphId`；同一 id 反复编译会产生多个**修订**（revision），各自带 `graphDigest`。
- 统计口径：`graphs/`（修订数）× `runs/`（执行次数）× `graph-index/`（当前指针）。
- 复现（读 `~/.dsh/dog`，只读）：

```bash
node -e "const fs=require('fs'),p=require('path'),os=require('os');const s=p.join(os.homedir(),'.dsh','dog');
for (const d of ['graphs','runs','verifications','artifacts','graph-index']) console.log(d, fs.readdirSync(p.join(s,d)).length);"
```

## 2. 状态源

| 位置 | 修订 | run | 说明 |
|---|---|---|---|
| `~/.dsh/dog` | 44 | 78 | **主库**（DSH 时代全部历史，10 MB） |
| `~/Developer/dsh-dog/.omp/dog` | 4 | 1 | OMP 移植记录（今天） |
| `/tmp/dog-tui-check/.omp/dog` | 1 | 1 | TUI 渲染验证 |
| `/var/folders/.../omp-dog-smoke-rtZMmc/.omp/dog` | 3 | 3 | OMP 冒烟（保留样本） |

`~/.wine/dosdevices/z:/…/.dsh/dog` 是 Wine 对同一目录的映射，不是副本。

## 3. 协议代际

| 协议 | 修订 | 图数 | 活跃期 | 备注 |
|---|---|---|---|---|
| 0.1 | 2 | 1 | 08-20 | 首日 |
| 0.2 | 11 | 9 | 08-22 → 08-23 | 节点只有 `kind/title/constraint/completion`，**无 `target`** |
| 0.9 | 31 | 25 | 08-23 → 至今 | 现行协议 |

`src/core/graph.ts:33` 要求 `schemaVersion === DOG_SCHEMA_VERSION`（0.9）——**13 个 0.1/0.2 修订已无法被当前引擎加载**，只剩历史留档。

⚠️ 两个同名但不同义的字段：存储记录的 `record.schemaVersion`（`0.1`/`0.2`，见 `store.ts`）与图协议 `graph.input.schemaVersion`（`0.1`/`0.2`/`0.9`，见 `model.ts`）。

## 4. 全量清单

★ = 库内 id 与随仓库发布的示例同名。示例共 4 张（`article-quality`、`do-dog-genesis`、`dog-smoke-multi`、`team-sync-report`），是重新整理过的版本，**不是库内直出**——因此只有 `dog-smoke-multi` 一个名字对得上（库里另有 `article-quality-v2`、`do-dog-genesis-cumcm` 等演化版本）。
「节点(脚本/agent/组合)」取该 id 的最大值；「代表目标」取去重后的前两个。

| graphId | 协议 | 修订 | run | 首跑 | 终态 | 节点(脚本/agent/组合) | 代表目标 |
|---|---|---|---|---|---|---|---|
| `smoke-release` | 0.1 | 2 | 2 | 2026-08-20 | success×2 | 4 (0/0/1) | — |
| `dog-solo-smoke` | 0.2 | 1 | 2 | 2026-08-22 | success×2 | 4 (0/0/1) | — |
| `dog-solo-fail` | 0.2 | 1 | 1 | 2026-08-22 | failure | 4 (0/0/1) | — |
| `agentic-live-smoke` | 0.2 | 1 | 1 | 2026-08-22 | failure | 2 (0/0/1) | — |
| `ppt-quality` | 0.2 | 3 | 4 | 2026-08-22 | cancelled×4 | 8 (0/0/1) | — |
| `ppt-quality-mini` | 0.2 | 1 | 4 | 2026-08-22 | success needs_replan×3 | 3 (0/0/1) | — |
| `ppt-agentic-demo` | 0.2 | 1 | 14 | 2026-08-22 | needs_replan×4 failure×8 cancelled×2 | 8 (0/0/1) | — |
| `pptx-overlap-smoke` | 0.2 | 1 | 1 | 2026-08-23 | cancelled | 7 (0/0/1) | — |
| `text-ai-slop-gate` | 0.2 | 1 | 1 | 2026-08-23 | cancelled | 32 (0/0/1) | — |
| `text-ai-slop-demo` | 0.2 | 1 | 1 | 2026-08-23 | success | 32 (0/0/1) | — |
| `harness-article-quality` | 0.9 | 2 | 2 | 2026-08-23 | failure×2 | 6 (1/5/1) | harness-article.md |
| `article-smoke` | 0.9 | 3 | 2 | 2026-08-23 | success needs_replan | 2 (0/1/1) | harness-article.md |
| `article-quality-v2` | 0.9 | 1 | 1 | 2026-08-23 | failure | 6 (1/5/1) | harness-article.md |
| `dog-smoke-multi` ★ | 0.9 | 1 | 2 | 2026-08-23 | failure×2 | 8 (2/6/2) | harness-article.md |
| `dog-smoke-multi-v2` | 0.9 | 1 | 2 | 2026-08-23 | cancelled failure | 8 (2/6/2) | harness-article.md |
| `dog-smoke-hitsz-guide` | 0.9 | 1 | 1 | 2026-08-23 | failure | 8 (2/6/2) | hitsz-network-guide.md |
| `dog-smoke-ilwf` | 0.9 | 1 | 1 | 2026-08-24 | failure | 8 (2/6/2) | incremental-learning-workflow… |
| `rs-mllm-owner-quality-v3` | 0.9 | 1 | 1 | 2026-08-24 | failure | 10 (2/8/2) | rsmllm-report/contents … |
| `rs-mllm-owner-quality-v4` | 0.9 | 1 | 2 | 2026-08-24 | failure×2 | 10 (2/8/2) | rsmllm-report/contents … |
| `rs-mllm-owner-v5` | 0.9 | 1 | 1 | 2026-08-24 | failure | 10 (2/8/2) | rsmllm-report/contents … |
| `rs-mllm-owner-v6` | 0.9 | 1 | 1 | 2026-08-24 | failure | 10 (2/8/2) | rsmllm-report/contents … |
| `rs-mllm-owner-v7` | 0.9 | 1 | 1 | 2026-08-24 | failure | 10 (2/8/2) | rsmllm-report/contents … |
| `rs-mllm-owner-quality-v8` | 0.9 | 1 | 1 | 2026-08-24 | failure | 17 (2/15/3) | rsmllm-report/contents … |
| `rs-mllm-owner-quality-v8b` | 0.9 | 1 | 1 | 2026-08-24 | failure | 17 (2/15/3) | rsmllm-report/contents … |
| `team-sync-deck-review` | 0.9 | 1 | 1 | 2026-08-24 | failure | 9 (0/9/1) | rsmllm-report/team-sync-beamer… |
| `team-sync-deck-review-v6` | 0.9 | 1 | 1 | 2026-08-24 | cancelled | 9 (0/9/1) | rsmllm-report/team-sync-beamer… |
| `team-sync-deck-review-abstract` | 0.9 | 1 | 1 | 2026-08-24 | failure | 9 (0/9/1) | rsmllm-report/team-sync-beamer… |
| `rs-mllm-owner-quality-v9-deck` | 0.9 | 2 | 2 | 2026-08-24 | cancelled failure | 13 (0/13/5) | rsmllm-report/team-sync-beamer… |
| `cumcm-paper-gate` | 0.9 | 1 | 1 | 2026-09-09 | cancelled | 13 (6/7/1) | paper.pdf |
| `inject-regression-verify` | 0.9 | 1 | 1 | 2026-09-09 | success | 2 (1/0/1) | artifact.txt |
| `inject-contract` | 0.9 | 1 | 15 | 2026-09-09 | success×13 cancelled×2 | 2 (0/1/1) | artifact.txt |
| `rc1-run-verify` | 0.9 | 1 | 1 | 2026-09-10 | success | 2 (1/0/1) | artifact.txt |
| `rc1-run-verify-2` | 0.9 | 1 | 1 | 2026-09-10 | success | 2 (1/0/1) | artifact.txt |
| `do-dog-genesis-cumcm` | 0.9 | 3 | 3 | 2026-09-10 | failure×3 | 19 (0/14/6) | cumcm-paper-gate.graph.json |
| `v016-run-verify` | 0.9 | 1 | 1 | 2026-09-17 | success | 2 (1/0/1) | artifact.txt |

35 个 graphId 全部在 `graph-index/` 留有当前指针（35 条），即每个 id 的最新修订仍可寻址。

## 5. 读法注记

1. **终态多是 `failure`/`cancelled` 属正常**：这些图是开发期自测与真实交付门禁的混合，失败即「门禁暂时没过」，不是引擎故障；`needs_replan` 是活图等待重规划的正规路径。
2. **`inject-contract` 15 次 run / 13 success** 是注入式证伪测试的连续验证，非重试风暴。
3. **`do-dog-genesis-cumcm` 指向 `cumcm-paper-gate.graph.json`**——用 DoG 验收「验收图本身」，19 节点是库内最大。
4. 08-22 → 08-24 是 DSH 时代的密集开发期（27 个 id 首跑，53 次 run），09-09/10 转入门禁回归与自举验证，09-17 起为 OMP 移植。
5. 早期 0.1/0.2 图的 run 记录保留原 `state` 字段写法，与 0.9 的 `rootState` 并存（清单里已归并展示）。

## 6. 清理记录

2026-09-17 删除 5 个冗余 OMP 冒烟临时目录（TMPDIR，808 KB → 140 KB），保留最新一次 `omp-dog-smoke-rtZMmc` 作为可翻看样本。主库未做删除：证据不删是 DoG 的设计。
