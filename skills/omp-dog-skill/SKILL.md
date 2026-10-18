---
name: omp-dog-skill
description: 用 omp-dog（DoG, DAG of Goals）对非形式化交付物做 Agentic CI 验收：把“这份东西好不好”拆成可分别判定的子目标，冻结产物，逐项判定并留下证据。用户要求验收、质量门禁、逐项检查、写 DoG 验收图、运行 omp-dog 时使用；能用一条命令精确判定的普通测试不要用。
---

# omp-dog-skill：把“好不好”变成逐项可验收的判断

## 0. 先记住一句话

DoG（DAG of Goals）是一张有向无环图：

- 每个**叶子**是一个可以单独判定的小目标；
- 每个**组合节点**用 `completion` 表达式把子节点的结果合成自己的结果；
- 每个目标有一个**判据**：一段脚本，或一句自然语言；
- 引擎把产物**冻结**成不可变字节，交给判据判定，并把结论与证据写进台账；
- 根节点给出最终结论：通过、失败、需要重新规划，或部分通过。

`omp-dog` 是这套机制的普通命令行程序。它不生成产物，只判定产物。

## 1. 什么时候用，什么时候不用

### 用

- 交付物是**语义性目标**：一篇文章、一份 PPT、一份报告、一篇论文、一个设计稿、一段代码的质量。
- 目标可以拆成几个**可以分别评看**的方面，每个方面都能给出独立判据。
- 需要**可复跑、可继承**的验收：修改完再跑，没变的项复用上次判决。
- 需要留下**证据台账**：以后能回答“当时是谁判定的、凭什么判定的”。

### 不用

- 能用一条命令精确判定的内容：文件存在、字数、字段齐全、测试通过、格式正确。这些属于普通测试或 CI。
- 整张验收图或某个组合子树全是程序化节点。`create` 会拒绝全程序化的组合子树；DoG 是判断层，规则层交给普通测试。
- 让 DoG 生成或修改产物。产物由你或你派发的执行者做出来。

### 边界

DoG 只做三件事：Agent 控制流、失败传播、验收图结构校验。它不解释判据，不规定证据格式，不限制 agentic 验证者用什么工具。

## 2. 一个完整例子

下面是一张可以运行的最小验收图。对象是工作区里的 `article.md`；两个 agentic 叶子分别判定“AI 味”和“可读性”；一个程序化叶子检查文件非空；根节点再对整篇文章做一次整体断言。

```json
{
  "schemaVersion": "0.9",
  "id": "article-quality",
  "root": "root",
  "background": {
    "general": "background/general.md",
    "specific": "background/article-specific.md"
  },
  "nodes": {
    "root": {
      "kind": "composite",
      "title": "文章质量门禁",
      "constraint": "hard",
      "target": "article.md",
      "completion": {
        "op": "all",
        "items": [
          { "op": "ref", "id": "no-slop" },
          { "op": "ref", "id": "readable" },
          { "op": "ref", "id": "file-check" }
        ]
      },
      "verifier": {
        "mode": "agentic",
        "goal": "把整篇作为整体读一遍：三个子项都过之后，这篇文章作为一篇完整作品是否成立？给结论与证据。"
      }
    },
    "no-slop": {
      "kind": "leaf",
      "title": "AI 味",
      "constraint": "hard",
      "target": "article.md",
      "verifier": {
        "mode": "agentic",
        "goal": "逐句检查模板腔、空口号、模糊词，以及删掉不损失意思的句子。引用具体句子并说明理由。"
      }
    },
    "readable": {
      "kind": "leaf",
      "title": "可读性",
      "constraint": "hard",
      "target": "article.md",
      "verifier": {
        "mode": "agentic",
        "goal": "以只懂基础概念的读者视角检查：生僻概念是否先定义后使用，段与段之间是否有承接，是否存在无解释的跳跃。引用具体段落。"
      }
    },
    "file-check": {
      "kind": "leaf",
      "title": "文件非空",
      "constraint": "hard",
      "target": "article.md",
      "verifier": {
        "mode": "programmatic",
        "script": "file-non-empty"
      }
    }
  },
  "contains": [
    { "parent": "root", "child": "no-slop", "required": true, "failure": "fatal" },
    { "parent": "root", "child": "readable", "required": true, "failure": "fatal" },
    { "parent": "root", "child": "file-check", "required": true, "failure": "fatal" }
  ],
  "dependsOn": []
}
```

这张图在说什么：

- `root` 是组合节点，`completion` 是 `all`：三个子项都通过，根才算通过。
- `root` 自己还有一个 agentic `verifier`：子树结算后，再对整篇文章做一次整体判断。整体断言只能降级，不能把失败改成通过。
- `no-slop` 和 `readable` 是 agentic 叶子：每个叶子会得到一个独立的只读验证会话。
- `file-check` 是程序化叶子：脚本 `file-non-empty` 收到冻结文件的路径，输出判决。
- `contains` 把三个子节点挂载在根下面；`failure: "fatal"` 表示子项失败会向上传播。
- `background` 指向两个 Markdown 文件：一个稳定的通用背景，一个本次验收的专门背景。两个文件都必须存在，否则 `create` 报错。

运行：

```bash
cd <项目目录>
omp-dog create article-quality.graph.json --project .
omp-dog run article-quality --project .
omp-dog status article-quality --project .
```

`create` 打印 `graphId`、`graphDigest`、`nodes`、`acceptancePlans`；`run` 打印完整报告；`status` 读台账。`run` 的退出码：`0` 表示 `success` 或 `partial_success`；`1` 表示其他根终态；`2` 表示用法错误。

## 3. 工具面

```bash
omp-dog create <图文件.json> --project .      # 校验 + 冻结对象 → 打印 graphId
omp-dog run <graphId> --project .             # 判定所有目标 → 打印报告
omp-dog status <runId|graphId> --project .    # 读一次台账
omp-dog host --project . --model <m>          # 起一个 OMP 会话，并挂载四个 dog_* 工具
```

常用参数：

| 参数 | 作用 | 默认值 |
|---|---|---|
| `--concurrency <n>` | 同时运行的 agentic 验证会话数 | 4 |
| `--timeout <秒>` | 单个验证会话的判决预算 | 900 |
| `--max-sandbox-mb <MiB>` | 冻结目标的体积上限 | 64 |
| `--model <m>` | 验证会话（host 模式下还包括 host 会话）使用的模型 | 不传时用 OMP 的默认模型 |
| `--thinking <等级>` | 验证会话（host 模式下还包括 host 会话）的思考等级 | 不传时用 OMP 的默认设置 |
| `--omp <path>` | OMP 可执行文件路径 | `OMP_BIN` 或 `omp` |

状态写在 `<项目>/.omp/dog/`，随项目仓库走。

`host` 模式里，同样的四件事是四个工具：`dog_validate` / `dog_create` / `dog_run` / `dog_status`。`dog_run` 会边跑边把逐目标状态推成工具更新。

**不需要派发子代理。** 每个 agentic 判据由 `omp-dog run` 自己启动一个 `omp --mode rpc` 验证会话；判决通过宿主工具 `dog_submit_verdict` 回到引擎。你也不要自己声称“某项已经验证”；判决只认验证会话交回的内容。

## 4. 验收图的结构

### 4.1 顶层字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `schemaVersion` | 是 | 固定 `"0.9"` |
| `id` | 是 | 验收图的 id；同一 id 可以有多个修订 |
| `root` | 是 | 根节点 id；必须是 `composite`，且 `constraint: "hard"` |
| `nodes` | 是 | 节点表：键是节点 id，值是节点定义 |
| `contains` | 是 | 包含边：父子关系与失败传播 |
| `dependsOn` | 是 | 依赖边：只影响调度顺序 |
| `background` | 否 | 两层背景文档：`general` 与 `specific` |

### 4.2 根节点

`root` 必须是 `composite`，`constraint` 必须是 `"hard"`。这两条由 `create` 强制检查。

根节点是整张验收图的总目标。它应该写成一句**项目级或交付物级**的话，不要把细枝末节塞进根节点。细节放在子节点。

### 4.3 叶子

```jsonc
{
  "kind": "leaf",
  "title": "AI 味",
  "constraint": "hard",
  "target": "article.md",
  "verifier": {
    "mode": "agentic",
    "goal": "逐句检查模板腔、空口号、模糊词……"
  }
}
```

- 叶子必须有一个 `verifier`。
- 叶子不能写 `completion`。
- 叶子是一个可独立判定的目标；一个叶子只放一个判断，不要在一个 `goal` 里塞三件事。

### 4.4 组合节点

```jsonc
{
  "kind": "composite",
  "title": "文章质量门禁",
  "constraint": "hard",
  "target": "article.md",
  "completion": {
    "op": "all",
    "items": [
      { "op": "ref", "id": "no-slop" },
      { "op": "ref", "id": "readable" }
    ]
  },
  "verifier": {
    "mode": "agentic",
    "goal": "把整篇作为整体读一遍……"
  }
}
```

- 组合节点必须有 `completion`。
- 组合节点的 `verifier` 可选，建议写。它是**整体断言**：子树全部结算后再判定一次，结果只能降级。
- 每个组合子树至少要有一个 agentic 判据；全程序化的组合子树会被 `create` 拒绝。

### 4.5 `contains`：包含与失败传播

```jsonc
{ "parent": "root", "child": "no-slop", "required": true, "failure": "fatal" }
```

| 字段 | 说明 |
|---|---|
| `parent` | 父节点，必须是 `composite` |
| `child` | 子节点 |
| `required` | 这个子项是否必须参与父节点的结果 |
| `failure` | `fatal`：失败向上传播；`tolerable`：只算部分问题；`degrade`：失败时改判 `degradeTo` |
| `degradeTo` | `failure: "degrade"` 时的替代子节点，必须是同一个父节点的子节点 |

`fatal` 用于必须通过的硬项；`tolerable` 用于辅助项；`degrade` 用于“主项失败时接受一个已知的降级结果”。

### 4.6 `dependsOn`：只影响调度顺序

```jsonc
{ "source": "B", "target": "A" }
```

读法：**B 等 A 完成**。想让 A 先跑、B 后跑，写 `source: "B"`, `target: "A"`。方向很容易写反。

`dependsOn` 只安排顺序，不会让 B 的结果依赖 A 的结果。结果依赖由 `contains` 和 `completion` 决定。

### 4.7 `target`：判定什么

- 字符串：工作区内的相对路径，可以是一个文件，也可以是一个目录。
- 目录会冻结成一棵克隆树；验证者拿到的是那棵冻结树。
- `{ "kind": "git", "ref": "HEAD" }`：判定某个提交的树。可以加 `"path": "src/lib"` 只看子树。
- git 目标判定的是 **commit**，未提交的改动不参与。`git archive` 只读提交内容，不写工作区。
- 解析不到的 git ref：捕获对象记为 `exists: false`，摘要前缀 `missing:`；目标最终由判据结算，常见结果是 `needs_human` 或 `failure`。
- 绝对路径会被拒绝。

`target` 是工作区相对路径，不是图文件所在目录的相对路径。

### 4.8 `background`：验证者的背景材料

```jsonc
"background": {
  "general": "background/general.md",
  "specific": "background/article-specific.md"
}
```

- `general`：稳定层。写 DoG 是什么、验收图有哪些字段、判定纪律。产品变了才修改。
- `specific`：每次触发层。写这次在判定什么、**用户的原始输入**、验收标准、外部来源清单。
- 两个文件都是工作区相对路径，`create` 时读入并冻结；修改了任一层，所有 agentic 判据都会重判。
- 声明了却读不到 = `create` 报错，不会静默忽略。
- 两层都会出现在每个 agentic 验证者的简报里。验证者不依赖你的会话上下文，所以 `specific` 必须自己写清楚。

**最佳实践**：`specific` 里直接放用户原话，不要只写“用户想要一篇好文章”。用户原话里的偏好、禁用词、必须覆盖的点，往往就是判据的一部分。

### 4.9 `completion`：子节点结果怎么合并

```jsonc
"completion": {
  "op": "all",
  "items": [
    { "op": "ref", "id": "no-slop" },
    { "op": "ref", "id": "readable" }
  ]
}
```

| 写法 | 含义 |
|---|---|
| `{ "op": "ref", "id": "..." }` | 引用一个子节点 |
| `{ "op": "all", "items": [...] }` | 所有子项都通过 |
| `{ "op": "any", "items": [...] }` | 任意一个通过 |
| `{ "op": "atLeast", "count": n, "items": [...] }` | 至少 n 个通过 |
| `{ "op": "not", "item": ... }` | 子项结果取反 |

`completion` 只负责把子节点结果合成为父节点结果。它不执行子节点，也不决定子节点是否运行；子节点由 `contains` 挂载到父节点下，由调度器执行。

**画布自动推导**：在 studio 里留空 `completion`，保存时会按子节点集合写成 `all(ref …)`。顺序只决定写出的数组次序，不参与判定。要 `any` / `not` / `atLeast`，需要自己填。

### 4.10 三个组合示例

**任意一种交付形式都算通过**：

```jsonc
{
  "op": "any",
  "items": [
    { "op": "ref", "id": "pdf" },
    { "op": "ref", "id": "slides" }
  ]
}
```

**至少三项通过**：

```jsonc
{
  "op": "atLeast",
  "count": 3,
  "items": [
    { "op": "ref", "id": "a" },
    { "op": "ref", "id": "b" },
    { "op": "ref", "id": "c" },
    { "op": "ref", "id": "d" },
    { "op": "ref", "id": "e" }
  ]
}
```

**主项失败时接受降级**：

```jsonc
{
  "parent": "root",
  "child": "full-report",
  "required": true,
  "failure": "degrade",
  "degradeTo": "summary"
}
```

`degradeTo` 必须是同一个父节点的子节点。`full-report` 失败时，父节点用 `summary` 的结果代替；如果 `summary` 也失败，失败继续向上传播。

## 5. 两种判据

### 5.1 程序化判据

```jsonc
{ "mode": "programmatic", "script": "file-non-empty" }
```

- 脚本放在仓库的 `scripts/` 目录，文件名就是脚本名。
- 引擎把**冻结副本的路径**作为唯一必需参数传给脚本。
- 脚本往 stdout 写：

  ```json
  { "verdict": "pass", "evidence": { "anything": "JSON" } }
  ```

- `verdict` 只能是 `pass` / `fail` / `inconclusive`。
- 脚本不在库、执行失败、非零退出、输出不是 JSON 或对象、`verdict` 非法，全部结算为 `inconclusive`。
- `evidence` 缺省不影响判决，只写入 `{ "outcome": "no evidence supplied by script" }`。

程序化判据适合：文件存在、字数、字段齐全、禁用词表、格式检查、结构检查。**要新规则就加脚本**，不要在 `goal` 里用自然语言描述一个本可以精确判定的规则。

### 5.2 agentic 判据

```jsonc
{ "mode": "agentic", "goal": "逐句检查模板腔、空口号、模糊词……" }
```

- 引擎为每个 agentic 目标启动一个独立的 `omp --mode rpc` 验证会话。
- 会话是只读的：默认工具面是 `read` / `grep` / `glob`，不加载扩展、技能和规则。
- 会话看到的是冻结对象、`background` 两层背景和 `goal`。
- 会话必须调用 `dog_submit_verdict` 交回结论与证据。这个调用就是判决。
- 会话结束还有 5 秒宽限；到预算仍未交判决，结算为 `inconclusive`，目标落 `needs_human`。
- 每次判决都是单次、隔离的，没有投票、没有自动复检。

agentic 判据适合：文章是否通顺、有没有 AI 味、论证是否成立、页面是否遮挡、报告是否有说服力。**不要试图用自然语言写一个精确规则**；那种规则应该写成脚本。

### 5.3 怎么选

| 你想要判定的东西 | 用哪种 |
|---|---|
| 文件存在、非空、字数、格式、字段、禁用词 | 程序化 |
| 语义质量、可读性、说服力、风格、是否像人写的 | agentic |
| 规则可以写成代码，但需要读多个文件 | 程序化脚本 |
| 规则难以写成代码，需要判断力 | agentic |

## 6. 结果怎么读

### 6.1 根终态

| `rootState` | 含义 | 你该做什么 |
|---|---|---|
| `success` | 各硬项全过 | 汇报通过 + 关键证据 |
| `failure` | 有 fatal 项失败 | 找到失败的节点，转达具体原因与证据 |
| `needs_replan` | 有节点无法判定 | 不要猜；如实转达“无法自动判定 + 原因”，必要时修改判据或验收图 |
| `partial_success` | 根节点是 partial，且配置允许 `allowPartialRoot` | 说明哪项是 `tolerable` 失败 |
| `cancelled` | 运行被取消 | 看是什么中断了；不要把取消当成通过 |

`infeasible` 已于 2026-10-18 从根终态中删除；当前不会出现。

### 6.2 目标状态

| 状态 | 含义 |
|---|---|
| `success` | 判据通过 |
| `failure` | 判据失败 |
| `needs_human` | 判据无法判定，或验证会话没有交回判决 |
| `inherited` | 对象与判据都没变，复用上次判决 |
| `blocked` | 依赖项未完成 |
| `cancelled` | 运行被取消，目标没有结算 |
| `invalidated` | 类型与调度判定中存在；当前实现没有产生路径 |
| `partial` | 组合节点的部分子项通过 |
| `pending` / `running` | 还没开始 / 正在判定 |

`inherited` 不是一次新的判定，是复用；不要把它说成“刚刚验证通过”。`needs_human` 不是失败，也不是通过；它是设计内的诚实。

### 6.3 报告格式

```text
图: <id> @ <graphDigest 前 12 位>
run: <runId>  终态: <rootState>
节点:
  <goalId> | <state> | 证据摘要 / 失败原因
根结果: 通过 / 不通过 + 一句话原因
```

每个 agentic 判决里带 `verifier.sessionFile`（验证会话的转写路径）。要复盘“它凭什么这么判定”，读那份转写。

## 7. 设计意图

这一节解释“为什么是这样”，帮助你在遇到边界情况时做正确判断。

### 7.1 只判定，不生成

DoG 是 Agentic CI。它不执行开发、写作、排版、修改产物。生成由调用方负责；DoG 只回答“产物好不好”。这样验收与生成解耦，验收可以反复运行，也可以用于人工产物。

### 7.2 只有两个判据寄主

判据只放在两个地方：**代码（脚本）** 或 **自然语言（`goal`）**。没有第三个中间层：

- 没有 `verifier.id`；
- 没有 `verifierParams`；
- 没有 `evidenceSchemaId`；
- 没有 `allowedTools`；
- 没有 `grounding`。

引擎只做传话：递对象 → 收 `{结论, 证据}` → 汇总。它不解释判据，不规定证据格式，不限制 agentic 验证者的工具。要扩展验证能力，写一个脚本，或写一句话。

### 7.3 判定的是冻结字节

`create` 时把每个 `target` 冻结成不可变副本。验证者读到的是冻结字节，不是活的工作区。

- 文件：流式哈希，优先 CoW 克隆，最后字节复制。
- 目录：按文件清单哈希，冻结成克隆树。
- git：解析到 commit，用 `git archive` 物化提交树；未提交改动不参与。

这样“判定的是哪一版”是可回答的；修改完产物不重新 `create`，判定的还是旧字节。

### 7.4 失败传播与容忍

`contains` 的 `failure` 决定子项失败怎么影响父项：

- `fatal`：失败向上传播。
- `tolerable`：只算部分问题，根节点可以是 `partial_success`。
- `degrade`：失败时改判 `degradeTo`。

根节点是 `hard`，不允许失败。子项可以是 `hard` 或 `soft`；非根 `soft` 只产生告警，不改变组合结果。**不要把 `soft` 当成“不会失败”**；它仍然会被判定，只是约束级别低。

### 7.5 每个组合子树至少一个 agentic 判据

全程序化的子树属于普通测试，不属于 DoG。`create` 会拒绝这种子树。这样做是为了保证验收图里始终有“需要判断力”的部分；纯规则部分应该放在测试或脚本里。

允许部分叶子是程序化的；只要不是整棵分支全是程序化，就可以。

### 7.6 整体断言可选，但建议写

组合节点的 `verifier` 是整体断言：子树全部结算后，再对整体判断一次。它可以发现“每个子项都过，但整体不成立”的问题。它只能降级，不能把失败改成通过。

整体断言是可选字段，但建议写。尤其是根节点：子项都过之后，整体是否成立，值得再判定一次。

### 7.7 继承是为了便宜，不是为了正确

继承锚点是 `sha256({对象摘要, 判据身份})`。对象、`goal` 或背景任一变化，都会重判。

- 没变的项复用上次判决，0 成本。
- 继承不重新验证；模型行为漂移不会因为继承而暴露。
- 需要重新确认时，修改对象、修改 `goal` 或修改背景，让锚点变化。

### 7.8 为什么用 CLI + RPC，不用 OMP 扩展

`omp-dog` 是普通程序，不是扩展。它用 OMP 的 RPC 协议驱动验证会话：

- `host` 模式通过 `set_host_tools` 把四个 `dog_*` 工具挂载到一个真实会话；
- `run` 为每个 agentic 目标启动一个 `omp --mode rpc` 验证会话；
- 判决通过宿主工具 `dog_submit_verdict` 回传。

这样不需要安装扩展，不需要重启会话，也不依赖 OMP 的底层接口。

### 7.9 git 目标判定的是提交

git 目标用 `git archive` 物化 commit。未提交的改动不参与，编辑文件不会移动锚点，直到你提交。这样“判定的是哪个提交”是精确的。

## 8. 怎么拆一张验收图

这一节是方法；完整的抽象层方法见 `skills/dog-graph-authoring/SKILL.md`。

### 8.1 先写根节点的一句话

把对象当成实现某个功能的装置，把功能写成一整句话。根节点就是这句话。

例子：

> 读者只读这份材料，就能相信并使用作者给出的判断。

这句话里的每个词都会变成约束：“相信”逼出依据，“使用”逼出可操作性，“只读这份材料”逼出记录与自包含。

### 8.2 用失败方式递归

父节点是一句**可以被破坏的性质**，不是给一堆东西起的名字。

问：父性质成立时，它可以怎样失败？

每个失败方式就是一个子节点。子节点如果还能失败，就继续往下拆；直到一个判断足够单一，成为叶子。

三条检验：

1. 子失败必然破坏父。
2. 子之间互不蕴含。
3. 拿掉任一子，父无法被完整刻画。

### 8.3 四个问题

对每个父节点问：

1. 为什么是这些子项？
2. 为什么只有这些？覆盖全了吗？
3. 其他的为什么不是？它们归属哪里？
4. 能不能更少？如果删掉一个子项，父还成立吗？

答不出来，说明抽象层还没长好。

### 8.4 叶子粒度

一个叶子只放一个判断。出现以下情况就继续拆：

- 一个 `goal` 里有两个“并且”；
- 判据需要同时看两个互不相关的方面；
- 证据无法指向具体的句子、段落、页面或数字。

反过来，不要把同一类小项拆成一堆并列叶子；先找它们的共同性质，再决定要不要拆。

### 8.5 背景写什么

- `general`：DoG 是什么、验收图有哪些字段、判定纪律、证据要求。
- `specific`：这次在判定什么、用户原话、外部标准清单、本次交付物的特殊要求。

外部标准要写到**条目级**。只写“参考 Nature 标准”，验证者无法判断覆盖率；把 Nature 的条目列出来，它才能逐条对照。

## 9. 怎么写好一个 goal

### 9.1 一句话一个判据

坏：

> 检查文章写得好不好，有没有 AI 味，逻辑是否通顺，格式是否正确。

好：

> 逐句检查模板腔、空口号、模糊词，以及删掉不损失意思的句子。引用具体句子并说明理由。

### 9.2 写清标准和不可接受的形态

坏：

> 检查可读性。

好：

> 以只懂基础概念的读者视角检查：生僻概念是否先定义后使用，段与段之间是否有承接，是否存在无解释的跳跃。引用具体段落。

### 9.3 要求证据

判据要能被独立复核。要求验证者给出具体句子、段落、页码、行号、数字或截图路径。只写“我觉得不好”不算证据。

### 9.4 不写“怎么做”

`goal` 写“判定什么”和“什么算不合格”，不要写“先打开文件，再用 grep 搜索，然后……”验证者自己决定取证方式。

坏：

> 用 grep 搜索“值得注意的是”，如果出现三次就 fail。

好：

> 检查模板腔和空口号。引用具体句子；如果一句话删掉后不损失信息，判定为空洞句。

前者是脚本该做的事；后者是判断。

### 9.5 不写没有落点的词

“好”“高质量”“合理”“自然”“有深度”都没有落点。把它们换成可观察的形态：

- “好文章” → 主张清楚、依据充分、读者能复述；
- “自然” → 句式长短交替、每段开头不同构、没有模板腔；
- “有深度” → 每个主要判断都有依据或例子，能预见到反驳并回应。

### 9.6 无法判定就让它无法判定

验证者说 `inconclusive` 是设计内的诚实，不是失败，更不是通过。不要为了让根节点变绿而把判据写松；无法判定就落 `needs_human`，让人来看。

## 10. 最佳实践

### 10.1 验收图结构

- 根节点写总目标，子节点写可判定的方面。
- 一个节点只承担一个理由；删掉它，父节点应该确实缺一块。
- 先自下而上找性质，再决定叶子；不要先列清单再硬分组。
- 出现二十条以上并列条目时，回头找它们的共同性质。
- 每个组合子树至少一个 agentic 判据；不要造全程序化的分支。
- 组合节点的整体断言建议写，尤其是根节点。

### 10.2 失败策略

- 必须通过的硬项用 `hard` + `fatal`。
- 辅助项用 `soft` + `tolerable`；它们不会阻断根节点。
- 已知的降级路径用 `degrade` + `degradeTo`。
- 根节点必须是 `hard`；不要试图用 `soft` 根节点绕过失败。

### 10.3 `completion`

- 硬门禁用 `all`。
- 多个可选方案用 `any`。
- 配额用 `atLeast`。
- 不要为了“看起来丰富”加节点；每个 `ref` 都应该有存在的理由。
- studio 留空只推导 `all(ref …)`；要其他形状，自己写。

### 10.4 `dependsOn`

- 只用来安排顺序，不要用它表达结果依赖。
- 方向：`source` 等 `target` 完成。
- 能并行就并行；依赖边会让调度变慢。
- 依赖项完成即可释放，不要求依赖项成功；依赖项失败时，等待方可能落 `blocked` 或 `needs_human`。

### 10.5 背景

- `general` 写稳定内容，`specific` 写本次触发内容。
- `specific` 里放用户原话和外部标准清单。
- 背景与对象同步：对象修改了，背景里的数字、章节、清单也要修改。
- 背景文件必须存在；`create` 不会静默忽略缺失文件。

### 10.6 成本与并发

- agentic 判据是一个独立模型会话，按目标计费；能写成脚本的规则不要用 agentic。
- `--concurrency` 控制并发；并发越高，成本和速率压力越大。
- 单次判决默认 900 秒；超时会落 `inconclusive`，不会通过。
- 继承让重复运行便宜；修改对象或判据会让相关目标重判。
- 同一张验收图不要同时跑两个 `run`；会竞争 supersede 记账。

### 10.7 迭代

1. 修改产物或修改判据。
2. 重新 `create`，冻结新字节。
3. `run`，读报告。
4. 看 `failure` / `needs_replan` / `inherited` 的具体节点。
5. 只对真正失败的节点动手；不要因为根节点是红的就重写整张验收图。
6. 修改完再 `create` + `run`；不要拿旧 run 的判决当新结果。

### 10.8 证据与汇报

- 汇报通过时，给出关键证据摘要，不要只说“通过了”。
- 汇报失败时，指出具体节点、具体原因、具体证据。
- 汇报 `needs_replan` 时，如实说“无法自动判定 + 原因”，不要猜。
- 不要把 `inherited` 说成“刚刚验证通过”。
- 不要把 `cancelled` 说成“通过”。

### 10.9 安全与边界

- `target` 用工作区相对路径；绝对路径会被拒绝。
- git 目标只判定 commit；未提交改动不参与。
- 验证会话默认只读工具面是 `read` / `grep` / `glob`；`find` 默认不启用，需要时用 `OMP_DOG_VERIFIER_TOOLS=read,grep,glob,find` 选入。
- 验证会话不加载扩展、技能和规则；它只看冻结对象、背景和 `goal`。
- 脚本库是 CommonJS；新增脚本放在 `scripts/`，并在验收图里引用脚本名。

## 11. 常见错误

| 错误 | 会发生什么 | 怎么修改 |
|---|---|---|
| 根节点写成 `leaf` | `create` 拒绝：root 必须是 `composite` | 把根改成组合节点，加 `completion` |
| 根节点 `constraint` 写成 `soft` | `create` 拒绝：root 必须是 `hard` | 改成 `hard` |
| 某个组合子树全是程序化节点 | `create` 拒绝：每个组合子树至少一个 agentic 判据 | 加一个 agentic 叶子，或把纯规则部分移到普通测试 |
| 叶子忘写 `verifier` | `create` 拒绝 | 补上 `programmatic` 或 `agentic` 判据 |
| 叶子写了 `completion` | `create` 拒绝 | 删除叶子的 `completion` |
| `target` 写了绝对路径 | `create` 拒绝 | 改成工作区相对路径 |
| `dependsOn` 方向写反 | 执行顺序反了，或者无谓地串行 | 记住：`source` 等 `target` 完成 |
| 修改了产物但没有重新 `create` | 判定的还是旧字节 | 重新 `create` |
| 把 `inherited` 当成新判决 | 汇报会失真 | 说明“复用了上次判决” |
| 把 `needs_replan` 当成失败或通过 | 结论错误 | 如实转达“无法自动判定 + 原因” |
| 把 `cancelled` 当成通过 | 结论错误 | 如实说明运行被取消 |
| 用 `instruction` 而不是 `goal` | `create` 报错：字段叫 `goal` | 改成 `verifier.goal` |
| 期待默认工具面有 `find` | 验证会话里没有 `find` | 需要时设置 `OMP_DOG_VERIFIER_TOOLS` |
| 期待 git 目标包含未提交改动 | 判定的是 commit，不是工作区 | 先提交，或用文件 / 目录目标 |
| 期待 `infeasible` 根终态 | 该状态已删除，不会出现 | 用 `failure` / `needs_replan` / `cancelled` 解释 |
| 用 `soft` 根节点绕过硬门禁 | 根节点必须是 `hard` | 改成 `hard`，把可选性放到子项 |
| 在 `goal` 里写“先 grep 再……” | 验证者被过度限制，判据变成做法 | 写“判定什么”和“什么算不合格” |
| `goal` 写“好 / 高质量 / 合理” | 没有落点，判决不可复核 | 换成可观察的形态与证据要求 |
| 一个 `goal` 塞多个判断 | 失败原因无法定位，叶子不可独立判定 | 拆成多个叶子 |

## 12. 报告模板

```text
图: <id> @ <graphDigest 前 12 位>
run: <runId>  终态: <rootState>

节点:
  <goalId> | <state> | <证据摘要或失败原因>
  ...

根结果: 通过 / 不通过
原因: <一句话>
证据: <关键文件、行号、句子、截图或验证会话路径>
```

## 13. 参考

- `GROUND-TRUTH.md`：用户原话、已批准的设计、设计变更与当前实现的对照。
- `examples/article-quality.graph.json`：文章质量门禁的完整示例。
- `examples/paper-excellence.graph.json`：从第一性原理拆出的论文质量门禁。
- `examples/do-dog-genesis.graph.json`：用 DoG 审一张 DoG 验收图的元图。
- `skills/dog-graph-authoring/SKILL.md`：怎么从公理长出抽象树的完整方法。
- `README.md`：实现细节、捕获方式、继承与限制。
