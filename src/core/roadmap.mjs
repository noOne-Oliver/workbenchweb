/**
 * 路线图是数据，不是文档。
 *
 * 目标不写在提示词里（写在那里跑五轮就漂了），而是写在 ROADMAP.md 里、在这里被解析：
 * - 当前阶段与条目的验收标准 → 注入每一次 agent 调用（见 sop.mjs）；
 * - 条目声明了 scope → 任务挂上 RM-x.y 后由 guards.mjs 的 roadmap_alignment 机械判越界；
 * - 结构坏了 → npm run roadmap:check 在 CI 里直接红。
 *
 * 解析规则刻意保守：只认 `## Pn`、`### RM-x.y`、`status:/goal:/exit:`、`- 验收:`、
 * `- 交付物:`、`scope:`、`depends:`。其余文字全部忽略，人想怎么写就怎么写。
 *
 * `depends:` 是硬依赖：被依赖的条目没 done，这条就不算「现在该开工」，哪怕它写了 status: active。
 * 这样「两个 active 条目其实有先后」不再靠人的自觉。
 */
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FILE = resolve(HERE, "../../ROADMAP.md");

export function roadmapPath() {
  return process.env.WB_ROADMAP || DEFAULT_FILE;
}

/** 从任务标题里抠条目号，例如「实现 X RM-0.1」→ RM-0.1。 */
export function refFromTitle(title) {
  const m = String(title || "").match(/\bRM-(\d+)\.(\d+)\b/i);
  return m ? "RM-" + m[1] + "." + m[2] : null;
}

/** 把逗号/空格分隔的 glob 串切成数组（支持中文逗号）。 */
function splitGlobs(s) {
  return String(s || "")
    .split(/[,，\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** 解析 ROADMAP.md 文本。纯函数，不碰文件，方便测试。 */
export function parseRoadmap(text) {
  const lines = String(text || "").split(/\r?\n/);
  const phases = [];
  let phase = null;
  let item = null;

  const flush = () => {
    if (item && phase) phase.items.push(item);
    item = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();

    // ### RM-x.y 标题
    const mi = line.match(/^###\s+(RM-\d+\.\d+)\s*(.*)$/);
    if (mi) {
      flush();
      item = { id: mi[1], title: (mi[2] || "").trim(), status: "active", goal: "", scope: [], deps: [], accept: [], deliverables: [] };
      continue;
    }

    // ## Pn 标题（P0/P1…；北极星、当前阶段、变更记录等不以 P 开头，自动忽略）
    const mp = line.match(/^##\s+(P\d+)\s*[—\-:：]?\s*(.*)$/);
    if (mp) {
      flush();
      phase = { id: mp[1], title: (mp[2] || "").trim(), status: "planned", goal: "", exit: "", items: [] };
      phases.push(phase);
      continue;
    }

    // 其他 ## 二级标题：结束当前 phase 的字段区（条目仍归属上一个 phase）
    if (/^##\s+/.test(line)) {
      flush();
      // 不置空 phase：下一个 Pn 之前的条目仍应挂在上一个 phase 下？——
      // 实际上「## 明确不做」之后的 ### 不会是 RM 条目，所以置空更安全。
      phase = null;
      continue;
    }

    if (item) {
      let m;
      if ((m = line.match(/^status:\s*(\w+)/))) { item.status = m[1].toLowerCase(); continue; }
      if ((m = line.match(/^goal:\s*(.+)/))) { item.goal = m[1].trim(); continue; }
      if ((m = line.match(/^scope:\s*(.+)/))) { item.scope = splitGlobs(m[1]); continue; }
      if ((m = line.match(/^depends:\s*(.+)/))) {
        item.deps = splitGlobs(m[1]).map((x) => x.toUpperCase()).filter((x) => /^RM-\d+\.\d+$/.test(x));
        continue;
      }
      if ((m = line.match(/^-\s*验收(?:标准)?[:：]\s*(.+)/))) { item.accept.push(m[1].trim()); continue; }
      if ((m = line.match(/^-\s*交付物[:：]\s*(.+)/))) { item.deliverables.push(m[1].trim()); continue; }
      continue;
    }

    if (phase) {
      let m;
      if ((m = line.match(/^status:\s*(\w+)/))) { phase.status = m[1].toLowerCase(); continue; }
      if ((m = line.match(/^goal:\s*(.+)/))) { phase.goal = m[1].trim(); continue; }
      if ((m = line.match(/^exit:\s*(.+)/))) { phase.exit = m[1].trim(); continue; }
    }
  }
  flush();

  return { phases, raw: String(text || "") };
}

/** 读文件 + 解析；文件不存在时返回空结构（由 validate 报错，不在这里炸）。 */
export function loadRoadmap(file = roadmapPath()) {
  if (!existsSync(file)) return { file, phases: [], raw: "", missing: true };
  const raw = readFileSync(file, "utf8");
  return { file, ...parseRoadmap(raw) };
}

let _cache = { file: null, mtime: 0, rm: null };

/** 带 mtime 缓存的读取：worker 长驻时不必每次调用都读盘，但文件一改立刻生效。 */
export function loadRoadmapCached(file = roadmapPath()) {
  let mtime = 0;
  try { mtime = statSync(file).mtimeMs; } catch { return loadRoadmap(file); }
  if (_cache.file === file && _cache.mtime === mtime && _cache.rm) return _cache.rm;
  const rm = loadRoadmap(file);
  _cache = { file, mtime, rm };
  return rm;
}

/** 结构校验：返回问题列表，空数组 = 合法。 */
export function validateRoadmap(rm) {
  const errs = [];
  const warn = [];
  if (!rm || !Array.isArray(rm.phases)) return [{ level: "error", msg: "路线图为空或格式不是对象" }];
  if (rm.missing) errs.push({ level: "error", msg: "找不到 ROADMAP.md（" + (rm.file || "") + "）" });
  if (!rm.phases.length) errs.push({ level: "error", msg: "一个阶段（## Pn）都没有" });

  const active = rm.phases.filter((p) => p.status === "active");
  if (rm.phases.length && active.length === 0) errs.push({ level: "error", msg: "没有 status: active 的阶段" });
  if (active.length > 1) errs.push({ level: "error", msg: "有多个 active 阶段：" + active.map((p) => p.id).join(", ") });

  const seen = new Set();
  for (const p of rm.phases) {
    if (!p.goal) warn.push({ level: "warn", msg: p.id + " 缺 goal:" });
    if (p.status === "active" && !p.exit) errs.push({ level: "error", msg: p.id + " 是 active 但缺 exit:" });
    if (!p.items.length) warn.push({ level: "warn", msg: p.id + " 没有任何条目（### RM-x.y）" });
    for (const it of p.items) {
      if (seen.has(it.id)) errs.push({ level: "error", msg: "条目号重复：" + it.id });
      seen.add(it.id);
      if (!it.accept.length) errs.push({ level: "error", msg: it.id + " 没有任何「- 验收:」，无法判定完成" });
      if (p.status === "active" && it.status === "active" && !it.goal) warn.push({ level: "warn", msg: it.id + " 缺 goal:" });
    }
    if (p.status === "active" && !p.items.some((i) => i.status === "active")) {
      errs.push({ level: "error", msg: p.id + " 是 active 阶段，但没有 active 条目" });
    }
  }

  // depends: —— 必须指向存在的条目、不能自依赖、不能成环，active 但被阻塞要提醒。
  const byId = new Map();
  for (const p of rm.phases) for (const it of p.items) byId.set(it.id.toUpperCase(), it);
  for (const p of rm.phases) {
    for (const it of p.items) {
      for (const d of it.deps || []) {
        if (d === it.id.toUpperCase()) { errs.push({ level: "error", msg: it.id + " 依赖自己" }); continue; }
        if (!byId.has(d)) { errs.push({ level: "error", msg: it.id + " 依赖不存在的条目 " + d }); continue; }
      }
    }
  }
  for (const cyc of findCycles(byId)) {
    errs.push({ level: "error", msg: "依赖成环：" + cyc.join(" → ") });
  }
  const activePhase = active[0];
  if (activePhase) {
    for (const it of activePhase.items) {
      if (it.status !== "active") continue;
      const pending = (it.deps || []).filter((d) => {
        const dep = byId.get(d);
        return dep && dep.status !== "done";
      });
      if (pending.length) {
        warn.push({ level: "warn", msg: it.id + " 写了 active，但依赖还没完成：" + pending.join("、") + "（实际不该开工）" });
      }
    }
  }
  return [...errs, ...warn];
}

export function currentPhase(rm) {
  return (rm.phases || []).find((p) => p.status === "active") || null;
}

/** 依赖环检测：返回所有环（每条是 id 列表，含回到起点）。 */
function findCycles(byId) {
  const cycles = [];
  const done = new Set();
  const walk = (id, trail) => {
    if (done.has(id)) return;
    if (trail.includes(id)) {
      cycles.push(trail.slice(trail.indexOf(id)).concat(id));
      return;
    }
    const it = byId.get(id);
    if (!it) return;
    const next = trail.concat(id);
    for (const d of it.deps || []) walk(d, next);
    done.add(id);
  };
  for (const id of byId.keys()) walk(id, []);
  return cycles;
}

/** 这个条目现在能不能开工：status 是 active，且所有依赖都 done。 */
export function isUnblocked(rm, item) {
  if (!item || item.status !== "active") return false;
  for (const d of item.deps || []) {
    const dep = findItem(rm, d);
    if (!dep || dep.status !== "done") return false;
  }
  return true;
}

/** 现在真正该开工的条目：active 且依赖已满足。被阻塞的另给出原因。 */
export function activeItems(rm) {
  const p = currentPhase(rm);
  return p ? p.items.filter((i) => isUnblocked(rm, i)) : [];
}

/** 被阻塞的 active 条目：返回 [{item, waiting: [依赖号]}()]。 */
export function blockedItems(rm) {
  const p = currentPhase(rm);
  if (!p) return [];
  return p.items
    .filter((i) => i.status === "active" && !isUnblocked(rm, i))
    .map((item) => ({
      item,
      waiting: (item.deps || []).filter((d) => {
        const dep = findItem(rm, d);
        return !dep || dep.status !== "done";
      }),
    }));
}

export function findItem(rm, ref) {
  if (!ref) return null;
  for (const p of rm.phases || []) {
    const it = p.items.find((x) => x.id.toLowerCase() === String(ref).toLowerCase());
    if (it) return it;
  }
  return null;
}

function clip(s, n) {
  const t = String(s || "");
  return t.length <= n ? t : t.slice(0, n - 1) + "…";
}

/**
 * 给 agent 看的压缩版：当前阶段 + 每个条目的验收标准。
 * 预算控制在 ~1600 字符：足够让模型知道「做什么算完」，又不至于把上下文拖翻倍。
 */
export function roadmapBrief(rm, { maxChars = 1600 } = {}) {
  const p = currentPhase(rm);
  if (!p) return "【路线图】没有 active 阶段：先在 ROADMAP.md 里指定一个，再开工。";
  const items = p.items.filter((i) => i.status === "active");
  const blocked = blockedItems(rm);
  const blockedMap = new Map(blocked.map((b) => [b.item.id, b.waiting]));
  const lines = [
    "【路线图 · 当前阶段 " + p.id + "：" + (p.title || "") + "】",
    "阶段目标：" + (p.goal || "（未写）"),
    "退出条件：" + (p.exit || "（未写）"),
    "现在该开工的条目" + (blocked.length ? "（其余被依赖卡住，先别动）：" : "："),
  ];
  for (const it of items) {
    const waiting = blockedMap.get(it.id);
    if (waiting) {
      lines.push("- " + it.id + " " + (it.title || "") + "  ←【先别开工：等 " + waiting.join("、") + " 完成】");
      continue;
    }
    lines.push("- " + it.id + " " + (it.title || ""));
    if (it.goal) lines.push("  目标：" + clip(it.goal, 160));
    for (const a of it.accept.slice(0, 4)) lines.push("  验收：" + clip(a, 200));
  }
  lines.push("规则：planned 阶段的事不要做；带【先别开工】的条目不要碰；越界想法写 docs/backlog.md，不要顺手实现。");
  const out = lines.join("\n");
  return out.length <= maxChars ? out : out.slice(0, maxChars - 1) + "…";
}

/** CLI 打印：当前阶段 + 条目 + 验收。 */
export function roadmapReport(rm) {
  const p = currentPhase(rm);
  if (!p) return "没有 active 阶段。";
  const out = [
    "当前阶段 " + p.id + " — " + (p.title || ""),
    "目标：" + (p.goal || "—"),
    "退出：" + (p.exit || "—"),
    "",
  ];
  const blockedMap = new Map(blockedItems(rm).map((b) => [b.item.id, b.waiting]));
  for (const it of p.items) {
    const waiting = blockedMap.get(it.id);
    out.push("[" + it.status + "] " + it.id + " " + (it.title || "") +
      (waiting ? "  ← 阻塞：等 " + waiting.join("、") : ""));
    if (it.goal) out.push("    目标：" + it.goal);
    for (const a of it.accept) out.push("    验收：" + a);
    for (const d of it.deliverables) out.push("    交付：" + d);
    if (it.scope.length) out.push("    范围：" + it.scope.join(" "));
  }
  const found = validateRoadmap(rm);
  const errors = found.filter((e) => e.level === "error");
  const warns = found.filter((e) => e.level !== "error");
  out.push("");
  if (errors.length) {
    out.push("校验：");
    for (const e of errors) out.push("  ✗ " + e.msg);
  } else {
    out.push("校验：通过" + (warns.length ? "（" + warns.length + " 条提醒，不阻塞）" : ""));
  }
  if (warns.length) {
    out.push("提醒：");
    for (const w of warns) out.push("  ! " + w.msg);
  }
  return out.join("\n");
}
