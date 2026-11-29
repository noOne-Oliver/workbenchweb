# 产品调研：AI 编码代理的「执行 / 编排 / 验证」三层市场（2026-11）

> 调研日期：2026-11-29 · 对象：noOne-Oliver/workbenchweb（Web 版 v0.2.0）
> 结论先行：**这个项目真正的资产不是「多智能体编排」，是「六道确定性护栏 + 阶段硬边界 + 可恢复账本」。编排层已经被免费送掉了，验证层还在收钱。**

---

## 1. 项目现状快照（全部可复现）

| 项 | 事实 | 怎么复现 |
|---|---|---|
| 代码量 | src + web + tests + scripts ≈ 13.7k 行，**0 个 npm 依赖** | `find . -name '*.mjs' \| xargs wc -l` |
| 提交 | 40 commits，2026-11-18 → 2026-11-25（**8 天**） | `git log --oneline \| wc -l` |
| 测试 | 124 项，本机干净 clone 跑出 **123 过 / 1 挂**（并行下 flaky，单文件跑全绿） | `npm test` |
| 仓库热度 | **0 star / 0 fork**，无 issue、无 Release、无外部贡献者 | GitHub 页面 |
| 平台 | Node ≥ 22.5；Web 版 macOS/Linux；离线包 linux-x64 + darwin-arm64 | README |
| 引擎 | `mock`（假）/ `stage`（确定性）/ `opencode`（真）/ `builtin`（OpenAI 兼容 loop） | `src/runner/providers/` |
| 集成 | **没有** GitHub / GitLab / Linear / Slack / 飞书 / Docker / Windows | `grep -ri "github\|docker\|slack" src web` |
| 快速开始 | **坏的**：`sandbox/` 被 gitignore，`npm run init` 只打印两行不建 demo 仓库，随后 enqueue 静默接受不存在的仓库，worker 报错后被吞、任务弹回 queued | 见 §5.1 |

一句话：**工程完成度远高于它的分发状态。** 这是一个「内核已经写完、还没有第一个用户」的项目。

---

## 2. 市场分四层，每层的经济学完全不同

| 层 | 解决什么 | 代表玩家 | 价格 | 2026 年的状态 |
|---|---|---|---|---|
| **执行层** | 把代码写出来 | Claude Code、Codex、Copilot cloud agent、Jules、Devin、Cursor、opencode、Qoder | $0–40/席/月 | **正在商品化**。SWE-bench Verified SOTA 已到 ~95%，GitHub 把「assign issue → draft PR」做成了原生功能（$10–39/席） |
| **编排层** | 一次跑很多个、在一个地方看和合 | Vibe Kanban、Conductor、Superset、Paperclip、Emdash、Crystal | 免费或 $20–60 | **免费送 + 公司死亡**。Bloop 2026-04-10 关停（「绝大多数是免费用户，找不到让我们兴奋的商业模式」）；Conductor 被 Meta 收购后 11-04 宣布停服、11-13 又反转 |
| **验证层** | 证明「真的对了」 | Greptile、CodeRabbit、Qodo、Augment、Graphite、Copilot code review | $24–72/席/月 | **唯一在稳定收钱的一层**。Maritan/CodeAnt 基准上最好 F1 只有 64.3%（Qodo Extended），Greptile 40.6% |
| **流程层** | 动手前把目标和边界定死 | Kiro、GitHub Spec Kit、OpenSpec、BMAD（~55k★） | 免费或随 IDE | 免费、被 IDE/方法论占据；**但它们只生成文档，不在执行时强制** |

**关键判断：WorkbenchWeb 现在站在第二层（编排），但它最独特的资产在第三、四层。**

---

## 3. 六个必须吸收的市场信号

### 3.1 能力已饱和，竞争点从「会不会写」转到「敢不敢合」
SWE-bench Verified 的 SOTA 约 95%，OpenAI 已在 2026-02 弃用该基准。**「agent 能写代码」不再是卖点**；卖点是「写完之后，凭什么信」。

### 3.2 「伪绿」是有学术结论的真问题
arXiv 2603.00520（SWE-ABS）复评发现：**头部 agent 的「已解决」补丁里，每 5 个就有 1 个语义上是错的**，只是弱测试没暴露；加强测试套件后，原本通过的补丁被拒 19.71%，第一名从 78.80% 掉到 62.20%。
→ 这正好是 WorkbenchWeb 四道护栏（删测试 / 空断言 / 同义反复 / 回归基线）在解决的问题。**但项目目前只在自己写的 6 个 toy 任务上证明过，没有公开基准。**

### 3.3 编排层不是生意，是获客入口
Bloop 的原话：「vast majority are free users」。Conductor 的定价是 Pro $50、Teams $60/席，但被 Meta 收购后进入停服—反转的动荡。
→ **不要把「看板 + 并行」当卖点**，它是入口，不是收入。

### 3.4 GitHub 已经把「issue → PR」做成了默认路径
2026-02 起，GitHub 上可以把 issue 直接 assign 给 Copilot / Claude / Codex，自动开 draft PR；Copilot cloud agent 单任务 59 分钟上限、一次一个 PR。价格 $10–39/席。
→ 任何要求用户「离开 GitHub、到我的页面建任务」的产品，都要正面回答「为什么不用原生」。

### 3.5 验证层能收钱，但拼的是准确率
- Greptile：Starter 免费，Pro $30/席，企业可私有化（air-gapped）。
- CodeRabbit：Essentials $24 / Team $48 / Advanced $72，企业含自托管、SSO、审计。
- Qodo：$30/席，企业可自托管。
- 准确率：CodeAnt 20 万 PR 基准上 Qodo Extended F1 64.3%、Augment 53.8%、Greptile 40.6%。
→ 这层的买方是**团队/企业**，不是个人；买单理由是「少出事故 + 少 review 时间」，不是「省 token」。

### 3.6 中国市场：钱在企业私有化，不在个人订阅
IDC：2025 年中国 AI 编程市场 **¥3.99 亿**，2026 年底预计 **¥11.73 亿**；阿里 Qoder 份额 47.6%，服务数十万家企业，**企业收入占其总收入 70% 以上**；Gartner 2026 已单列「Enterprise AI Coding Agents」象限。
→ 国内真正付得起钱的需求是：**内网/私有化 + 审计 + 国产模型 + 不把代码传出去**。这恰好是 GitHub 云 agent 覆盖不到的地方。

---

## 4. 竞品对比矩阵

| 维度 | **WorkbenchWeb** | Vibe Kanban | Conductor | GitHub Copilot cloud | Kiro + Spec Kit | Greptile / CodeRabbit | Qoder |
|---|---|---|---|---|---|---|---|
| 定位 | 人只签字的后台执行器 | 多 agent 看板 | Mac 本地并行 + 云沙箱 | issue → draft PR | 规格驱动 IDE | AI code review | 国产全栈平台 |
| 执行位置 | 本地 / 内网（可离线单包） | 本地 | Mac 本地 + 云 | GitHub 云沙箱 | 本地 IDE | 云 / 私有化 | 云 / 专属部署 |
| 隔离 | git worktree | git worktree | worktree + 云 VM | GitHub Actions VM | 本地进程 | 无（只读 diff） | 云 VM |
| 确定性护栏 | **6 项 + 2 阶段闸门** | 无 | 无（有 Checks tab） | 测试 + 日志（官方声明「不能替代 review」） | 生成后不管 | AI 判断 | 部分 |
| 目标/边界强制 | **allowedGlobs 越界即 FAIL** | 无 | 无 | 无 | 文档级 | 无 | 无 |
| 人工闸门 | **两段（初筛→终审）** | 看板拖拽 | diff + 评论 | PR review | 无 | PR 评论 | 审查 |
| 成本控制 | **预算熔断 + 体量分级** | 无 | 无 | credits | 无 | 按席位 | credits |
| 崩溃恢复/审计 | **事件账本 + 自愈 + 全程可追溯** | 无 | 无 | 会话日志 | 无 | 审计日志（企业版） | 有 |
| 价格 | MIT 免费 | Apache-2.0 免费 | $50–60/席 | $10–39/席 | 免费/IDE | $24–72/席 | 订阅 + 企业 |
| 最大短板 | **0 用户、无 PR 集成、无沙箱、无基准** | 公司已死、无验证 | 只支持 Mac、闭源 | 只在 GitHub、59 分钟上限、不管「对不对」 | 不强制、不验证 | 不管执行、只评论 | 闭源、重 |

**读法**：WorkbenchWeb 唯一「人无我有」的组合是 **确定性护栏 × 硬边界 × 可恢复账本 × 离线部署**。它唯一「人有我无」的是 **分发、PR 集成、沙箱、公开基准**。

---

## 5. 差距清单（按「会不会让人直接放弃」排序）

### P0 — 不修就没有第二个用户
1. **30 秒快速开始是坏的**（实测）：`sandbox/` 在 `.gitignore` 里，仓库里根本没有 demo 仓库；`npm run init` 只打印「账本就绪」，不建仓库；`enqueue --repo ./sandbox/demo` 不校验路径存在；worker 报「目标不是 git 仓库」后被 `catch` 吞掉、任务弹回 `queued`，**界面上只看到「排队中」**。
2. **测试在并行下不稳定**：干净机器 `npm test` 是 123/124（`idle timeout` 与两个 `server-auth` 用例），单文件跑全绿 → 端口/临时目录共享。
3. **CI 不覆盖 README 路径 A**：CI 只跑单测和三个自带临时仓库的 demo，所以这个坏掉 8 天没人发现。
4. **README 的数字与事实漂移**：写「124 项全过」，实际 123；写「npm run init 初始化 demo 仓库」，实际没有。

### P1 — 不修就留不住用户
5. **没有 PR 出口**：合并发生在本地主仓库，不产生 GitHub/GitLab PR，review 没法落在团队已有的流程里。
6. **没有沙箱**：agent 以当前用户权限跑，能读 `~/.ssh`、能写工作区外（虽然 prompt 里禁止）。企业安全评审过不了。
7. **没有通知**：任务停在人闸门时，没人知道——「收件箱」需要主动打开才成立。
8. **激活路径太长**：要装 Node ≥22.5、要理解 worktree/账本/预算，才能看到第一个 done。

### P2 — 不修就证明不了价值
9. **护栏没有公开基准**：只有 6 个自己写的任务（slugify / median / clamp…），没有召回率、误报率、和商业 reviewer 的对照。
10. **没有变异测试**：抓得住「删测试/空断言」，抓不住「测试还在但没覆盖到改动」。
11. **单 runner**：一台机器一个 worker，团队场景排队。

### P3 — 不修就收不了钱
12. 无 SSO / 审计导出 / 保留策略；无 Windows；国产模型只做了 OpenAI 兼容这一层，没做限流与鉴权实测；无多 runner 高可用。

---

## 6. 战略建议：一个内核，三个卖法

| 路径 | 卖什么 | 给谁 | 证据 | 风险 |
|---|---|---|---|---|
| **A. 继续做「AI 团队执行器」** | 后台跑 + 人只 review | 个人开发者 | 已有 6 单实测、成本减半 | 与 GitHub 原生 + 免费看板正面竞争；Bloop 已证明个人免费用户撑不起生意 |
| **B. 转做「合并闸门」**（推荐做前门） | `wb verify`：对任意 diff/PR 跑六道确定性护栏，出可签字的证据包 | 用任何 agent 的团队、CI | 护栏是唯一「人无我有」的资产；验证层是唯一在收钱的一层 | 需要公开基准证明有效；要接 PR |
| **C. 内网执行器**（推荐做收入） | 私有化 + 审计 + 国产模型 + 离线包 | 国内中大型研发团队 | IDC 市场 ¥3.99 亿→¥11.73 亿；Qoder 企业收入 >70% | 销售周期长；需要 SSO/沙箱/支持 |

**推荐顺序：B 做前门（land）→ A 做容器（expand）→ C 做收入（monetize）。**

理由：
1. B 不要求用户换掉现有 agent，**把「采用」从「迁移」降级成「加一道命令」**——这是把 0 用户变成 10 个用户的最短路径。
2. B 的产物（护栏报告）同时是 A 的证据包和 C 的合规材料，**一份投入三处复用**。
3. C 是唯一能收钱的路径，但它的前置条件（沙箱、SSO、审计）正好是 B/A 已经要做的工程。

**一句话定位**：
> 别人的 agent 写代码，我们负责在合并前把「真的对了」变成一份可签字的证据。

**明确不做**（写进路线图，防止越做越散）：多租户 SaaS、富 UI 代码批注、跨仓库大重构自动合并、自研模型、公有云托管。

---

## 7. 对现有 GTM 结论的三处修正

| 原 GTM 判断 | 调研后的修正 |
|---|---|
| 「买家是个人，不是团队」 | 个人是**使用者**，不是**付款人**。Bloop 的免费用户结构已经证明：只做个人，最后没有收入。个人版负责传播，团队/企业版负责收钱。 |
| 「竞争不是 Cursor，是『没有』」 | 2026 年的「没有」已经变成「GitHub 原生 assign issue」。真正的竞争是 **GitHub + 免费看板**，所以必须回答「为什么不用原生」——答案是：原生不验证、不管边界、不能内网。 |
| 「开源 + 本地优先是转化率」 | 成立，但**免费不是商业模式**。MIT 可以保留做传播，团队版/企业版必须从一开始就设计付费边界（审计导出、SSO、多 runner、支持），否则会重演 Bloop。 |

---

## 8. 数据来源

- SWE-bench Verified 饱和与 SOTA：benchgen.com/benchmarks/princeton-nlp-openai/swe-bench-verified（2026-06）
- SWE-ABS 伪绿研究：arxiv.org/abs/2603.00520（2026-02）
- Vibe Kanban / Bloop 关停：crewlyai.com/en/blog/vibe-kanban-alternative；latent.space/wiki/louis-knight-webb/
- 编排工具星数与横评：soft-innovation.ch/blog/16（2026-08）；augmentcode.com/tools/open-source-agent-orchestrators
- Conductor 定价与 Meta 收购后的停服/反转：traycer.ai/compare/best-parallel-coding-agent-tools（2026-10）
- GitHub 原生 assign issue 给 agent：github.blog/changelog/2026-02-04-claude-and-codex-are-now-available-in-public-preview-on-github
- Copilot cloud agent 价格与 59 分钟上限：convly.ai/best-ai-coding-agents-2026；getrush.ai/compare/codex-cloud-alternatives
- AI code review 价格与 F1：greptile.com/content-library/best-ai-code-review-tools；codeant.ai/blogs/ai-code-review-benchmark-results-from-200-000-real-pull-requests；thetoollib.com/rankings/best-ai-code-review；devtoolsreview.com/best-for/best-ai-coding-tools-code-review
- 中国 AI 编程市场与 Qoder 份额：36kr.com/p/3898185186002565（IDC 2025 报告，2026-07）；alibabacloud.com/en/about/gartner-aica-2026
- 规格驱动工具对比：spec-weave.com/docs/compare/spec-driven-development-tools；uvik.net/blog/spec-driven-development-benchmark；netling.digital/blog/spec-driven-development-ai-software-factory
