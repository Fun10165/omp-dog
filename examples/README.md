# DoG 演示模块

四张可直接运行的演示图,对象是工作区里的文件(把 `target` 改成你的相对路径即可)。

## 1. `article-quality.graph.json` — 非形式化目标的四维拆解

把「这是一篇真正有质量的好文章」(非形式化、无唯一判准)拆成四个可独立评看的子目标 + 一个根整体断言:

- `no-slop` — AI 味儿(模板腔/空口号/模糊词)
- `dense-fun` — 信息密度与趣味(每段有思想+证据)
- `readable` — 易懂、符合认知规律(定义先行/段间有桥)
- `human-qual` — 人类质感(句式节奏/有立场)
- `root` — 单维都过后,作为一篇**完整文章**是否成立(整体断言,只降不升)
- `phrase-hint` — 程序化辅助(模板词表脚本,soft/tolerable)

**要演示**:四维全部由 agentic 验证会话判定;程序化只做辅助;根节点整体断言只会降级。

## 2. `dog-smoke-multi.graph.json` — 多级 + 混合判定(功能全景)

- **3 层结构**:`root` → `content-group` → 四个 agentic 叶;两个 composite 各带整体断言
- **程序化叶**:`phrase-hint`(slop-phrases)、`file-nonempty`(file-non-empty)
- **依赖边**:`content-group` 依赖 `file-nonempty`(`source` depends on `target`)
- **失败传播**:任一 hard 子项失败 → 该组失败 → 根失败;`tolerable` 项不影响根

## 3. `do-dog-genesis.graph.json` — 元图（把关「一张生成的 DoG 图」）

19 个节点（13 叶 + 6 组合），全部判据都是 agentic，对象是 **`generated-dog.graph.json`**。
图级背景分两层，两层都会进**每个**验证者的简报：

| 层                     | 模板文件                                                   | 内容                                                                                     |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `general`（稳定）      | [`do-dog-genesis.general.md`](do-dog-genesis.general.md)   | 判定契约：判据从哪来、三档结论的含义、怎么提交、沉默的后果；DoG 的字段约定。原样拷贝即可 |
| `specific`（每次触发） | [`do-dog-genesis.specific.md`](do-dog-genesis.specific.md) | 这次在判什么、用户的**原话**；两节待填                                                   |

跑它之前，工作区里要有三样东西：

- `generated-dog.graph.json` — 待评的那张图；
- `general.md` — 从 `do-dog-genesis.general.md` 拷贝；
- `specific.md` — 从 `do-dog-genesis.specific.md` 拷贝并填写两节（没有它，「覆盖率」与「无过度设计」两条判据无法判定）。

```bash
omp-dog create <repo>/examples/do-dog-genesis.graph.json --project .
omp-dog run do-dog-genesis --project .     # 14 条判据 = 14 个验证会话（并发 4 时约数分钟）
```

## 4. `team-sync-report.graph.json` — 汇报质量门禁

面向「给团队写的同步报告」的全 agentic 例子。

## 5. `paper-excellence.graph.json` — 「优秀论文的标准」

对象是一篇论文(`paper.pdf`,允许在编译时缺失)。这张图由第一性原理分解得来,不是条目清单:

- **根(公理)**:读者只读这份材料,就能相信并使用作者给出的判断。
- **五条一级性质**:主张(那个被传出去的判断本身)、依据(为什么它可以被相信)、不失真(材料与真相之间没有系统性偏移)、记录(别人能不能自己重做)、接收(读者能不能取走);共 41 个节点,其中 28 片是可独立判定的叶子。
- **失败严格度**:主张、依据、不失真、记录四组任一叶子失败即致命;接收组及其叶子标 `tolerable`(降级为 `partial_success`,如实记录,不静默通过)。
- **判据来源**:Nature 编辑标准与报告标准(期刊口径)、NeurIPS 检查清单与 ICLR/ICML 审稿指引(会议口径,本图未采用)、三篇代表作(DeepSeek-R1 的 Nature 正式版、GPT-3、Attention Is All You Need)。
- 这套写法的完整方法(公理、失败方式递归、四个问题、划分法、防错放检验)见 [`DOG-TRUTH.md`](../DOG-TRUTH.md) 的“设计：DoG 图写作方法”。

## 怎么跑

```bash
cd <项目目录>
<repo>/cli.ts create <repo>/examples/article-quality.graph.json --project .
<repo>/cli.ts run article-quality --project .            # 退出码 0 = success/partial_success
<repo>/cli.ts status article-quality --project .         # 逐目标状态与证据
```

在 `host` 会话里同样四件事是四个工具:`dog_validate` / `dog_create` / `dog_run` / `dog_status`。

## 预期行为(可当验收清单)

- **agentic 叶**:引擎为自己的每个目标起一个 `omp --mode rpc` 验证会话(只读工具面),判决经
  `dog_submit_verdict` 回到引擎;报告里带 `verifier.sessionFile`(转写路径)。
- **程序化叶**:立即执行、不排队;输出同样是 `{"verdict","evidence"}`。
- **复跑同图(对象+判据不变)**:已结算目标标记 `inherited`(复用,不再判定)。
- **子树失败**:composite **跳过**自己的整体断言,原因定位到具体子项。
- **判不了**:`needs_human`(根为 `needs_replan`)——这是设计内的诚实,不是失败。
- **超时或没交判决**:同样落 `inconclusive → needs_human`,绝不通过。

## 6. `skill-quality.graph.json` — skill 编写质量门禁

对象是一个 skill 目录（默认 `skill/`）。五条质量轴：触发与范围、单一真相、脱离作者上下文、分层与长度、相对基线的收益。

- 每个质量轴下面把确定性检查放进 `scripts/`，语义判断放进 agentic 叶子。
- 确定性检查（frontmatter、行数、绝对路径、凭据与高熵 token、引用直连/嵌套、引用用途与读取时机、超长示例、evals 存在性）由 `scripts/skill-*.js` 在 `omp-dog create` 之前单独运行；本图只做语义判断。

用法：

```bash
# 把 skill 放进 skill/，把 skill-quality.general.md 和 skill-quality.specific.md 复制到项目根目录
omp-dog create <repo>/examples/skill-quality.graph.json --project .
omp-dog run skill-quality --project .
```

`benchmark.json` 由 `skill-creator` 的评测流程产生；没有它，`evidence` 组无法通过。

`skill-quality.specific.md` 里要填目标任务、目标模型和门槛（token、时间、重复次数下限）；没有门槛时对应判据判 inconclusive。正文行数由 `structure-scan` 报告 500 行警告。
