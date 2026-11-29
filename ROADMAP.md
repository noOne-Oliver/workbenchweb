<!-- wb:roadmap v1 -->
# 路线图（ROADMAP）

> **这份文件是目标的数据源，不是文档装饰。**
> `src/core/roadmap.mjs` 会解析它：当前阶段和条目的验收标准会被注入每一次 agent 调用的提示词；
> `npm run roadmap:check` 在 CI 里校验结构；任务挂上 `RM-x.y` 后，`roadmap_alignment` 闸门会检查改动有没有越出该条目的范围。
> 人改目标改这里，不要改提示词。

**北极星指标**：每次合并的人工裁决时间中位数 **< 3 分钟**，且合并后 7 天内回滚率 **< 1%**。
**辅助指标**：护栏命中率（真抓到问题的任务占比）**≥ 15%**；激活（clone → 第一个 `done`）**< 10 分钟**；D7 仍提交任务 **> 25%**。

**一句话定位**：别人的 agent 写代码，我们负责在合并前把「真的对了」变成一份可签字的证据。

---

## 怎么用这份路线图（人和 agent 都适用）

1. **只做当前阶段 `status: active` 的条目**。后面阶段是方向，不是待办；提前做 = 越界。
2. **完成定义 = 该条目下每一条「验收」都能被一条命令或一个产物证明**。证明不了就说没做完。
3. **不许修改验收标准来迁就实现**。要改目标，走文末「变更记录」，写清为什么。
4. **越界的想法写进 backlog**（`docs/backlog.md` 或 issue），不要在实现阶段顺手做。
5. 提交信息带条目号：`feat(guard): RM-2.2 变异测试护栏`。
6. 改护栏、状态机、账本、路线图本身，必须跑 `npm test && npm run roadmap:check`。

---

## 当前阶段：P1

---

## P0 — 可信：让第一次运行成功

status: done
closed_at: 2026-11-29
goal: 任何人在干净机器上 10 分钟内拿到第一个 `done`，并且对外说的每个数字都能复现。
exit: 干净 clone → 第一个 done < 10 分钟；`npm test` 连续 10 次全绿；CI 覆盖 README 路径 A；README 数字与命令一致。
close_evidence: 四条 exit 全部有命令或记录——`verify:quickstart` 12 项断言进 CI；`npm test` 连跑 10 次 140/140；CI 破坏性验证红在正确的那一步（PR #1 / run 46264616077）；README 每个数字挂复现命令。

### RM-0.1 修复 30 秒快速开始

status: done
done_at: 2026-11-29（`git log -1 8944e64`）
goal: `npm run init` 真的建出可跑的 demo 仓库，失败必须可见。
- 验收: `rm -rf sandbox data && npm run init && npm run enqueue -- --title "实现 calc 四则运算" --repo ./sandbox/demo && npm run worker` 在 90 秒内出现 `awaiting_review`
- 验收: `npm run verify:quickstart` 退出 0（在干净临时目录里真跑一遍）
- 验收: `enqueue` 对不存在的 `--repo` 立刻非 0 退出并指出路径，不再静默入队
- 验收: worker 的 `run.error` 在 CLI 与界面都可见，任务不会无声弹回 `queued`
- 交付物: `src/core/demo.mjs`、`scripts/verify-quickstart.mjs`、`src/cli.mjs init` 改造
- 证据: `npm run verify:quickstart` → `VERIFY OK`（12 项断言全 ✓）

### RM-0.2 测试并行稳定

status: done
done_at: 2026-11-29
goal: `npm test` 的结果与机器负载无关。
- 验收: `for i in $(seq 10); do npm test || exit 1; done` 全绿
- 验收: 每个测试文件使用独立临时目录与随机端口，不共享 `data/`
- 验收: 单文件跑与全量跑结论一致（`node --test tests/server-auth.test.mjs` 与全量同结果）
- 证据: 2026-11-29 `npm test` 连跑 10 次 → 140/140 全绿（248 秒）；`tests/builtin.test.mjs` 单跑 20 次 0 失败
- 根因: `arm()` 的 setTimeout 延迟是小数，被截断成 0 立即触发，而 `checkDeadline()` 此时还差几十微秒没到点 → 回落成"整轮超时"，把 idle 超时冤枉成 wall 超时

### RM-0.3 CI 覆盖真实路径

status: done
done_at: 2026-11-29（PR #1 作废验证）
goal: README 里第一条命令坏掉时，CI 必须红。
- 验收: CI 新增 `npm run verify:quickstart` 与 `npm run roadmap:check` 两个步骤
- 验收: 人为破坏 `seed-demo`（例如删掉一个文件），CI 变红（做一次并记录在 PR 描述）
- 验收: CI 总时长 < 15 分钟
- 证据: 「快速开始验收」步骤进 CI 后，故意删掉种子实现 `src/calc.mjs` → CI 红，并点名 `✗ 有种子实现 src/calc.mjs`（run [46264616077](https://github.com/noOne-Oliver/workbenchweb/actions/runs/46264616077)，见 PR #1 评论）
- 证据: 全流程总时长约 1 分钟（测试 job 29 秒 + 两个打包 job 36–43 秒），远低于 15 分钟上限

### RM-0.4 README 与事实对齐

status: done
done_at: 2026-11-29
goal: 不留任何无法复现的数字或承诺。
- 验收: README 中每个数字都能由一条仓库内命令复现；不能复现的删除
- 验收: 首屏写明支持平台、Node 版本、当前外部用户数（0）、已知限制（无沙箱 / 无 PR / 无 Windows）
- 验收: 删除「124 项全过」这类会漂移的表述，改为指向 CI 徽章
- 证据: README 新增「数字从哪来」表：每条数字对应一条仓库内命令，跑不了的（需真 key 的 token 基准、事故记录）明确标「历史实测」
- 证据: 修掉实测漂移：`demo:stage` 实际 12 秒（原文写 5 秒）；「52 个文件」改为以包内 `SHA256SUMS` 为准

### RM-0.5 第一批分发素材

status: done
done_at: 2026-11-29（脚本 + 页面交付；成片由人按脚本录制）
goal: 让一个陌生人在 90 秒内看懂「这东西替我挡了什么」。
- 验收: 90 秒无声录屏**分镜脚本**进仓库：`docs/recording-90s.md`（含逐秒分镜、双账号安排、ffmpeg 导出参数、6 条自查）
- 人工待办: 按脚本录成片（1080p / 无音轨 / < 15 MB），只能在有图形界面的机器上做——见下方「人工待办」
- 验收: 一页落地页（GitHub Pages），CTA 是一行命令，移动端可读
- 验收: 3 条钩子文案各配一张真实截图（省时间 / 信得过 / 花得起）
- 进度: 落地页已上线 https://noone-oliver.github.io/workbenchweb/（GitHub Pages，main 根目录），
  三条钩子各配 `docs/inbox.png` / `docs/review-diff.png` / `docs/executor-live.png`
- 成片状态: 未录。脚本已可在本机一次录成（一账号自批会被界面标红，脚本里已要求拆成 member/lead 两个窗口）

---

## P1 — 可用：把闸门做成能独立使用的前门

status: active
goal: 不要求用户迁移：先把东西发出去问「这个说法有人接吗」（RM-1.5），同时让 `wb verify` 在任何 diff 上跑出可签字的证据包，再让执行结果落到团队已有的 PR 流程。
exit: 10 个陌生人两周内各自跑出 ≥1 个 `done`；`wb verify` 被 ≥3 个外部仓库使用；有 PR 出口；有沙箱。

### RM-1.5 分发实验（P1 前置：先发出去，再做完）

status: active
goal: 用真实对话验证「收件箱」这个说法有没有人接——发货排在工程前面，因为它才是否决项。
- 验收: Show HN / V2EX / 即刻 / 20 条定向私信，同一天同一素材
- 验收: 每渠道 ≥1 条有效回复；远程帮 ≥10 人跑通；跑通率 > 50%
- 验收: 记录 N ≥ 30 的激活时长中位数，写进 `docs/metrics.md`
- 备注: 素材已就位（落地页 + 三条钩子 + 录屏脚本），剩下的动作只能人做——见「人工待办 H2」

### RM-1.1 `wb verify` 独立命令

status: active
depends: RM-1.6
goal: 把六道护栏从执行器里解耦出来，对任意仓库可用。
- 验收: 对任意 git 仓库的 `base..HEAD` 跑完 6 道护栏，输出 JSON + 人读报告
- 验收: 单次 < 90 秒（10 万行以内仓库）
- 验收: 在 3 个真实开源仓库、10 个 PR 上跑通，误报率 < 10%（人工复核 30 条）
- 验收: 退出码语义固定：0 全绿 / 1 有失败 / 2 环境错误
- 验收: 内核不写死语言：`src/` 里除适配器目录外不出现 `npm test` / `node --test` 字面量（CI 用 grep 校验）
- 交付物: `src/cli.mjs verify`、`docs/wb-verify.md`、`docs/language-support.md`

### RM-1.6 语言适配器契约

status: active
goal: 接一门新语言是加配置/加一个适配器，不是改内核。
- 验收: 仓库根放一个 `.wbverify.toml`（或同名 json）声明 `build` / `test` / `report` 格式 / `artifacts`，`wb verify` 只读这个
- 验收: 至少三档里各跑通一个：Node（TAP）、Python（`pytest --junitxml`）、Go（`go test -json`）各 1 个仓库
- 验收: 输出统一的用例清单 `{name, pass, fail, message}`，四道依赖用例的护栏在三档上行为一致
- 验收: 加第 4 门语言不改 `src/runner/guards.mjs`（diff 里只有新增适配器文件）
- 交付物: `docs/wb-verify.md` 的适配器章节、`src/adapters/` 目录

### RM-1.2 PR 适配器

status: planned
goal: 结果落在团队已经在用的地方，而不是本地主仓库。
- 验收: 指定 GitHub issue → 5 分钟内出现 draft PR
- 验收: PR 描述含护栏报告（6 项逐条 + 测试清单 + diff 摘要）
- 验收: PR 评论 `wb:retry` 能重跑并把新证据追加
- 验收: GitLab 走同一套接口，标记为实验性

### RM-1.3 沙箱执行

status: planned
goal: agent 不能碰工作区之外的东西，企业安全评审才过得了。
- 验收: 默认在容器内跑（docker / podman 自动探测）
- 验收: 逃逸测试全部被拒：写 `/etc`、读 `~/.ssh`、访问宿主网络
- 验收: 无容器时明确降级，并在界面标红「非沙箱」
- 验收: 沙箱带来的单任务额外开销 < 15 秒

### RM-1.4 激活埋点

status: planned
goal: 知道用户在第几步流失。
- 验收: 记录 clone → init → enqueue → first done 的时间戳，落本地文件可导出
- 验收: `wb funnel` 输出各步中位数与流失率
- 验收: 默认不联网上传，README 写明

---

## P2 — 可信：证明护栏真的有用

status: planned
goal: 把「我们很严格」变成「我们比商业 reviewer 更能抓住某类缺陷」的可复现证据。
exit: 一份外部可复现的护栏有效性报告；至少 1 个团队因为这份报告试用。

### RM-2.1 注入式基准

status: planned
goal: 用已知缺陷量出召回率和误报率。
- 验收: 8 类缺陷 × ≥20 个任务（删测试 / 空断言 / 同义反复 / 越界 / 改配置 / skip 测试 / mock 关键路径 / 只改断言）
- 验收: 护栏召回 ≥ 80%，误报 ≤ 10%
- 验收: `npm run bench:guards` 一条命令复现，报告落 `docs/`
- 验收: 每类缺陷有最小复现样本，进 `tests/fixtures/`

### RM-2.2 变异测试护栏

status: planned
goal: 抓住「测试还在、但没覆盖到改动」这种更难的伪绿。
- 验收: 对改动文件生成 ≥10 个变异体，测试仍全绿 → 判「覆盖不足」
- 验收: 伪绿检出率相对现状提升 ≥20 个百分点
- 验收: 单任务额外耗时 < 60 秒；`WB_MUTATION=0` 可关闭

### RM-2.3 与 AI reviewer 对照

status: planned
goal: 给出一个敢公开的对比结论。
- 验收: 同一批 50 个 PR，对比护栏 vs 商业 reviewer 的精确率 / 召回率 / F1
- 验收: 公开数据集与脚本；结论写清「在哪一类缺陷上更强、在哪一类上更弱」

### RM-2.4 失败案例库

status: planned
goal: 每个误报漏报都变成回归用例，护栏只准变准。
- 验收: 每条误报/漏报有最小复现，进 `tests/fixtures/`
- 验收: 护栏改动必须跑案例库，CI 强制

---

## P3 — 可卖：内网团队愿意付钱

status: planned
goal: 让 20–200 人的研发团队能在内网跑起来、过安全评审、按席位付钱。
exit: 3 个内网团队在跑，1 个转付费；支持成本 < 2 小时/周/团队。

### RM-3.1 多 runner

status: planned
goal: 一台机器不够时，队列还成立。
- 验收: 2 台 runner 同时跑 10 个任务，无重复认领
- 验收: 杀掉一台，其任务 60 秒内被接管
- 验收: 优先级与公平调度可配

### RM-3.2 企业身份与审计

status: planned
goal: 过得了甲方的安全与合规评审。
- 验收: OIDC / SSO 登录（≥1 个真实 IdP 跑通）
- 验收: 审计导出 CSV / JSON，含 who / what / when / evidence 四要素
- 验收: 保留策略可配（默认 180 天）

### RM-3.3 国产模型实测

status: planned
goal: 内网最常见的三个端点开箱能用。
- 验收: Qwen / DeepSeek / GLM 三个端点各跑 5 单
- 验收: 一次过率 ≥ 80%；限流与鉴权失败归类为确定性失败，不空转
- 验收: 兼容矩阵写进 `docs/models.md`

### RM-3.4 平台补齐

status: planned
goal: 不因为操作系统丢掉一半用户。
- 验收: Windows 上 quickstart 全绿，或 README 首屏写明不支持
- 验收: Linux 离线包在无网机器上 6 项验收全过（保持现有水平）

### RM-3.5 三个付费试点

status: planned
goal: 用真金白银验证「内网执行器」这个买单理由。
- 验收: 签 3 份试点协议，每份带验收清单
- 验收: 至少 1 份转付费（金额不限）
- 验收: 每份试点有周报与退出条件

### RM-3.6 AS/400（IBM i）垂直支持

status: planned
goal: RPG / CL / DDS 仓库能出证据包，且证据强度不打折。
- 前置: 一台可用的 IBM i 分区（pub400 体验额度或客户环境），否则本条目无法验收
- 验收: 3 个成员的 RPG 变更跑出完整证据包（编译清单 + 用例清单 + 护栏结论）
- 验收: 改坏一条断言 → 护栏红并指名那条用例；改错实现不动测试 → `no_regression` 红并指出 base 能过、head 挂的那条
- 验收: 整单（base + head 两轮编译测试）10 分钟内结束，缓存命中时耗时写进报告
- 验收: 临时库 `CRTLIB` / `DLTLIB` 清理干净，不留对象、不留 profile 权限
- 交付物: `src/adapters/ibmi.mjs`、`docs/ibmi.md`（连接、库清单、RPGUnit 解析、失败样例）

---

## P4 — 可复制：生态与许可

status: planned
goal: 让别人的 agent、别人的模板能长在这套闸门上。
exit: ≥5 个社区模板；≥3 种外部 agent 走通 BYO 路径；许可与定价一页纸定稿。

### RM-4.1 BYO Agent

status: planned
goal: 不绑定引擎，闸门才是产品。
- 验收: Claude Code / Codex / opencode / Qoder 任一输出都能走 `wb verify` + 人工闸门
- 验收: 单个适配层 ≤ 300 行

### RM-4.2 模板市场

status: planned
goal: 把「怎么拆阶段」变成可复用资产。
- 验收: ≥5 个可复用 `workflow.json`（后端 API / 前端组件 / 数据管道 / 文档站 / 依赖升级）
- 验收: 一条命令套用并跑通

### RM-4.3 许可与定价

status: planned
goal: 免费负责传播，付费负责活下去。
- 验收: 一页定价（免费 / 团队 / 企业），边界写死
- 验收: 现有 MIT 用户不受影响；法务可读
- 验收: 决策写进 `docs/decisions.md`

---

## 明确不做（防止越做越散）

- 多租户 SaaS / 组织树
- 富 UI 代码内联批注（只保留「合 / 不合 + 一句话理由」）
- 跨仓库大重构的自动合并
- 自研模型 / 自研 IDE
- 公有云托管（会破坏「数据在你盘上、key 是你的」这条最大差异）

---

## 人工待办（机器做不了，只能人做）

| # | 事项 | 为什么机器做不了 | 验收 |
|---|---|---|---|
| H2 | 按 RM-1.5 发四个渠道 + 20 条私信，记录激活数据 | 需要真实账号与人际沟通 | 每渠道 ≥1 条有效回复；N ≥ 30 的激活中位数进 `docs/metrics.md` |
| H1 | 按 `docs/recording-90s.md` 录 90 秒成片并上传 | 需要真实图形界面会话录屏（云主机无显示、Mac 沙箱不可用） | 1080p / 无音轨 / < 15 MB / 六条自查全勾 |

---

## 待决问题（有默认值，到期不决就按默认走）

| # | 问题 | 默认 | 决定截止 |
|---|---|---|---|
| D1 | 主打中文还是英文 | 中文先（素材、失败案例、内网客户都在中文侧） | P1 结束 |
| D2 | 许可：MIT 保持 / 改 AGPL / 双许可 | 保持 MIT，团队版闭源功能另议 | P4 开始前 |
| D3 | 要不要做云托管 | 不做；只托管演示仓库 | P2 结束 |
| D4 | 定位主叙事：执行器 / 闸门 / 内网 | 闸门为前门，执行器为容器，内网为收入 | P1 结束 |
| D5 | AS/400 排期：跟着 P1 做，还是放 P3 | 放 P3（RM-3.6），只有真实客户在等才提前 | P1 结束 |

---

## 变更记录

| 日期 | 改了什么 | 为什么 |
|---|---|---|
| 2026-11-29 | 初版：P0–P4、北极星、不做清单、待决问题 | 基于 2026-11 产品调研（见 `docs/product-research-2026-11.md`）：编排层已免费且两家公司退出，验证层是唯一在收钱的一层 |
| 2026-11-29 | 路线图支持 `depends:`（硬依赖，被依赖未完成则条目即使 active 也不许开工）；RM-1.1 声明依赖 RM-1.6；RM-1.5 从「与 1.1–1.3 并行」提到 P1 最前并转 active；新增人工待办 H2 | 「两个 active 其实有先后」不该靠自觉；发货是唯一能否决这个项目的变量，排在工程后面等于用可信度给没人要的产品做背书 |
| 2026-11-29 | 新增 RM-1.6（语言适配器契约，active）与 RM-3.6（AS/400 垂直支持，planned）；RM-1.1 加「内核不写死语言」验收；新增待决 D5 | 用户要求支持多语言与 AS/400。先把契约做出来，否则 `wb verify` 会带着 JS 假设写完，接 AS/400 要返工 |
| 2026-11-29 | P0 结项（status: done，四条 exit 逐条挂证据）；RM-0.5 交付脚本与页面，成片转入「人工待办 H1」；P1 与 RM-1.1 转 active | P0 的 exit 条件已全部可复现；录屏是唯一卡在「没有图形界面」上的事，不该拖着整个阶段 |
| 2026-11-29 | RM-0.3 完成：故意破坏种子实现的 PR 让 CI 红在正确的那一步并点名 | 验收标准里"CI 必须红"这一条没被真跑过就等于没写 |
| 2026-11-29 | RM-0.1 完成（quickstart 进 CI 可复现）；RM-0.2 完成（10 连跑全绿），根因是超时定时器小数截断 | 首次推送后 GitHub Actions 立刻红在 `idle timeout` 那条，说明 P0 验收标准写得对——它真能抓到问题 |
