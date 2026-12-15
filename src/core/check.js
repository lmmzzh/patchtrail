import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { currentTask, getBaseline, projectKey } from "./baseline.js";
import { loadRules } from "./config.js";
import { scan, lineDelta, possibleRenames } from "./files.js";
import { matchesAny } from "./glob.js";
import { digest, readJson, writeJson, writeText, exists } from "./fs-utils.js";
import { guardPath, LATEST_CHECK, REPORTS_DIR } from "./paths.js";
import { enrichRisk } from "./risk-explanations.js";
import { renderMarkdownReport } from "./report.js";
import { VERSION } from "./version.js";

function inspect(root, mode) {
  const task = mode === "task" ? currentTask(root) : null;
  const baseline = mode === "task" ? getBaseline(root, task) : null;
  const rules = loadRules(root, mode);
  const rulesKey = rules.hash;
  const snapshot = scan(root, rules, mode, baseline);
  const changes = snapshot.files.map(name => [name,
    snapshot.before[name]?.hash, snapshot.before[name]?.mode,
    snapshot.after[name]?.hash, snapshot.after[name]?.mode]);
  const evidence = {
    mode, project_key: projectKey(root), task_id: task?.id ?? null,
    baseline_id: baseline?.baseline_id ?? null, rules_hash: rulesKey,
    rules_source: rules.source,
    change_fingerprint: digest(JSON.stringify({ changes, task, mode, rulesKey,
      prefix: snapshot.git.prefix, staged: snapshot.stagedEntries,
      baseline: baseline && digest(JSON.stringify(baseline)) }))
  };
  return { task, baseline, rules, snapshot, evidence };
}

const within = (name, scope) => scope.some(p => name === p || name.startsWith(p + "/"));
const ordinary = new Set(["return true", "fatalError", "try!", "as!"]);
function review({ snapshot, rules, task }, lang) {
  const en = lang === "en";
  const risks = [];
  const possible_renames = possibleRenames(snapshot);
  const moved = new Set(possible_renames.flatMap(pair => [pair.from, pair.to]));
  const stats = { changed_files: snapshot.files.length, added_lines: 0, deleted_lines: 0,
    per_file: Object.create(null) };
  function add(type, severity, file, message) {
    risks.push(enrichRisk({ type, severity, file, message }, lang));
  }
  const limits = rules.change_limits;
  for (const name of snapshot.files) {
    const old = Object.hasOwn(snapshot.before, name) ? snapshot.before[name] : undefined;
    const now = snapshot.after[name];
    const delta = moved.has(name) ? { added: [], deleted: 0 } : lineDelta(old, now);
    const added = delta.added.length;
    stats.per_file[name] = { before_lines: old?.lines ?? 0, after_lines: now?.lines ?? 0,
      added, deleted: delta.deleted, change: !now ? "deleted" : old ? "modified" : "added" };
    stats.added_lines += added;
    stats.deleted_lines += delta.deleted;
    if (task && (within(name, task.deny) || (task.allow.length && !within(name, task.allow)))) {
      add("out_of_scope", "high", name, en ? "Outside the declared scope" : "超出声明范围");
    }
    if (matchesAny(name, rules.protected_paths)) {
      add("protected_path", "high", name, en ? "Protected path" : "触及受保护路径");
    }
    if (matchesAny(name, rules.risk_files)) {
      add("risk_file", "high", name, en ? "Sensitive file" : "高风险文件");
    }
    if (added > limits.max_single_file_added_lines || now?.lines > rules.function_limits.max_file_lines) {
      add("file_growth", "medium", name, en ? "File exceeds configured limits" : "文件规模超过设定上限");
    }
    if (!/\.(md|markdown|txt|json|ya?ml)$/i.test(name)) {
      for (const pattern of rules.temporary_code_patterns) {
        if (!pattern || !delta.added.some(line => line.includes(pattern) &&
          ![JSON.stringify(pattern), JSON.stringify(pattern) + ","].includes(line.trim()))) continue;
        add("temporary_code", ordinary.has(pattern) ? "low" : "medium", name,
          (en ? "Review new occurrence: " : "检查新增匹配项：") + pattern);
      }
    }
  }
  for (const key of ["changed_files", "added_lines", "deleted_lines"]) {
    if (stats[key] > limits["max_" + key]) {
      add("change_size", "medium", "", (en ? "Limit exceeded: " : "已超过限制：") + key);
    }
  }
  return { stats, risks, possible_renames };
}

function checks(rules, risks, en) {
  const defaults = ["项目能否编译通过", "本轮涉及页面是否能正常打开", "已验证核心功能流程是否仍然正常"];
  const translations = ["Build the affected target.", "Open the changed screens.", "Exercise the affected flow."];
  const manual = rules.verification.required_manual_checks.map(line => {
    const i = defaults.indexOf(line);
    return en && i >= 0 ? translations[i] : line;
  });
  return [...new Set([...manual, ...risks.map(r => r.verification)])];
}

function receipt(root, id) {
  return guardPath(root, REPORTS_DIR, id + "-check.json");
}

function pointer(root, baselineId) {
  return guardPath(root, REPORTS_DIR, baselineId + "-latest.json");
}

export function runCheck(root, { mode = "task", lang = "zh", strict, json } = {}) {
  const state = inspect(root, mode);
  const { baseline, task, rules, snapshot, evidence } = state;
  const { risks, stats, possible_renames } = review(state, lang);
  const complete = !snapshot.gaps.length;
  const severity = ["high", "medium", "low"].find(s => risks.some(r => r.severity === s)) ?? "none";
  const pass = complete && !["high", "medium"].includes(severity);
  const pre = [...new Set(Object.values(baseline?.dirty ?? {}).flat())].sort();
  const prior = new Set(pre);
  const id = randomUUID();
  const summary = lang === "en"
    ? (complete ? "Structural review: " + severity + " · findings: " + risks.length : "Incomplete evidence")
    : (complete ? "结构检查风险等级 " + severity + "，提示 " + risks.length + " 项" : "检查不完整");
  const result = {
    tool: "patchtrail", version: VERSION, schema: 1, check_id: id,
    checkedAt: new Date().toISOString(), ...evidence, lang, complete, gaps: snapshot.gaps,
    pass, severity, summary, project: rules.project, git: snapshot.git,
    changed_files: snapshot.files, possible_renames, pre_existing: pre,
    overlap: snapshot.files.filter(n => prior.has(n)), outside_project_count: snapshot.outsideCount,
    stats, risks, manual_verification: checks(rules, risks, lang === "en"),
    ...(task && { task: { id: task.id, goal: task.goal, task_dir: task.taskDir,
      allow: task.allow, deny: task.deny } }),
    report_path: ".patchtrail/reports/" + id + "-check.md"
  };
  writeText(guardPath(root, REPORTS_DIR, id + "-check.md"), renderMarkdownReport(result));
  writeJson(receipt(root, id), result);
  if (mode === "task") {
    writeJson(pointer(root, baseline.baseline_id), { id, digest: digest(JSON.stringify(result)) });
  }
  writeJson(guardPath(root, LATEST_CHECK), result);
  if (json) console.log(JSON.stringify(result));
  else {
    console.log(summary + " · " + mode + " · +" + stats.added_lines + " / -" + stats.deleted_lines);
    for (const item of [...risks, ...snapshot.gaps].slice(0, 10)) {
      console.log("[" + (item.severity ?? "gap") + "] " + JSON.stringify(item.file) + " " + (item.message ?? item.reason));
    }
    if (snapshot.git.isGit && !snapshot.git.commit) {
      console.log(lang === "en" ? "No initial commit. Git views use an empty tree." : "尚无首次提交，Git 视图使用空树对照。");
    }
    console.log(result.report_path);
    console.log(lang === "en" ? "Build and runtime verification still required." : "尚需编译和运行验证。");
  }
  if (strict && !pass) process.exitCode = 1;
  return result;
}

export function checkedEvidence(root) {
  const { evidence, snapshot } = inspect(root, "task");
  const latest = pointer(root, evidence.baseline_id);
  const invalid = () => { throw new Error("Missing, incomplete or stale task evidence. Run zmg check."); };
  if (!exists(latest) || snapshot.gaps.length) invalid();
  const ref = readJson(latest);
  if (typeof ref?.id !== "string" || !exists(receipt(root, ref.id))) invalid();
  const report = readJson(receipt(root, ref.id));
  if (!report.complete || report.check_id !== ref.id || report.version !== VERSION ||
    digest(JSON.stringify(report)) !== ref.digest ||
    Object.entries(evidence).some(([key, value]) => report[key] !== value)) invalid();
  const markdown = guardPath(root, REPORTS_DIR, ref.id + "-check.md");
  if (!exists(markdown) || fs.readFileSync(markdown, "utf8") !== renderMarkdownReport(report)) invalid();
  return report;
}
