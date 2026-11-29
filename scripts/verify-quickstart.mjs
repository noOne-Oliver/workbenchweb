#!/usr/bin/env node
/**
 * 验收 README 的「路径 A：30 秒看效果」。
 *
 * 为什么单独一个脚本：这条路径曾经坏掉 8 天没人发现 —— sandbox/ 在 .gitignore 里，
 * npm run init 只打印两行不建仓库，CI 只跑单测和自带临时仓库的 demo，从来没走过这条路。
 * 现在它就是 CI 的第一步：坏了就红。
 *
 * 断言六件事：
 *   1) init 真的建出 sandbox/demo（且是 git 仓库、有种子提交）
 *   2) enqueue 接受它
 *   3) 一次 run --once 能把任务从 queued 推到 awaiting_review（mock 引擎，不花钱）
 *   4) 账本里有 verify.result 证据，护栏跑了 ≥ 6 项
 *   5) 任务确实被护栏打过回（fakegreen 场景：第一轮伪绿，第二轮才过）
 *   6) 全程不需要任何 API key
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "wb-quickstart-"));
let failed = 0;

function ok(cond, label, extra = "") {
  if (cond) console.log("  ✓ " + label + (extra ? "  " + extra : ""));
  else { console.log("  ✗ " + label + (extra ? "  " + extra : "")); failed++; }
}

function run(args, opts = {}) {
  return execFileSync(process.execPath, args, {
    cwd: dir, encoding: "utf8", timeout: opts.timeout || 120000,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WB_ENGINE: "mock", WB_MOCK_SCENARIO: "fakegreen" },
  });
}

try {
  console.log("① 复制内核到临时目录 " + dir);
  cpSync(resolve(ROOT, "src"), join(dir, "src"), { recursive: true });
  cpSync(resolve(ROOT, "ROADMAP.md"), join(dir, "ROADMAP.md"));
  cpSync(resolve(ROOT, "package.json"), join(dir, "package.json"));
  cpSync(resolve(ROOT, "AGENTS.md"), join(dir, "AGENTS.md"));

  console.log("② npm run init");
  run(["src/cli.mjs", "init"]);
  const demo = join(dir, "sandbox/demo");
  ok(existsSync(join(demo, ".git")), "sandbox/demo 是 git 仓库");
  ok(existsSync(join(demo, "src/calc.mjs")), "有种子实现 src/calc.mjs");
  ok(existsSync(join(demo, "test/calc.test.mjs")), "有真测试 test/calc.test.mjs");
  const seed = execFileSync("git", ["rev-parse", "seed"], { cwd: demo, encoding: "utf8" }).trim();
  ok(seed.length >= 7, "有种子提交 seed", seed.slice(0, 7));

  console.log("③ enqueue");
  const tid = run(["src/cli.mjs", "enqueue", "--title", "实现 calc 四则运算", "--repo", "./sandbox/demo"]).trim();
  ok(/^t_[a-z0-9]+$/.test(tid), "拿到任务号", tid);

  console.log("④ run --once");
  run(["src/cli.mjs", "run", "--once"]);

  console.log("⑤ 断言");
  // 账本路径是相对 cwd 的（src/core/db.mjs 的 ROOT = process.cwd()），
  // 子进程在临时目录里跑，断言也必须在同一个目录里开库——否则会打开仓库自己的 data/。
  process.chdir(dir);
  const db = (await import(pathToFileURL(join(dir, "src/core/db.mjs")).href)).openDb();
  const t = db.prepare("SELECT id,state,attempts,spent_tokens FROM tasks WHERE id=?").get(tid);
  ok(!!t, "任务还在账本里");
  ok(t && t.state === "awaiting_review", "终态是 awaiting_review", t ? t.state : "—");
  ok(t && t.attempts >= 1, "至少跑过一轮", t ? "attempts=" + t.attempts : "—");

  const ev = db.prepare("SELECT type,payload FROM events WHERE task_id=? ORDER BY id").all(tid);
  const types = new Set(ev.map((e) => e.type));
  ok(types.has("lease.acquired"), "有租约事件");
  ok(types.has("agent.started"), "有 agent 调用事件");

  // 验证证据落在 evidence.patch 事件里（addEvidence 的 type 参数目前被忽略，实际都记成 evidence.patch）。
  const verify = ev
    .filter((e) => e.type === "evidence.patch")
    .map((e) => { try { return JSON.parse(e.payload); } catch { return null; } })
    .filter((p) => p && p.verify)
    .map((p) => p.verify);
  ok(verify.length > 0, "有 verify 证据");
  const first = verify[0];
  ok(first && Array.isArray(first.guards) && first.guards.length >= 6, "护栏跑了 ≥ 6 项", first ? first.guards.length + " 项" : "—");
  const caught = verify.some((v) => v.passed === false && (v.guardsFailed || []).length > 0);
  ok(caught, "伪绿被护栏抓到过（fakegreen 场景）");
  const last = verify[verify.length - 1];
  ok(last && last.passed === true, "最后一轮护栏全绿");

  const ledger = readFileSync(join(dir, "data/ledger.db"));
  ok(ledger.length > 0, "账本落盘", Math.round(ledger.length / 1024) + " KB");
} catch (e) {
  failed++;
  console.log("  ✗ 异常：" + (e && e.message ? e.message : e));
  if (e && e.stderr) console.log(String(e.stderr).slice(-2000));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? "\nVERIFY FAILED (" + failed + ")" : "\nVERIFY OK");
process.exit(failed ? 1 : 0);
