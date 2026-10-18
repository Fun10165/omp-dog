# DoG Ground Truth

> 这是 DoG（DAG of Goals）的用户口径与已批准设计的整理入口。
>
> **口径优先级**：用户最新的明确指令 > 本文件里的用户原话 > 业主已批准的设计文档 > 当前实现 > skill / README / 助手解释。
>
> 如果 skill、README 或代码里的说法与本文冲突，以本文记录的用户原话和批准设计为准；如果用户给出新的明确指令，以新指令为准，并同步修改本文。

## 0. 这份文件为什么存在

用户对旧 skill 的判断：

> 这个 skill 本身就很乱，而且不说人话，让用 dog 的人不知道在干什么。
>
> 用 ompsess 去找我之前的一些关于 dog 的 omp 对话，然后用我的 user input 和批准的设计作为 ground truth，中途有部分设计更改，最后有一个最终版和 omp 的实现，都做好。现在是 ground truth 的整理时间。
>
> —— 2026-10-18，本会话

这份文件把三样东西分开：

1. **用户原话**：逐字引用，带会话编号和时间。它们是最高优先级的依据。
2. **业主已批准的设计**：`architecture-0.9.md`（头部写明“所有条目均为 owner 已拍板立场”）和 OMP 迁移记录里的“已确认的五个决策”。
3. **实现事实**：当前 `omp-dog` 代码、测试和提交。它们说明“现在实际怎么跑”，不能反过来改写用户意图。

助手写的解释、旧 skill 的措辞、旧 README 的转述，都不算 ground truth。

## 1. 来源与提取口径

### 1.1 逐字用户输入

完整提取在 [USER-INPUTS.md](ground-truth/USER-INPUTS.md)：

- **756 条**用户消息，来自 **8 个会话**；
- 时间跨度：2026-08-19 15:48 → 2026-10-15 16:36；
- 提取口径：`message.role == "user"` 且 `attribution == "user"`；系统注入的 `custom_message` 不计入；同一文本按（时间，文本）去重；
- 原件路径：`/Users/fun10165/Archive/old-dog-20261018/dsh-dog-repo/GROUND-TRUTH-USER-INPUTS.md`。

这组 756 / 8 是 Markdown 提取文件自己的去重计数。旧仓库同目录的结构化提取 `ground-truth-rows.json` 是 2314 行、13 个唯一会话（未去重，包含更多非 DoG 会话）。两处口径不同；引用时以具体会话编号和时间定位，不把 756 当作全部会话的总数。

DoG 设计的主要来源会话：

| 会话 | 条数 | 内容 |
|---|---:|---|
| `01a018fd` | 412 | DoG 起点、v0.2/v0.9 设计、DSH 实现、OMP 迁移开始 |
| `01a0eb45` | 189 | OMP 改成非插件 CLI + RPC、元 DoG 编写方法、背景文档 |

2026-10-18 的会话 `01a14255` 和 `01a14e66` 不在旧提取的时间范围内。本文只引用其中与设计意图和文档要求直接相关的用户消息；它们标为 `[U:01a14255/...]` 或 `[U:01a14e66/...]`，不与旧提取混在一起。

另外两个辅助来源：

- `ground-truth/CHANGELOG.md`：DSH 时代的变更记录，特别是 v1.2.0 的 `dependsOn` 修复；
- `ground-truth/graph-history.md`：2026-08-20 之后的图台账，用于确认协议代际和实际运行。

### 1.2 业主已批准的设计

- [`ground-truth/architecture-0.9.md`](ground-truth/architecture-0.9.md)：v0.9 架构定稿。头部原文：

  > 本文件是 v0.9 重构的唯一依据。所有条目均为 owner 已拍板立场；改动需先改本文。

- [`ground-truth/omp-port-plan.md`](ground-truth/omp-port-plan.md)：2026-09-17 的 OMP 移植记录。§4 原文标题是“已确认的五个决策”。注意：这份记录的**插件形态**在 2026-09-29 被用户要求改成非插件 CLI + 宿主会话；见 §3 的变更记录。

### 1.3 当前实现快照

本文撰写时的代码快照：`omp-dog` 仓库 `0032c59` 及其之前的提交。本文档的提交不改变实现。

关键提交：

- `8553113` `refactor: DoG as a host program over OMP RPC, not an extension`
- `4425846` `graphs: split the background into a general tier and a specific tier`
- `6b465cf` `verifier tools: drop the opt-in find by default and allow OMP_DOG_VERIFIER_TOOLS override`
- `6351a77` `graph: enforce a composite root and one agentic judgment per branch`
- `a3b1676` `docs: align the DoG manual with the implementation`

### 1.4 复现命令

```bash
ompsess list --limit 400
ompsess show 01a018fd --roles user --max-chars 240 --budget 40000
ompsess show 01a0eb45 --roles user --max-chars 240 --budget 30000
ompsess find "OMP|非插件|rpc|整体断言" <session> --max-chars 220
```

## 2. DoG 是什么（用户原话）

用户在 2026-10-12 的周报里完整写过 DoG 的初心和目标。以下为逐字引用，省略处用 `……` 标出：

> DoG (DAG of Goals)：目前DoG在omp上跑。这个只是检验，所以我直接选了一个好操作的Harness来做。omp非常适配DoG的工作流。最初是在dsh上做的，不过dsh的breaking change太多，维护起来费力，并且taste不太好（deepseek v4.1f在dsh中输出非常容易变得一股gpt味，不知道为什么）。
>
> DoG的初心：你在跟LLM聊天时，问的都是定义良好的问题吗？除非你是伪人，否则你绝对问过各种定义不良的非形式化问题。你写论文的时候不会只跟大模型说“我要一篇好论文”，这对LLM来说就是废话，他们在RLHF的时候早就知道要尽量生成人类觉得“好”的东西了。LLM很难知道你心里想的“好”指的是AI味轻的（其实AI味重和轻也是很模糊的表述），不要过度防御性的文本……等等的论文。所以你必须参与进来决定你的偏好，参与拆分非形式化目标。实际上，你自己一开始也不知道你自己说的“好”是什么意思，你也在这个过程中对你自己的目标定义认识更加清晰了。
>
> DoG项目的目标：
>
> DoG强调对不可被形式化Goal的拆解，敏捷迭代，以实现对产物（任何assets！人工的，ai生成的，whatever，只要能被存在硬盘上就行）的Agentic检验，是一个Agentic CI工具。
>
> DoG遵循Unix哲学，本身做到极简，易组合。只做了Agent控制流，错误传播，DoG图结构的检验。除了用于Skills指令遵循度的检验，还可以用来对文章质量，PPT质量，项目质量，一天的生活评价，等等各种价值评价。（其他评价不太适用，例如打榜刷性能，完全可以机械判定的，对比式判定的（不过，对比式只要略微修改一下逻辑就能做到），极端个人偏好的评价）
>
> 并非所有非形式化的目标拆出的叶子全是非形式化的，可能存在一些形式化的，允许。只要不是全都是形式化的（那样子整体目标也应该是形式化的），就可以不考虑这个问题。
>
> DoG被发明和能有用的原因：
>
> 1. 每个人都有自己偏好。……
> 2. 大模型目前在较明确定义的小问题上表现良好。……
> 3. DoG的几个关键要素：DAG图->节点，跑DAG的……
>
> DoG也以高性能（快速）和省钱为目标。
>
> —— `[U:01a12f0d/2026-10-12]`

这段原话与 v0.9 定稿一起，给出四条边界：

1. DoG 处理**非形式化目标**；纯形式化的分支不属于 DoG（v0.9 定稿：全确定性子树会被拒绝，提示移到现有 CI）。
2. DoG 是 **Agentic CI**，只判产物；生成产物由调用方负责（原话 + 定稿边界）。
3. DoG 本体保持**极简、易组合**；只做 Agent 控制流、错误传播、图结构校验（原话）。
4. 允许部分叶子是形式化的；**不能整棵分支全是形式化的**（原话）。

## 3. 设计演进（变更记录）

| 时间 | 变更 | 之前的说法或实现 | 之后的口径 | 依据 |
|---|---|---|---|---|
| 2026-08-19 | 命名与结构 | Tree of Goals（ToG），树 | DAG of Goals（DoG），有向无环图 | `[U:01a018fd/2026-08-19 16:22]` |
| 2026-08-19 | 失败传播 | 未定 | 叶失败由父节点判断是否容忍；根不允许失败 | `[U:01a018fd/2026-08-19 16:22]` |
| 2026-08-19 | 判据与证据 | verifier 攻击每个节点 | 证据绑定；原子化检查；硬约束与软目标 | `[U:01a018fd/2026-08-19 16:39]` |
| 2026-08-22→23 | 协议 | v0.2：节点只有 `kind/title/constraint/completion`，没有 `target` | v0.9：`target`、捕获、两种判据、失败边 | `ground-truth/graph-history.md`；`architecture-0.9.md` |
| 2026-08-23 | 根目标范围 | 根目标写具体细节 | 根目标是项目级目标，已经被拆解；不要塞细枝末节 | `[U:01a018fd/2026-08-23]` |
| 2026-08-23 | 整体断言 | 中继节点不做断言 | 用户要求 composite 也做断言；v0.9 定稿写成**可选**；2026-10-18 用户确认：**可选，但鼓励写** | `[U:01a018fd/2026-08-23 21:11]`；`architecture-0.9.md`；2026-10-18 确认 |
| 2026-08-24 | `dependsOn` | 成功门禁；一次性 latch；`blocked` 无法释放的状态 | 完成门禁：任意终态即可释放；等待方可重查 | `[U:01a018fd/2026-08-24]`；`ground-truth/CHANGELOG.md` v1.2.0 |
| 2026-09-17 | 平台 | DSH / Cordis 插件 | 迁移到 OMP；只用文档化、非侵入 API | `[U:01a018fd/2026-09-17 18:37/18:59]` |
| 2026-09-17 | 仓库与旧 skill | `dog-v02-agentic-ci` | 落成新仓库；旧 skill 归档 | `[U:01a018fd/2026-09-17 19:08]` |
| 2026-09-18 | DAG 顺序 | 所有叶子同时启动 | 按 DAG 顺序执行；父节点能看到子节点发生了什么 | `[U:01a018fd/2026-09-18 13:29]` |
| 2026-09-18 | OMP 通信 | 自定义通信 | 使用 OMP 自带的通信机制 | `[U:01a018fd/2026-09-18 13:30]` |
| 2026-09-29 | 部署形态 | OMP 扩展 / 插件 | 非插件 CLI + 宿主会话，通过 RPC 编排 | `[U:01a0eb45/2026-09-29 12:29/12:30]`；提交 `8553113` |
| 2026-09-29 | 判据字段名 | `instruction` | `goal` | `[U:01a0eb45/2026-09-29 17:09]` |
| 2026-09-29 | 背景文档 | 无，或单层 | `background.general` + `background.specific` | `[U:01a0eb45/2026-09-29 15:32/15:38]`；提交 `4425846` |
| 2026-09-29 | 冻结方式 | 复制 | CoW 克隆；`cp -cR`；文件 / 目录 / git 目标 | `[U:01a0eb45/2026-09-29 14:33/14:35/14:45]`；提交 `d5e29de`、`5565b21`、`cd06f21`、`f1b2830` |
| 2026-09-29 | 状态存储 | `~/.dsh/dog/` | `<项目>/.omp/dog/` | `omp-port-plan.md` §4；当前 README |
| 2026-09-30 | verifier 工具面 | 默认含 `find` | 默认 `read,grep,glob`；`find` 通过 `OMP_DOG_VERIFIER_TOOLS` 选入 | `[U:01a0eb45/2026-09-30 06:55]`；提交 `6b465cf` |
| 2026-10-18 | 根规则 | 只强制 `hard` | `create` 强制根为 `composite` 且 `hard` | `[U:01a14255/2026-10-18 09:39]`；提交 `6351a77` |
| 2026-10-18 | 根节点粒度 | 根节点写成明确标准或细枝末节 | 根节点保留用户原意、语义空间大；细化放在下层 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 用户迭代 | 写图过程中 agent 自行假设用户意图 | 写图前、拆解后、运行前都要主动邀请用户确认；用户模糊的源需求需要频繁确认 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 抽象层 | 写图时混杂总结、归纳、分类 | 抽象层决定图的结构；抽象不等于总结、归纳、分类；抽象层用于穷尽边界条件与第一性原理创作 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 术语 | 写图时使用比喻词和词典查不到的含义 | 严禁比喻词与词典查不到的含义；抽象不等于比喻；中文常见翻译在词典里查不到时，使用词典能查到的英文通用术语 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 写给其他 agent 的话 | 用比喻、同义词堆叠、重复解释、固定操作步骤 | 可理解性靠实践验证；一个概念一个词；精炼准确；`goal` 写标准不写操作步骤 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 元图自检 | authoring 流程没有写元图步骤 | 写完后用 `do-dog-genesis` 跑一遍，读判词，再和用户确认 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 图版本管理 | 图只存在工作区或聊天记录 | 每张图用 git 管理；`vN` 提交完整版本、分支保存备选分解、tag 标记接受版本；原版可找回 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 迭代纪律 | 图版本管理只写了 git 形式 | 沿用 agile learning：一版一个缺口、当前版本完整、缺口分三类且内在矛盾优先、提交用 `vN` 约定 | `[U:01a14e66/2026-10-18]` |
| 2026-10-18 | 分支判据 | 只写在 skill / README | `create` 拒绝全程序化的组合子树 | `[U:01a14255/2026-10-18 09:39]`；提交 `6351a77` |
| 2026-10-18 | `completion` 文案 | “按画布上下顺序推导” | “子节点集合 → `all(ref …)`；顺序只决定数组写法” | 提交 `a3b1676`；`studio/dogflow.ts` |
| 2026-10-18 | 根终态 | 类型声明 `infeasible`，没有产生路径 | 删除 `infeasible` | 2026-10-18 确认；`core/model.ts` |

## 4. 用户原话（按主题）

以下引用来自 `ground-truth/USER-INPUTS.md`（2026-08-19 → 2026-10-15）和会话 `01a14255`、`01a14e66` 的逐字记录（2026-10-18）；方括号内是会话编号和时间。省略处用 `……` 标出。

### 4.1 起点与命名

> 帮我完善一下想法，只补漏洞，不实际写skill
>
> 我最近有一个想法 就是比如说有个ppt创作skill，总目标：根据提供的内容，制作一个高质量的ppt（这个目标是非形式化的） 然后整体是一个树结构，每一个节点都是一个goal，我把创作好的ppt这个东西分解为一系列的叶子节点，每一个叶子节点都是可量化的，单一工作的goal，这样就相当于形式化，并且有verifier来攻击每一个节点是否真的完成每一个goal了。
>
> —— `[U:01a018fd/2026-08-19 15:48]`

> 我觉得DAG of Goals (DoG)这个名字很有趣，就叫这个了。
>
> —— `[U:01a018fd/2026-08-19 16:22]`

> 在父节点处merge 其他的我都同意
>
> 看看叶子的失败是否是父节点能容忍的，如果父节点失败也是可以容忍的，那继续向上传播，最终的根节点是不允许失败的，所以总有一个不允许失败的最终父节点，在那里挂掉，并立即human in the loop来查看发生了什么
>
> —— `[U:01a018fd/2026-08-19 16:22]`

### 4.2 判据、证据、抽象

> 目标覆盖性检查：对，这个比较重要，可以在最终建成DoG草稿后进行审查。
>
> 硬约束和软目标：同意
>
> 证据绑定：同意，同时要注意不能被子节点编造的test所欺骗，test有可能是检查一堆没用的东西或者甚至直接return true，必须做到原子化检查
>
> ……
>
> 模板共享用github repo
>
> 目前先在deepseek harness上开发，因为deepseek harness的灵活度超高，非常适合快速开发原型并迭代，webui也很方便各种东西的展示
>
> —— `[U:01a018fd/2026-08-19 16:39]`

> 你是不是对goal有什么误解？这种具体的spec你也放goal里面？最root的goal是开发好dsh-dog，已经被拆解的，比如说，有一个是保持spec,插件,skills的统一性,另外有一个是保证这个项目能通过自身的agentic ci（dog）。不是让你放一堆细枝末节在里面的，这他妈不叫DAG of goals，你知道什么叫goals吗
>
> —— `[U:01a018fd/2026-08-23]`

> 直接用pdf好了，没必要用pptx。另外不要具体指导怎么使用dog。用户使用的时候不会明确那么多。如果用户不明确模型就做不对，说明skills/tool prompt/架构设计没做好。
>
> —— `[U:01a018fd/2026-08-23 20:04]`

> 根结点恰恰应该是最模糊的，语义空间大的，符合用户最原始想法的。后面是细化，但不是说一开始就要一个很明确的标准，否则DoG存在就没有意义了。
>
> —— `[U:01a14e66/2026-10-18]`

> dog-graph-authoring一定要邀请用户进行迭代，因为用户模糊的源需求不可能是agent自己就一定和用户对齐的，需要agent频繁主动和用户对齐。
>
> —— `[U:01a14e66/2026-10-18]`

> author的时候要强调抽象层，否则混杂混乱，无法穷尽，无法有条理地思考各种边界条件，无法根据第一性原理进行创造性地思考和创作。同时强调抽象!=总结，归纳，分类
>
> —— `[U:01a14e66/2026-10-18]`

> 加。
>
> —— `[U:01a14e66/2026-10-18，承接“把元图自检写成 authoring 的最终步骤”的提议]`

> 另外每个图都用git管理，可以参考我agile learning那种迭代思想，方便查看各种branch和演化过程，同时防止被乱改之后找不回原版了
>
> —— `[U:01a14e66/2026-10-18]`

> agile learning的skills也读一下
>
> —— `[U:01a14e66/2026-10-18]`

> 抽象不等于比喻。修改skills并加上各种例子，警告严禁使用比喻词，严禁使用词典中查不到的含义，如果一个词的中文常见翻译在词典里查不到，就使用英文通用术语。英文也要用词典中能查到的。
>
> —— `[U:01a14e66/2026-10-18]`

> 再跑一遍试试。另外做一个提醒，你任何可能会被你之后看到或者是传给其他agent的话，比如skills，比如goal这些，表述的话语其他agent能不能听懂，是要靠实践来进行的。不同语境下对于比喻词的理解相差很大，因此禁用比喻词，禁用词典中查不到的含义。说一堆废话不如精炼地准确表述，不要大量重复含义，反而造出无数多指向同一概念的不同词，不同表述。不要想当然地替其他模型规定好具体怎么操作，从而违反了元图的规则。
>
> —— `[U:01a14e66/2026-10-18]`

### 4.3 两种判据与整体断言

> 这他妈是什么鬼设计？没有任何必要，而且你也无法限制住subagent干什么。应该只有两种可能，agentic判断或程序化判断。然后，断言(参数本身):verifierParams │ 描述 “检查什么 + 期望什么”……
>
> 这里也写死了，根本就没有任何意义，如果是程序化的，那就直接导向脚本的路径。如果是agentic的，那就直接就是自然语言。
>
> —— `[U:01a018fd/2026-08-23 21:18]`

> 这他妈完全违反我的spec，我的spec里面什么时候说了这玩意儿？我不是说composite也要做断言？
>
> —— `[U:01a018fd/2026-08-23 21:11]`

**注意**：这条原话与 v0.9 定稿的“composite 可选整体断言”存在冲突。见 §7 的待确认项。

### 4.4 失败、组合、依赖

> 失败策略：每个节点的失败严格程度和节点本身的重要性相匹配，不过严也不过松
>
> 组合：每个组合节点对子节点的组合表达式符合语义。
>
> —— `[U:01a0eb45/2026-09-29 18:30]`

> 这是误判，一个说的是根不多不少，一个说的是整个图的所有节点
>
> —— `[U:01a0eb45/2026-09-29 19:00]`

> 这倒是提醒我了，我记得之前的某个版本有一个「各个节点之间相互独立，没有明显完全重叠的任务」，但是假阳性率太高被我删除了
>
> —— `[U:01a0eb45/2026-09-29 19:04]`

> depends on还有bug，你先修一下，这是dsh中的agent反馈的。
>
> —— `[U:01a018fd/2026-08-24]`

变更记录（不是用户原话）：`ground-truth/CHANGELOG.md` 的 v1.2.0 记录了这个修复的最终语义：

> A dependency is satisfied once its target reaches **any terminal state** (success/failure/needs_human/cancelled/invalidated/partial/inherited) — not only success.

### 4.5 OMP 迁移与非侵入 API

> 现在把这个插件迁移到omp上。设计上会有大变化，先整理omp中的api和机制，不要使用底层的接口，计划好跟我核对
>
> —— `[U:01a018fd/2026-09-17 18:37]`

> 使用的api是否都不是过于底层或侵入式的？
>
> —— `[U:01a018fd/2026-09-17 18:59]`

> 落成仓库，dog-v02-agentic-ci归档。
>
> —— `[U:01a018fd/2026-09-17 19:08]`

> 所有东西质量必须非常高，禁止糊弄，给我看看还有哪里在给我糊弄，没有对齐omp本身仓库质量的高标准
>
> —— `[U:01a018fd/2026-09-17 19:25]`

> 你的修复没有碰底层api吧？
>
> —— `[U:01a018fd/2026-09-18 14:02]`

> omp版的agent执行缺少了一个关键逻辑，就是dag的顺序。现在完全是同时起，而且父结点看不到子结点发生了什么
>
> —— `[U:01a018fd/2026-09-18 13:29]`

> omp内部有通信机制，所以可以用omp自带的通信机制。
>
> —— `[U:01a018fd/2026-09-18 13:30]`

### 4.6 最终形态：非插件 CLI + RPC 宿主

> 对dsh-dog对应的omp插件进行重构，使用非插件形式，用omp rpc进行信息交换，并组织编排。做最简化，删除无用的设计，尽可能复用omp的设计
>
> —— `[U:01a0eb45/2026-09-29 12:29]`

> 决定好新的设计前，请先停下并告诉我，让我来审批。
>
> —— `[U:01a0eb45/2026-09-29 12:30]`

会话内的实施记录（助手原话，不是用户原话）：

> 设计已批准。开始实施：**纯 CLI + 宿主会话模式**、判决走宿主工具回调、允许裁剪 core、清理旧装并替换 skill。
>
> —— `[会话 01a0eb45，2026-09-29 04:42，实施记录]`

这条记录说明设计已获批准；具体批准措辞在 `ask` 工具的选择结果里，未出现在逐字用户输入中。当前仓库的最终形态与这条记录一致：`cli.ts` 提供 `create` / `run` / `status` / `host`，agentic 判据由 `omp --mode rpc` 验证会话执行，判决通过宿主工具 `dog_submit_verdict` 回传。

### 4.7 背景文档与字段命名

> 我觉得这个需要一个general background prompt，例如19就会因为没有任何的background而直接fail。general background prompt可以导入md文件来附加。比如介绍DoG是干什么用的，被检查的DoG是为了解决什么问题的，用户的原始输入是什么。另外例如⑧这个表述不清，「发现工序式中间层」不是通用术语，容易让模型困惑
>
> —— `[U:01a0eb45/2026-09-29 15:32]`

> 在general background中加入我们DoG的设计，防止agent不知道DoG是什么，同时还得在每个节点中都解释一次。在specific background中放的就是触发时所需要的额外背景了。
>
> —— `[U:01a0eb45/2026-09-29 15:38]`

> 我大改了一下DoG元图。现在（判据 Instruction）这个名字改掉，改成goal，我不知道是谁加的这么含糊不清的key名
>
> —— `[U:01a0eb45/2026-09-29 17:09]`

### 4.8 文档风格

> 能不能说人话，不要用黑话。
>
> —— `[U:01a018fd/2026-09-22 14:37]`

> 你契约式压根就没好好写，正常的契约式编程的风格是能一眼看出来意图的，你这玩意儿连自解释都做不到，写得什么鸡巴玩意儿
>
> —— `[U:01a018fd/2026-09-22 14:40]`

> 你能不能说人话？列一堆内部变量我他妈能看得懂？我让你解释，谁让你直接照抄了？
>
> —— `[U:01a018fd/2026-09-22 14:41]`

> 让我手动改。你的改写还是很抽象，完全就顾自己看得懂了，不考虑被handoff到其他agent后能不能看得懂
>
> —— `[U:01a0eb45/2026-09-29 15:36]`

> 「判据草稿」你这玩意儿跟我写的风格有半毛钱关系吗？你这玩意儿自己就违反了我的「不写怎么做」的原则
>
> —— `[U:01a0eb45/2026-09-29 18:27]`

> 第6点说的是人话吗。另外你根本就没有按我的RULES.md的要求来回答
>
> —— `[U:01a14255/2026-10-18 09:40]`

> completion他妈的是什么啊，你这叫design？谁看得懂
>
> —— `[U:01a14255/2026-10-18 09:41]`

> 你这说的是人话吗？你举个例子。你不要用自己创造的黑话和比喻式的词汇来糊弄人
>
> —— `[U:01a14255/2026-10-18 09:43]`

### 4.9 2026-10-18 最近的设计意图

> 1 2是我的设计意图，代码是漏了这些逻辑。6是什么意思？其他的跟代码对齐。
>
> —— `[U:01a14255/2026-10-18 09:39]`

这里的第 1、2 条是技能审计表里的编号：

1. 根节点必须是 `composite`，且 `constraint` 为 `"hard"`；旧代码只强制了 `hard`。
2. 任何组合子树至少要有一个 agentic 判据；旧代码没有这条检查。

第 6 条是 `completion` 的推导措辞：旧技能说“按画布上下顺序推导”，实际实现是“子节点集合 → `all(ref …)`”，顺序只影响写出的数组次序，不参与判定。

## 5. 业主已批准的设计（v0.9 定稿）

以下引用自 [`ground-truth/architecture-0.9.md`](ground-truth/architecture-0.9.md)。该文件头部写明“所有条目均为 owner 已拍板立场；改动需先改本文”。

### 5.1 总则

> 判据只有两个寄主:**代码(脚本)** 或 **自然语言(instruction)**;没有第三种(无"契约/验证器类型/参数白名单/证据格式/工具面"等中间层)。
>
> 引擎只做传话:**递对象 → 收 {结论, 证据} → 汇总**;不解释判据、不规定证据格式、不限制 agentic 工具。
>
> 一切"验证能力"的扩展 = 写脚本 或 写一句话;**引擎零改动**。

这段定稿写在字段改名之前：定稿里的 `instruction` 在当前实现中叫 `goal`（用户 2026-09-29 17:09 明确要求改名）。

### 5.2 图与节点

> **节点类型**
>
> - `composite`:子节点布尔组合(completion AST:`ref/all/any/not/atLeast`)+ 失败传播(contains:`required` + `failure: fatal|tolerable|degrade` + `degradeTo`)+ 依赖门禁(dependsOn,仅调度顺序)。
> - **composite 可选"整体断言"**:verifier 二选一形态,**在子树全部结算后执行**,对象=子树聚合;与子节点逻辑独立(只影响复合节点最终状态)。必带字段:`kind/title/constraint`。
>
> **叶子(只有两种形态)**
>
> - 程序化:判据=脚本;ENGINE 唯一必需参数=捕获副本路径(文件或 tar)。
> - agentic:判据=一句自然语言;无参数、无白名单、无骨架。
>
> - **没有** verifier.id/verifierParams/evidenceSchemaId/allowedTools/grounding 字段。

2026-10-18 用户确认：整体断言**可选，但鼓励最好写**。

### 5.3 捕获与执行

> **捕获(dog_create 时刻)**
>
> - resolve(workspaceRoot 内,防逃逸:相对路径/符号链接检查)→ 读字节 → SHA-256 → 内容寻址存储 `artifacts/<hash>.bin` + 元数据 `{path/digest/exists/byteLength/sha256, tar?: bool}`。
> - **捕获=固定版本**:验证用捕获字节,指针不变。
>
> **执行时对象的交接**
>
> | 形态 | 引擎交 | 说明 |
> |---|---|---|
> | 程序化 | **捕获副本路径(文件或 .tar)**作为唯一必需参数 | 脚本自己决定是否解 tar;其余自理 |
> | agentic | 解包后的完整产物(单文件或解 tar 后的目录树)放进该叶私有工作区;instruction 随 prompt | 子代理读工作区;免解包 |
> | composite 整体断言 | 子树聚合(tar):程序化=tar 路径;agentic=解包目录树 | 时机=子树结算后 |

定稿里的 `tar` 是当时的目录捕获形式。当前实现把目录冻结成克隆树，身份是 `tree:<manifest digest>`；旧版本写出的 `.tar` 捕获仍然可以读取。

### 5.4 结算、失败、继承

> - 叶子 state:pass→success / fail→failure / inconclusive→needs_human。
> - composite:completion AST + contains(fatal/tolerable/degrade)结算;**整体断言的结果并入该节点最终状态**(断言被跳过/无法判 = 按 inconclusive 处理)。
> - 根(hard):success/failure/partial_success(仅 allowPartialRoot)/needs_replan/infeasible/cancelled。
>
> - 判定锚点 = **对象捕获 hash + 判据身份(脚本名+脚本文件自身 hash / instruction 全文 hash)**。
> - 双匹配且 prior 同契约 → `inherited`;否则重验。

注意：v0.9 定稿列了 `infeasible`；2026-10-18 用户确认删除，当前 `RootTerminalState` 不再包含它。

### 5.5 OMP 迁移的五项已确认决策（历史）

`ground-truth/omp-port-plan.md` §4 记录了 2026-09-17 已确认的五项决策：

| # | 决策 | 当时的结果 |
|---|---|---|
| 1 | 驱动权 | 模型派发任务 + 扩展做判据权威：`dog_run` 只做调度与判据，模型用原生 `task` 派发；扩展是状态与判据的唯一权威 |
| 2 | 判据内核 | 两类都保留：脚本判据原样（`pi.exec`）；agentic 判据保留“instruction + 冻结对象 → 结算文件”契约，执行者换成模型派发的只读 `dog-verifier`；执行叶子用 `task` 的原生 `isolated:true` 隔离 + 自动回并 |
| 3 | 展示层 | 只做 TUI（状态行 + widget + `/dog` 报告卡） |
| 4 | 部署形态 | 先本机直装 `~/.omp/agent/extensions/dog/`，跑通再定仓库 |
| 5 | 存储 | `<项目>/.omp/dog/` |

**这五项不是最终形态。** 2026-09-29 用户要求“非插件形式，用 omp rpc 进行信息交换”，第 1–4 条被取代，第 5 条保留。当前实现不派发 `task`，也不写结算文件；每个 agentic 判据由 `run` 启动一个 `omp --mode rpc` 验证会话，判决通过宿主工具 `dog_submit_verdict` 回传。

## 6. OMP 最终实现（as built）

**最终版的组成**：v0.9 的图与判据语义（§5），加上 2026-09-29 的非插件 CLI + RPC 形态（§5.5 的取代说明），加上 2026-10-18 的根节点与分支判据强制（§3），再加上当前 `omp-dog` 实现（本节）。

这一节是**实现事实**，不是用户原话。核对位置：`README.md`、`skills/omp-dog-skill/SKILL.md`、`core/`、`omp/`、`studio/`、`test/`。

### 6.1 入口与形态

- 入口是普通程序 `cli.ts`，不是 OMP 扩展。
- 四个命令：`create` / `run` / `status` / `host`。
- `host` 启动一个 OMP 会话，并通过 `set_host_tools` 提供 `dog_validate` / `dog_create` / `dog_run` / `dog_status`。
- 每个 agentic 判据由 `run` 自己启动一个 `omp --mode rpc` 验证会话；判决通过宿主工具 `dog_submit_verdict` 回传。
- 状态存储在 `<项目>/.omp/dog/`，随项目仓库走。

### 6.2 图协议（schemaVersion `0.9`）

- 顶层 6 个必填字段：`schemaVersion` / `id` / `root` / `nodes` / `contains` / `dependsOn`；可选 `background`。
- `root` 必须是 `composite`，`constraint` 必须是 `"hard"`；`create` 强制。
- `leaf`：一个 verifier；`composite`：`completion` 表达式 + 可选整体断言。
- `completion`：`ref` / `all` / `any` / `not` / `atLeast`。
- `contains`：`required` / `failure`（`fatal` / `tolerable` / `degrade`）/ `degradeTo`。
- `dependsOn`：`{source, target}`，读作“source 等 target 完成”；仅调度顺序。
- `target`：工作区相对路径（文件或目录），或 `{kind:"git", ref, path?}`。
- `background`：`general` 稳定层 + `specific` 每次触发层；两者都在 `create` 时冻结，并计入 agentic 判据身份。

### 6.3 两种判据

- **programmatic**：脚本库里的脚本；引擎把冻结副本路径作为唯一参数；stdout 写 `{"verdict":"pass|fail|inconclusive","evidence":...}`。脚本不在库、执行失败、非零退出、输出不是 JSON/对象、`verdict` 非法，全部结算为 `inconclusive`。`evidence` 缺省不影响判决，只写入占位证据。
- **agentic**：一句 `goal`；引擎把冻结对象和 `goal` 交给一个只读验证会话；会话必须调用 `dog_submit_verdict`。会话结束还有 5 秒宽限；到预算仍未交判决，结算为 `inconclusive`，目标落 `needs_human`。

### 6.4 捕获

- 文件：流式哈希；优先 `COPYFILE_FICLONE_FORCE`，再用平台克隆（macOS `cp -c`，Linux `cp --reflink=always`），最后字节复制。
- 目录：按文件清单哈希，身份是 `tree:<manifest digest>`；用 CoW 克隆给验证会话。
- git：解析 ref 到 commit，用 `git archive` 物化提交树；未提交改动不参与；身份是 `git:<commit>[:<path>]`。
- 解析不到的 git ref：捕获为 `exists:false`，摘要前缀 `missing:`；目标最终由判据决定，常见结果是 `needs_human` 或 `failure`。

### 6.5 状态与继承

- 目标状态：`success` / `failure` / `needs_human` / `pending` / `running` / `cancelled` / `invalidated` / `partial` / `inherited` / `blocked`。其中 `invalidated` 在类型与调度判定里存在，当前实现没有产生路径。
- 根终态：`success` / `partial_success` / `failure` / `needs_replan` / `cancelled`；`infeasible` 已于 2026-10-18 删除。
- 继承标识：`sha256({对象摘要, 判据身份})`；判据身份是脚本内容哈希，或 `goal` 文本 + 图背景摘要。对象、`goal`、背景任一变化都会重判。

### 6.6 Studio

- `bun run studio <图文件.json>` 启动 Drawflow 画布。
- 画布上蓝色实线=包含，橙色虚线=依赖。
- 组合节点的 `completion` 留空时，保存会写成 `all(ref …)`，顺序只决定数组写法；`any` / `not` / `atLeast` 需要显式填写。
- 保存前跑与 `create` 同一个校验器；不通过就报错，不写文件。
- 每次保存留下 `<图>.bak.<本地时间戳>`（只保留最近 5 个），节点位置写在 `<图>.layout.json`。

### 6.7 验证

- `bun run check`：lint、格式检查、类型检查、64 条测试。
- `bun run smoke`：全程序化图被拒绝、agentic 判据、继承、证伪、目录目标、git 目标；共四个模型回合。
- 示例图：`examples/article-quality.graph.json`、`paper-excellence.graph.json`、`do-dog-genesis.graph.json` 在当前规则下都能通过解析。

## 7. 已确认决定、实现位置、非 ground truth

### 7.1 2026-10-18 已确认的决定

| 主题 | 决定 | 依据 |
|---|---|---|
| composite 整体断言 | 可选，但鼓励最好写 | 2026-10-18 确认；skill 与 README 已写成“可选，建议写” |
| 非根 `soft` | 只告警，不改变组合结果 | 2026-10-18 确认 |
| 根节点粒度 | 根节点保持最模糊、语义空间大、保留用户原始想法；细化放在下层 | 2026-10-18 确认；skill §9 已改写 |
| 用户迭代 | 写图前、拆解后、运行前都要主动邀请用户确认；用户模糊的源需求需要频繁确认 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 术语 | 严禁比喻词与词典查不到的含义；抽象不等于比喻；中文常见翻译在词典里查不到时，使用词典能查到的英文通用术语 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 写给其他 agent 的话 | 可理解性靠实践验证；一个概念一个词；精炼准确；`goal` 写标准不写操作步骤 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 抽象层 | 写图先立抽象层；抽象不等于总结、归纳、分类；每一层只回答一个问题 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 元图自检 | 写完图后用 `do-dog-genesis` 跑一遍，读判词，再和用户确认 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 图版本管理 | 每张图用 git 管理；`vN` 提交完整版本、分支保存备选分解、tag 标记接受版本 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| 迭代纪律 | 沿用 agile learning：一版一个缺口；当前图完整；缺口分内在矛盾、未 spec 清楚、扩展需求，内在矛盾优先；提交用 `vN` 约定 | 2026-10-18 确认；dog-graph-authoring 与 omp-dog-skill 已更新 |
| `infeasible` 根终态 | 删除；当前 `RootTerminalState` 不再包含它 | 2026-10-18 确认；`core/model.ts` 已删除 |
| git 目标 | 保留 `git archive` 物化 commit | 2026-10-18 确认 |

### 7.2 git 目标使用位置

- 图协议：`core/model.ts` 的 `TargetSpec`、`core/graph.ts` 的解析；
- 捕获：`core/storage.ts` 的 `captureGitTarget`，用 `git archive` 物化 commit，记录 `form:"git"`、`git:<commit>[:<path>]` 和 `{ref, commit, path}`；
- 报告：`omp/report.ts` 输出 `git:<ref>[:<path>]`；
- 测试：`test/capture.spec.ts` 覆盖 commit 捕获、子树、未提交改动不移动继承标识、解析不到的 ref、非 git 仓库；
- 画布：`test/studio.spec.ts` 覆盖 git 目标的往返；
- 冒烟：`dev/smoke.sh` 的 case 6；
- 示例图：当前 `examples/` 里没有使用 git 目标的图。

`omp wt CoW` 在当前实现里没有被使用。

### 7.3 已解决的口径冲突

- **`dependsOn`**：旧实现把依赖当成成功门禁，并留下 `blocked` 无法释放的状态；v1.2.0 改成完成门禁（任意终态），等待方可重查。当前 README 写“scheduling gate, nothing more”。
- **`completion` 推导**：旧 skill / README 写“按画布上下顺序推导”；实际实现是子节点集合 → `all(ref …)`，顺序只影响数组写法。当前文档已按实现改正。
- **`missing` 状态**：旧 README 写“解析不到的 git ref 结算为 missing”；实际是捕获对象 `exists:false` + 摘要前缀 `missing:`，目标由判据结算。
- **`find` 工具**：你明确说 `find` 很花钱并已关闭；当前默认工具面是 `read,grep,glob`，需要时用 `OMP_DOG_VERIFIER_TOOLS` 选入。
- **OMP 形态**：2026-09-17 的插件方案已被 2026-09-29 的“非插件 CLI + RPC 宿主”取代；`omp-port-plan.md` 的插件部分只作历史记录。

### 7.4 非 ground truth

- 助手的解释、旧 skill 的措辞、旧 README 的转述；
- 2026-10-18 会话里助手对 `completion` 的解释（用户已明确否定其表达方式）；
- `dog-v02-agentic-ci` 旧技能（已归档，工具名和流程属于 DSH 时代）；
- `find` 默认值、`soft` 告警等实现细节，除非在上面的用户原话或批准设计里出现过；
- `ground-truth/omp-port-plan.md` 中已被 2026-09-29 重构取代的插件形态。

## 8. 维护规则

1. **先查本文，再改 skill / README / 代码。** 如果实现与本文冲突，先判断是实现漏了设计，还是设计已经变更。
2. **新增用户原话时逐字追加**，带会话编号和时间；不要用助手转述替代原话。
3. **把“用户原话”“批准设计”“实现事实”分开写。** 不要把实现细节写成用户批准过的设计。
4. **不要发明术语。** 写 DoG 的文档时，先用普通中文说清楚“谁在什么时候做什么”，再给字段名。
5. **例子优先。** 解释 `completion`、`contains`、`dependsOn` 这类字段时，必须给一个真实图文件里的例子。
6. **设计变更要留痕。** 在 §3 的表格里加一行：时间、之前、之后、依据；不要静默改口径。
7. **完整提取不删减。** `ground-truth/USER-INPUTS.md` 是逐字原件；需要精简时另写摘要，不回写原件。
8. **根节点保留原意。** 不要把根节点写成详细清单或阈值；精度放在子节点和叶子。
9. **写图必须邀请用户迭代。** 写图前、拆解后、运行前都要请用户确认；不要把 agent 的解读当成用户意图。
10. **写图先立抽象层。** 抽象不等于总结、归纳、分类；出现混杂、重叠、无法穷尽时，回到抽象层。
11. **写完图后用元图自检。** 准备 `generated-dog.graph.json`、`general.md`、`specific.md`，运行 `do-dog-genesis`，读判词后再和用户确认。
12. **每张图用 git 管理。** 按 `vN: <动机> → <机制>` 提交完整版本；分支保存备选分解；tag 标记接受版本；原版要能随时找回。
13. **按敏捷学习迭代。** 一版只回答一个缺口；当前图完整；缺口清单分内在矛盾、未 spec 清楚、扩展需求，内在矛盾优先。
14. **术语必须可查。** 严禁比喻词和词典查不到的含义；中文常见翻译在词典里查不到时，使用词典能查到的英文通用术语；抽象不等于比喻。
15. **写给其他 agent 的话要能被实践验证。** 一个概念一个词；删掉重复；`goal` 写标准，不写操作步骤；用元图或真实 run 检查可理解性。
16. **运行必须到终态。** `omp-dog run` 被后台化时用 `wait` 或 `omp-dog status` 确认；元图自检使用工作区内的 `.meta/`，不要使用 `/tmp`。

## 9. 复现与验证

```bash
# 列出会话
ompsess list --limit 400

# 取两个主要设计会话的用户消息
ompsess show 01a018fd --roles user --max-chars 240 --budget 40000
ompsess show 01a0eb45 --roles user --max-chars 240 --budget 30000

# 查 OMP 重构的批准与实施
ompsess find "非插件|rpc|审批" 01a0eb45 --max-chars 220 --limit 30
ompsess entry 01a0eb45 264 --budget 14000

# 当前实现验证
bun run check
bun run smoke
```

来源文件：

- [USER-INPUTS.md](ground-truth/USER-INPUTS.md)
- [architecture-0.9.md](ground-truth/architecture-0.9.md)
- [omp-port-plan.md](ground-truth/omp-port-plan.md)
- [CHANGELOG.md](ground-truth/CHANGELOG.md)
- [graph-history.md](ground-truth/graph-history.md)
