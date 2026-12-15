import { guardPath, LATEST_CHECK } from "./paths.js";
import { exists, readJson } from "./fs-utils.js";

// Best effort for commonly pasted values. Reports still need review before sharing.
const clean = value => String(value)
  .replace(/(?:\/(?:Users|home)\/|[A-Za-z]:[\\/]Users[\\/])[^\s]+/gi, "[local-path]")
  .replace(/\b(?:gh[pousr]_|github_pat_|sk-)[A-Za-z0-9_-]{16,}\b/g, "[redacted]")
  .replace(/\b(token|password|secret|api[_-]?key|bearer)(?:\s*[:=]\s*|\s+)\S+/gi, "$1 [redacted]")
  .replace(/[\u0000-\u001f]/g, ch => JSON.stringify(ch).slice(1, -1))
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replace(/([\\`*_[\]()!|])/g, "\\$1");

export function renderMarkdownReport(r, handoff = false) {
  const say = (en, zh) => r.lang === "en" ? en : zh;
  const lines = ["# PatchTrail · " + (handoff ? say("Handoff", "任务交接") : say("Change review", "变更检查")),
    "", clean(r.summary), "", "> " + say("Build, runtime and business behavior remain unverified.",
      "本报告仅检查文件变化。编译、运行和业务结果均未验证。"), ""];
  const field = (label, value) => lines.push("- " + label + " · " + clean(value ?? "—"));
  const title = (en, zh) => lines.push("", "## " + say(en, zh), "");
  const list = items => lines.push(...(items?.length ? items.map(x => "- " + clean(x)) : ["—"]));
  if (r.task) {
    field(say("Goal", "目标"), r.task.goal);
    field(say("Task", "任务"), r.task.id);
    field(say("Allowed", "允许路径"), r.task.allow.join(", ") || "—");
    field(say("Excluded", "禁止路径"), r.task.deny.join(", ") || "—");
  }
  field(say("Mode", "模式"), r.mode);
  field(say("Version", "版本"), r.version);
  field(say("Rules", "规则"), r.rules_source + " · " + r.rules_hash.slice(0, 12));
  field(say("Baseline", "基线"), r.baseline_id);
  if (r.git.isGit && !r.git.commit) {
    field("Git", say("No initial commit. Git views use an empty tree.", "尚无首次提交，Git 视图使用空树对照。"));
  }
  field(say("Check", "检查"), r.check_id);
  field(say("Checked", "检查时间"), r.checkedAt);
  field(say("Outside this project at check time (Git paths)", "检查时项目外 Git 变化路径数"), r.outside_project_count);
  if (handoff) field(say("Report", "检查报告"), r.report_path);
  title("Changes", "变更");
  field(say("Net line content", "行内容增减"), "+" + r.stats.added_lines + " / -" + r.stats.deleted_lines);
  list(r.changed_files.map(f => r.stats.per_file[f].change + " · " + f));
  if (r.possible_renames.length) {
    title("Possible moves with identical content", "内容相同的疑似改名");
    list(r.possible_renames.map(pair => pair.from + " → " + pair.to));
  }
  if (r.pre_existing.length) {
    title("Already changed at start", "开始时已有修改");
    list(r.pre_existing);
    title("Also changed since start · ownership unknown", "本轮继续改动，归属需确认");
    list(r.overlap);
  }
  if (r.gaps.length) {
    title("Incomplete evidence", "证据缺口");
    list(r.gaps.map(g => g.file + " · " + g.reason));
  }
  title("Findings to review", "待核对风险");
  if (!r.risks.length) lines.push("—");
  for (const item of r.risks) {
    lines.push("- **" + item.severity + "** · " + clean(item.file) + " " + clean(item.message));
    lines.push("  - " + say("Why", "原因") + " · " + clean(item.explanation));
    lines.push("  - " + say("Accept only if", "接受条件") + " · " + clean(item.acceptable_when));
    lines.push("  - " + say("If unexpected", "意外改动处理") + " · " + clean(item.action_if_unexpected));
  }
  title("Still to verify", "仍需验证");
  list(r.manual_verification);
  return lines.join("\n") + "\n";
}

export function showReport(root) {
  const latest = guardPath(root, LATEST_CHECK);
  if (!exists(latest)) throw new Error("Run zmg check first.");
  console.log(readJson(latest).report_path);
}
