import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  parseRoadmap, validateRoadmap, roadmapBrief, refFromTitle, findItem, loadRoadmap, currentPhase,
  activeItems, blockedItems, isUnblocked,
} from "../src/core/roadmap.mjs";
import { runGuards } from "../src/runner/guards.mjs";
import { coderPrompt } from "../src/runner/sop.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const SAMPLE = [
  "<!-- wb:roadmap v1 -->",
  "# 路线图",
  "",
  "## 当前阶段：P0",
  "",
  "## P0 — 让第一次运行成功",
  "status: active",
  "goal: 十分钟内跑通",
  "exit: 测试全绿",
  "",
  "### RM-0.1 修快速开始",
  "status: active",
  "goal: init 真的建仓库",
  "scope: src/**, docs/**",
  "- 验收: 一条命令出现 awaiting_review",
  "- 验收: 失败必须非 0 退出",
  "- 交付物: scripts/verify-quickstart.mjs",
  "",
  "## P1 — 可用",
  "status: planned",
  "goal: 独立闸门",
  "exit: 有 PR 出口",
  "",
  "### RM-1.1 wb verify",
  "status: planned",
  "goal: 任意 diff 可跑",
  "- 验收: 输出 JSON",
  "",
  "## 明确不做",
  "",
  "- 多租户 SaaS",
].join("\n");

test("解析：阶段、条目、验收、scope 都能读出来", () => {
  const rm = parseRoadmap(SAMPLE);
  assert.equal(rm.phases.length, 2);
  assert.equal(rm.phases[0].id, "P0");
  assert.equal(rm.phases[0].status, "active");
  assert.match(rm.phases[0].goal, /十分钟/);
  assert.match(rm.phases[0].exit, /全绿/);

  const it = rm.phases[0].items[0];
  assert.equal(it.id, "RM-0.1");
  assert.equal(it.accept.length, 2, "两条验收都要收");
  assert.deepEqual(it.scope, ["src/**", "docs/**"], "逗号分隔的 glob 要切开");
  assert.deepEqual(it.deliverables, ["scripts/verify-quickstart.mjs"]);
});

test("解析：「## 明确不做」不会被当成阶段，也不会吃掉后面的条目", () => {
  const rm = parseRoadmap(SAMPLE);
  assert.deepEqual(rm.phases.map((p) => p.id), ["P0", "P1"]);
  assert.equal(rm.phases[1].items.length, 1);
});

test("校验：没有验收标准的条目是 error", () => {
  const rm = parseRoadmap(SAMPLE.replace("- 验收: 输出 JSON\n", ""));
  const errs = validateRoadmap(rm);
  assert.ok(errs.some((e) => e.level === "error" && /RM-1\.1/.test(e.msg)), "要点名是哪一条");
});

test("校验：多个 active 阶段是 error", () => {
  const rm = parseRoadmap(SAMPLE.replace("status: planned", "status: active"));
  const errs = validateRoadmap(rm);
  assert.ok(errs.some((e) => e.level === "error" && /多个 active/.test(e.msg)));
});

test("校验：合法路线图返回空数组", () => {
  assert.deepEqual(validateRoadmap(parseRoadmap(SAMPLE)), []);
});

test("校验：文件不存在也要报 error 而不是抛异常", () => {
  const rm = loadRoadmap("/definitely/not/here.md");
  const errs = validateRoadmap(rm);
  assert.ok(errs.some((e) => e.level === "error" && /找不到/.test(e.msg)));
});

test("brief：只包含当前阶段，且带上验收标准和「别做 planned」的规则", () => {
  const brief = roadmapBrief(parseRoadmap(SAMPLE));
  assert.match(brief, /当前阶段 P0/);
  assert.match(brief, /RM-0\.1/);
  assert.match(brief, /awaiting_review/);
  assert.doesNotMatch(brief, /RM-1\.1/, "planned 阶段的条目不该出现在提示词里");
  assert.match(brief, /planned 阶段的事不要做/);
});

test("brief：超长时截断，不炸提示词预算", () => {
  const brief = roadmapBrief(parseRoadmap(SAMPLE), { maxChars: 120 });
  assert.ok(brief.length <= 120);
  assert.match(brief.slice(-1), /…/);
});

test("refFromTitle：从标题里抠 RM-x.y", () => {
  assert.equal(refFromTitle("实现变异测试 RM-2.2 护栏"), "RM-2.2");
  assert.equal(refFromTitle("rm-0.1 小写也认"), "RM-0.1");
  assert.equal(refFromTitle("没有编号"), null);
  assert.equal(refFromTitle(null), null);
});

test("findItem：跨阶段按编号找条目", () => {
  const rm = parseRoadmap(SAMPLE);
  assert.equal(findItem(rm, "RM-1.1").id, "RM-1.1");
  assert.equal(findItem(rm, "RM-9.9"), null);
});

test("真实 ROADMAP.md：结构合法，且当前阶段有 active 条目", () => {
  const rm = loadRoadmap();
  const errs = validateRoadmap(rm).filter((e) => e.level === "error");
  assert.deepEqual(errs, [], "仓库里的 ROADMAP.md 不许有 error（warn 允许：比如某条目写了 active 但依赖还没完成）");
  const p = currentPhase(rm);
  assert.ok(p, "必须有当前阶段");
  assert.ok(p.items.some((i) => i.status === "active"), "当前阶段必须有 active 条目");
  assert.ok(p.items.every((i) => i.accept.length > 0), "每个条目都要有验收标准");
});

/** 造一个改了两个文件的仓库，用来验 roadmap_alignment。 */
function repoWithChange() {
  const repo = mkdtempSync(join(tmpdir(), "wb-roadmap-"));
  const sh = (cmd, args) => execFileSync(cmd, args, { cwd: repo, encoding: "utf8" });
  mkdirSync(join(repo, "test"), { recursive: true });
  mkdirSync(join(repo, "src"), { recursive: true });
  mkdirSync(join(repo, "docs"), { recursive: true });
  writeFileSync(join(repo, "package.json"), JSON.stringify({ type: "module", scripts: { test: "node --test" } }));
  writeFileSync(join(repo, "src/a.mjs"), "export const a = 1;\n");
  writeFileSync(join(repo, "test/a.test.mjs"), 'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { a } from "../src/a.mjs";\ntest("a", () => assert.equal(a, 1));\n');
  sh("git", ["init", "-q"]);
  sh("git", ["add", "-A"]);
  sh("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "base"]);
  const base = sh("git", ["rev-parse", "HEAD"]).trim();
  writeFileSync(join(repo, "src/a.mjs"), "export const a = 2;\n");
  writeFileSync(join(repo, "docs/note.md"), "顺手写的文档\n");
  // worker 在 verify 之前会把 worktree 提交；这里也提交，否则 untracked 不进 diff。
  sh("git", ["add", "-A"]);
  sh("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "work"]);
  return { repo, base };
}

test("roadmap_alignment：条目声明了 scope，越界文件直接 FAIL 并点名", () => {
  const { repo, base } = repoWithChange();
  const g = runGuards({
    workdir: repo, base,
    extra: { roadmap: { ref: "RM-0.1", item: { id: "RM-0.1", title: "t", scope: ["src/**"] } } },
  });
  const c = g.checks.find((x) => x.id === "roadmap_alignment");
  assert.ok(c, "必须有这条检查");
  assert.equal(c.ok, false, "docs/note.md 越界了");
  assert.match(c.detail, /docs\/note\.md/);
  assert.match(c.detail, /backlog/);
  assert.ok(g.failed.includes("roadmap_alignment"), "要让整单判 fail");
});

test("roadmap_alignment：范围包含所有改动时通过", () => {
  const { repo, base } = repoWithChange();
  const g = runGuards({
    workdir: repo, base,
    extra: { roadmap: { ref: "RM-0.1", item: { id: "RM-0.1", title: "t", scope: ["src/**", "docs/**"] } } },
  });
  const c = g.checks.find((x) => x.id === "roadmap_alignment");
  assert.equal(c.ok, true);
});

test("roadmap_alignment：条目没声明 scope 时不产生这条检查（不打扰既有判定）", () => {
  const { repo, base } = repoWithChange();
  const g = runGuards({
    workdir: repo, base,
    extra: { roadmap: { ref: "RM-0.1", item: { id: "RM-0.1", title: "t", scope: [] } } },
  });
  assert.equal(g.checks.find((x) => x.id === "roadmap_alignment"), undefined);
});

test("提示词注入：每次 agent 调用都能看到当前阶段和验收标准", () => {
  const p = coderPrompt({ title: "实现某个小改动" }, "", 0, null);
  assert.match(p, /当前路线图/, "提示词开头要有路线图");
  // 不锁死具体条目号：条目做完会从 active 变成 done，注入内容跟着真实文件走。
  assert.match(p, /RM-\d+\.\d+/, "要能看到当前条目");
  assert.match(p, /验收/, "要能看到验收标准");
});

test("CLI：npm run roadmap:check 对真实路线图退出 0", () => {
  const out = execFileSync(process.execPath, ["src/cli.mjs", "roadmap", "--check"], {
    cwd: ROOT, encoding: "utf8", env: { ...process.env, WB_DB: join(tmpdir(), "wb-roadmap-cli.db") },
  });
  // 阶段会推进（P0 → P1 → …），测试只认结构，不认当前停在哪一阶段。
  assert.match(out, /当前阶段 P\d/);
  assert.match(out, /校验：通过/);
});


const DEP = [
  "## P1 — 可用",
  "status: active",
  "goal: 前门",
  "exit: 有 PR 出口",
  "",
  "### RM-1.6 契约",
  "status: active",
  "goal: 先定契约",
  "- 验收: 有 .wbverify.toml",
  "",
  "### RM-1.1 wb verify",
  "status: active",
  "depends: RM-1.6",
  "goal: 独立闸门",
  "- 验收: 输出 JSON",
  "",
  "### RM-1.2 PR 出口",
  "status: planned",
  "depends: RM-1.1",
  "goal: 落到 PR",
  "- 验收: 有 PR",
].join("\n");

test("depends：解析成数组，且被依赖没完成时条目不算该开工", () => {
  const rm = parseRoadmap(DEP);
  const it = findItem(rm, "RM-1.1");
  assert.deepEqual(it.deps, ["RM-1.6"]);
  const ids = activeItems(rm).map((x) => x.id);
  assert.deepEqual(ids, ["RM-1.6"], "只该剩下不被阻塞的那条");
  assert.equal(isUnblocked(rm, findItem(rm, "RM-1.1")), false);
  const b = blockedItems(rm);
  assert.equal(b.length, 1);
  assert.deepEqual(b[0].waiting, ["RM-1.6"]);
});

test("depends：依赖完成后自动解锁，不需要改任何代码", () => {
  const rm = parseRoadmap(DEP);
  findItem(rm, "RM-1.6").status = "done";
  const ids = activeItems(rm).map((x) => x.id);
  assert.deepEqual(ids.sort(), ["RM-1.1"]);
});

test("depends：指向不存在的条目是 error", () => {
  const rm = parseRoadmap(DEP.replace("depends: RM-1.6", "depends: RM-9.9"));
  const errs = validateRoadmap(rm).filter((e) => e.level === "error");
  assert.ok(errs.some((e) => /RM-1\.1 依赖不存在的条目 RM-9\.9/.test(e.msg)), errs.map((e) => e.msg).join("|"));
});

test("depends：成环是 error，且环能指名", () => {
  const rm = parseRoadmap(DEP.replace("depends: RM-1.6", "depends: RM-1.2"));
  const errs = validateRoadmap(rm).filter((e) => e.level === "error");
  assert.ok(errs.some((e) => /依赖成环/.test(e.msg)), errs.map((e) => e.msg).join("|"));
});

test("depends：写了 active 但依赖没完成，给 warn 而不是 error", () => {
  const rm = parseRoadmap(DEP);
  const v = validateRoadmap(rm);
  assert.equal(v.filter((e) => e.level === "error").length, 0);
  assert.ok(v.some((e) => e.level === "warn" && /依赖还没完成/.test(e.msg)));
});

test("brief：被阻塞的条目要标「先别开工」，不写它的验收标准", () => {
  const brief = roadmapBrief(parseRoadmap(DEP));
  assert.match(brief, /先别开工：等 RM-1\.6/);
  assert.doesNotMatch(brief, /验收：输出 JSON/, "被阻塞的条目不该把验收标准铺给模型");
});
