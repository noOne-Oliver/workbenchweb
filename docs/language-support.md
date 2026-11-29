# 语言支持：现在支持什么、要支持 AS/400 得付什么代价

一句话：**架构是语言无关的，现在的实现是 JS 专用的。**
「适用于所有语言」这个说法不成立，准确的说法是——**任何能对一次变更给出「构建 + 逐条测试结论」的语言都能接**，
差别只在接的时候要不要写适配器，以及写完测试要多久。

---

## 一、工作台到底问一门语言要三样东西

不看语言，看契约。一次变更进来，工作台只需要：

| 要什么 | 用来干什么 | 没有会怎样 |
|---|---|---|
| 构建命令（可选） | 编译、打包、生成产物 | 没有就跳过，直接进测试 |
| 测试命令 + **逐条用例结论** | `tests_pass` / `no_regression` / `no_empty_tests` / `no_test_weakening` | 只剩「退出码 0」，四条护栏退化成一条 |
| 变更范围（diff） | `diff_size` / `stage_scope` / `roadmap_alignment` | 这三条纯文本判定，与语言无关 |

六条护栏里，**五条只依赖上表**。第六条 `no_tautological_test`（反同义反复）现在靠启发式看代码，
更彻底的做法是变异测试（ROADMAP 的 RM-2.2）——**改坏实现，看测试会不会红**，这个判定与语言完全无关，
只是需要「能跑一次构建+测试」的能力。

所以语言无关性的真正瓶颈不是护栏逻辑，是**「怎么把一次构建+测试的结果读成结构化的 pass/fail」**。

---

## 二、现在的实现硬编码了哪些 JS/Node 假设

这不是设计缺陷，是刻意取舍（0 依赖、离线单包、先把一条路径做透）。但要做多语言，得先认账：

| 位置 | 硬编码了什么 | 影响 |
|---|---|---|
| `src/runner/guards.mjs` | 测试命令默认 `npm test`，没 npm 退回 `node --test` | 非 JS 仓库直接跑不动 |
| `src/runner/guards.mjs` | 只解析 TAP 与 mocha 两种输出 | JUnit XML / `go test -json` / TRX 读不出来 |
| `src/core/workflows.mjs` | `allowedGlobs` 写死 `src/** lib/** app/** test/** tests/** package.json` | RPG 的 `QRPGLESRC/*.rpgle` 会被判越界 |
| `src/core/workspace.mjs`、`src/core/demo.mjs` | 沙箱起始仓库是 JS 项目 | 别的语言没有对应的「干净基线」 |
| `scripts/bundle.mjs` | 离线包只带 node + opencode，目标只有 linux-x64 / darwin-arm64 | 目标机上必须有能跑 node 的环境 |
| 全局 | 没有「适配器」这个概念 | 每加一门语言都是改内核，不是加插件 |

**结论：现在加一门新语言，是改内核（有回归风险），不是加配置。** 这是要在 P1 之前定契约的原因。

---

## 三、按成本分三档

| 档 | 语言/生态 | 缺什么 | 工作量 | 例 |
|---|---|---|---|---|
| **A 档：一行配置** | Node（`node --test` TAP）、Python（`pytest --junitxml`）、Go（`go test -json`）、Java（Maven/Gradle JUnit XML）、.NET（`dotnet test` TRX） | 只缺一个解析器把输出转成统一用例清单 | 每语言 0.5–1 天 | 已有 TAP 解析，扩到 XML/JSON 是机械活 |
| **B 档：要写适配器** | Rust（cargo test 文本）、Ruby、PHP、C/C++（ctest）、Kotlin/Scala | 输出格式不标准或没有逐条结论 | 每语言 1–3 天 | 需要正则/自定义解析，容错要写测试 |
| **C 档：要写远程执行器** | **AS/400（IBM i / RPG / CL / COBOL）**、大型机、嵌入式、需要真机的系统 | 源码不在文件系统里、构建=编译到库、测试要连分区、跑一次几分钟 | 2–6 周，且**必须有一台分区才能验收** | 见下一节 |

---

## 四、AS/400：它跟别的语言不是一个物种

用户明确要求支持 AS/400（IBM i，RPG/CL/DDS，历史称 AS/400 / iSeries）。它的四个结构性差异：

**1）源码是「成员」，不是文件。**
RPG 源码在源物理文件（如 `MYLIB/QRPGLESRC`）的成员里，一个成员一个程序。git 能用，但不是默认形态：
官方路径是把 git 仓库建在 IFS（`/home/user/repo.git`），用 RDi 的 EGit 或 Code for IBM i 的 VS Code 扩展做工作副本；
也可以 `CPYTOSTMF` 把成员导成 IFS 文件再进 git。两种都能做，但**都要额外一层转换**，并且要保住
`库/源文件/成员` 这个映射（同名成员不能撞）。

**2）构建 = 编译到某个库，不是打包。**
`CRTBNDRPG` / `CRTSRVPGM` 把源码编译成 `*PGM` / `*SRVPGM`，产物落在库（library）里，
依赖 `library list`、`INCDIR`、DDS 外部描述文件。也就是说：**工作台必须能操作一台分区上的库**，
而不是在一个临时目录里 `npm test`。

**3）测试是 RPGUnit / iRPGUnit，输出不是 TAP。**
RPGUnit 是开源的 RPG/Cobol 单元测试框架，iRPGUnit 是它的 RDi 插件分支；Code for IBM i 的
「IBM i Testing」扩展也基于它，能发现并运行测试套件。结果落在 spool file / job log 里，
需要解析成用例清单才能接进现有四条护栏。

**4）没有廉价沙箱。**
agent 要真编译真运行，就需要一个 IBM i 分区 + 一个只对临时库有权限的 profile。
现实做法：`CRTLIB WBxxxx`（临时库）→ 编译进去 → 跑测试 → `DLTLIB`。
更稳的是独立分区（pub400 免费额度可做体验，真客户环境要单独谈）。

### 适配器设计（不改内核，加一层）

```
.wbverify.toml（放仓库根，声明这台机器怎么验）
  [project]
  lang      = "ibmi"
  transport = "ssh"                  # 控制面在 Linux，执行面在分区
  host      = "ibmi.example.com"

  [build]
  cmd = "CRTBNDRPG PGM({lib}/{member}) SRCSTMF('{path}') ..."

  [test]
  framework = "rpgunit"
  cmd       = "call RPGUNIT/RUNNER ..."
  report    = "spool"                # 从 spool/job log 解析

  [artifacts]
  keep = ["*.pgm", "joblog.txt", "compile.lst"]
```

控制面（本仓库内核）不变，只把「跑测试 → 用例清单」换成一个 `ibmi` 适配器：

1. `git archive` 出 head 的树 → `scp` 到 IFS 临时目录（或让分区直接 clone IFS 上的 bare repo）
2. `CRTLIB` 临时库，带 `library list` 编译
3. 跑 RPGUnit，收 job log + spool，解析成 `{name, pass, fail, message}`
4. 映射进现有护栏（`tests_pass` / `no_regression` / `no_test_weakening` 都能直接用）
5. `DLTLIB` 清理，把编译清单 + 测试报告作为 `evidence` 落账本

### 三个必须提前承认的代价

- **时间**：一次编译+测试按分钟算；`no_regression` 要在 base 和 head 各跑一遍。
  不做缓存，每单 6–10 分钟。缓存 base 结果（key = 基线 commit）能砍掉一半。
- **证据强度不同**：AS/400 的产物是二进制对象，不在 git 里，所以「测试有没有真被编译进去」不能只看源码——
  要从编译清单和 job log 里确认，否则 `no_test_weakening` 会被骗。
- **不能假设「把工作台装到 AS/400 上」**：Node.js 在 IBM i 的 PASE 里有，但版本与生态落后，
  离线包也只覆盖 linux/darwin。**默认架构是控制面在 Linux、执行面在分区**，这条要写死，别做梦想一个包通吃。

### AS/400 的验收（写死，四条）

1. 在 pub400（或真实分区）上，给一个 3 个成员的 RPG 变更，能跑出完整证据包（编译清单 + 用例清单 + 护栏结论）
2. 故意改坏一条断言 → 护栏红，且指名是哪条用例（不是「测试失败」四个字）
3. 把实现改错、测试没动 → `no_regression` 红，并指出 base 里能过、head 挂掉的那条
4. 整单（含 base 与 head 两轮）在 10 分钟内结束，且有缓存命中时的耗时记录

---

## 五、判断与排期

- **技术上**：多语言是「加适配器」，不是「重写」。前提是先把适配器契约定下来（ROADMAP 的 RM-1.6），
  否则 `wb verify`（RM-1.1）写完会带着一堆 JS 假设，AS/400 一接就得返工。
- **商业上**：AS/400 是本项目最被低估的一块——存量 RPG 系统极多、几乎没有 CI、AI 编码工具基本不覆盖、
  而这类客户对「合并前给我证据」这件事付钱意愿最强。但它也是唯一「没有分区就做不了验收」的方向。
- **排期建议**：RM-1.6 契约进 P1（先做，便宜）；AS/400 适配器进 P3（RM-3.6），
  除非已经有真实客户在等——那就把它提到 P1 之后立刻做，并且第一件事是搞定一台测试分区。

---

## 六、数据来源

- IBM 官方：RDi + EGit 在 IBM i 上用 git 的步骤（仓库建在 IFS，源码可在 QSYS 或 IFS）
- IBM 官方：源成员跨系统搬运（`CPYTOSTMF` / ACS 数据传输）
- RPGUnit / iRPGUnit：开源 RPG 单元测试框架，RDi 插件；Code for IBM i 的 IBM i Testing 扩展基于它
- CAST 的 IBM i 交付指南：导出时要保住 `库/源文件/成员` 映射、编译命令与 library list

（链接见文末引用；版本与可用性以你现场的分区为准，本文档不把任何「在 PASE 上能装 Node 22」当既定事实。）
