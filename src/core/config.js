import fs from "node:fs";
import path from "node:path";
import { BASELINES_DIR, guardPath, REPORTS_DIR, RULES_FILE } from "./paths.js";
import { digest, ensureDir, exists, writeText } from "./fs-utils.js";
import { indexedPolicy } from "./git.js";
import { defaultRules, detectProject, renderRulesYaml } from "./project.js";

export function runInit(root, lang) {
  const project = detectProject(root);
  const rules = defaultRules(project);
  const dir = guardPath(root);
  const rulesPath = guardPath(root, RULES_FILE);

  ensureDir(dir);
  ensureDir(guardPath(root, BASELINES_DIR));
  ensureDir(guardPath(root, REPORTS_DIR));

  const localGitIgnore = guardPath(root, ".gitignore");
  if (!exists(localGitIgnore)) {
    writeText(localGitIgnore, "baselines/\nreports/\nhandoffs/\ntasks/\nlatest-check.json\nlatest-handoff.md\n*.tmp\n");
  }

  if (!exists(rulesPath)) {
    writeText(rulesPath, renderRulesYaml(rules));
  }

  if (lang === "en") {
    console.log("PatchTrail ready (" + project.type + "). Run zmg start or zmg task start --goal <description>.");
    return;
  }
  console.log("PatchTrail 已接入当前项目。");
  console.log("");
  console.log(`项目类型：${project.type}`);
  console.log("");
  console.log("下一步：");
  console.log("AI 改代码前运行：zmg start");
  console.log("或开始一个任务：zmg task start --goal \"...\"");
  console.log("AI 改代码后运行：zmg check");
  console.log("生成交接文档运行：zmg handoff");
}

export function loadRules(root, mode = "task") {
  const indexed = mode === "staged" ? indexedPolicy(root, ".patchtrail/" + RULES_FILE) : null;
  if (!indexed && !exists(guardPath(root, RULES_FILE))) throw new Error("Run zmg init first.");
  const data = indexed ?? fs.readFileSync(guardPath(root, RULES_FILE));
  const parsed = parseSimpleYaml(new TextDecoder("utf-8", { fatal: true }).decode(data));
  const project = {
    name: parsed.project?.name || path.basename(root),
    type: parsed.project?.type || "unknown"
  };
  const defaults = defaultRules(project);
  const numbers = section => Object.fromEntries(Object.entries(defaults[section]).map(([key, fallback]) => {
    const value = parsed[section]?.[key] ?? fallback;
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid limit for " + key);
    return [key, value];
  }));
  return {
    hash: digest(data), source: indexed ? "index" : "local",
    project, protected_paths: parsed.protected_paths ?? defaults.protected_paths,
    risk_files: parsed.risk_files ?? defaults.risk_files,
    change_limits: numbers("change_limits"),
    function_limits: numbers("function_limits"),
    temporary_code_patterns: parsed.temporary_code_patterns ?? defaults.temporary_code_patterns,
    verification: { required_manual_checks: parsed.verification?.required_manual_checks ??
      defaults.verification.required_manual_checks }
  };
}

// Only the subset emitted by renderRulesYaml is supported. Reject an unrecognized
// shape instead of checking the project with a silently empty list of risks.
function parseSimpleYaml(content) {
  const result = Object.create(null);
  const sections = {
    project: ["name", "type"],
    protected_paths: null, risk_files: null, temporary_code_patterns: null,
    change_limits: ["max_changed_files", "max_added_lines", "max_deleted_lines", "max_single_file_added_lines"],
    function_limits: ["max_file_lines", "max_function_lines"],
    verification: ["required_manual_checks"]
  };
  let current;
  let list;
  for (const [i, raw] of content.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const invalid = () => { throw new Error("Invalid .patchtrail/rules.yml at line " + (i + 1)); };
    const indent = raw.length - raw.trimStart().length;
    if (raw.startsWith("\t")) invalid();
    if (!indent) {
      const key = /^(\w+):(?:\s*\[\])?$/.exec(line)?.[1];
      if (!key || !Object.hasOwn(sections, key) || Object.hasOwn(result, key)) invalid();
      current = key;
      list = sections[key] === null ? [] : null;
      if (!list && line.endsWith("[]")) invalid();
      result[key] = list ?? Object.create(null);
    } else if (list && indent === (current === "verification" ? 4 : 2) && line.startsWith("- ")) {
      const value = scalar(line.slice(2));
      if (typeof value !== "string" || !value.trim()) invalid();
      list.push(value);
    } else if (indent === 2 && sections[current]) {
      const item = /^(\w+):\s*(.*)$/.exec(line);
      if (!item || !sections[current].includes(item[1]) || Object.hasOwn(result[current], item[1])) invalid();
      if (current === "verification") {
        if (item[2] && item[2] !== "[]") invalid();
        list = result[current][item[1]] = [];
      } else {
        if (!item[2]) invalid();
        result[current][item[1]] = scalar(item[2]);
      }
    } else invalid();
  }
  if (!Object.keys(result).length) throw new Error("Empty .patchtrail/rules.yml");
  return result;
}

function scalar(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) return JSON.parse(trimmed);
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1).replaceAll("''", "'");
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}
