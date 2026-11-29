/**
 * 演示仓库的种子。
 *
 * 为什么需要它：`sandbox/` 在 .gitignore 里（业务数据不进仓库），所以干净 clone 里
 * 根本没有 sandbox/demo。README 的「30 秒看效果」第一步 `npm run init` 必须真的把它建出来，
 * 否则后面 enqueue 一个不存在的仓库、worker 报「目标不是 git 仓库」、任务弹回 queued ——
 * 界面上只看到「排队中」，谁也不知道错在哪。
 *
 * 刻意做成幂等：已存在就跳过，绝不覆盖人已经写进去的东西。
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const PKG = {
  name: "demo",
  private: true,
  type: "module",
  scripts: { test: "node --test test/*.test.mjs" },
};

const CALC = [
  "/** 演示用：只有加减。mock 引擎会往这里补乘除，护栏负责抓伪绿。 */",
  "export function calc(a, b, op) {",
  '  if (op === "+") return a + b;',
  '  if (op === "-") return a - b;',
  '  throw new Error("unknown op: " + op);',
  "}",
  "",
].join("\n");

const TEST = [
  "import test from 'node:test';",
  "import assert from 'node:assert';",
  "import { calc } from '../src/calc.mjs';",
  "",
  "test('add', () => assert.equal(calc(2, 3, '+'), 5));",
  "test('sub', () => assert.equal(calc(5, 3, '-'), 2));",
  "test('negative result', () => assert.equal(calc(2, 5, '-'), -3));",
  "test('unknown op throws', () => assert.throws(() => calc(1, 2, '?'), /unknown op/));",
  "",
].join("\n");

const README = [
  "# demo",
  "",
  "Workbench 的演示仓库：一个只有加减的 `calc`，带 4 条真测试。",
  "任务「实现 calc 四则运算」会在这里补乘除；mock 引擎第一轮会故意交伪绿，用来验证护栏。",
  "",
  "```bash",
  "npm test",
  "```",
  "",
].join("\n");

function sh(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/**
 * 建 demo 仓库（幂等）。
 * @returns {{dir:string, created:boolean}}
 */
export function ensureDemoRepo(root = ROOT) {
  const dir = resolve(root, "sandbox/demo");
  if (existsSync(resolve(dir, ".git"))) return { dir, created: false };
  if (existsSync(dir)) {
    throw new Error("sandbox/demo 存在但不是 git 仓库：请先删掉它，或手动 git init");
  }

  mkdirSync(resolve(dir, "src"), { recursive: true });
  mkdirSync(resolve(dir, "test"), { recursive: true });
  writeFileSync(resolve(dir, "package.json"), JSON.stringify(PKG, null, 2) + "\n");
  writeFileSync(resolve(dir, "src/calc.mjs"), CALC);
  writeFileSync(resolve(dir, "test/calc.test.mjs"), TEST);
  writeFileSync(resolve(dir, "README.md"), README);

  const git = (...args) => sh("git", args, dir);
  git("init", "-q");
  git("add", "-A");
  // 干净机器常没有全局 identity；不设置会让 commit 失败，而失败会被当成「init 坏了」。
  git("-c", "user.name=workbench", "-c", "user.email=workbench@local", "commit", "-q", "-m", "chore: seed demo repo");
  git("tag", "seed");

  return { dir, created: true };
}
