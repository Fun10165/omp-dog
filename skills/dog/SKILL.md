---
name: dog
description: DoG 与 DDoG 验收图的创建、展开、判定与修改。需要把非形式化质量目标拆成可判定检查、运行 DoG/DDoG、写或改验收图时使用。先读仓库根目录的 DOG-TRUTH.md；运行期 prompt 只读 ddog/prompts/core.md 和 prompts/verifier.md。
---

# DoG / DDoG

当前设计与写作方法的唯一入口是仓库根目录的 [`DOG-TRUTH.md`](../../DOG-TRUTH.md)。

运行期 prompt 的唯一来源：

- DDoG 节点：`ddog/prompts/core.md`
- DoG 验证者：`prompts/verifier.md`

不要复制 `DOG-TRUTH.md` 里的规则到别处。需要新增事实时，先改 `DOG-TRUTH.md`，再改 prompt、代码或示例。

## 最短路径

```bash
# DoG：编译、判定、读状态
./cli.ts create <图.json> --project <项目>
./cli.ts run <graphId> --project <项目>
./cli.ts status <runId|graphId> --project <项目>

# DDoG：根定义、展开、判定、状态
bun cli-ddog.ts init --project <项目> --input <用户指令文件>
bun cli-ddog.ts expand --project <项目> --parent <节点id> --input <例子文件> --source production
bun cli-ddog.ts run --project <项目> --input <交付物>
bun cli-ddog.ts status --project <项目>
```

## 什么时候用

- 交付物是语义性目标，无法用一条命令精确判定。
- 目标可以拆成可以分别评看的方面，每个方面能给出独立判据。
- 需要可复跑、可继承、带证据台账的验收。

普通测试能精确判定的内容不要用 DoG；全程序化的组合子树会被 `create` 拒绝。

## 写图时

完整方法在 `DOG-TRUTH.md` 的“设计：DoG 图写作方法”。至少记住：

- 写图前、拆完第一层后、运行前都要请用户确认。
- 根节点保留用户原意，允许语义空间大；精度放在下层。
- 先立抽象层；抽象不等于总结、归纳、分类。
- 内涵是结构，失败方式是探针：先展开定义里的内涵成为下一层，再用真实失败去检验与补全；每个父节点回答四问。
- 叶子一句话一个判断；写标准，不写操作步骤。
- 写完用 `do-dog-genesis` 元图自检。
- 每张图用 git 管理，按 `vN: <动机> → <机制>` 提交。

## 验收

```bash
bun run check
bun run smoke
```

`check` 包含 lint、格式检查、类型检查和测试。`smoke` 跑端到端流程。
