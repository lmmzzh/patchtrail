import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { BASELINES_DIR, guardPath, LATEST_BASELINE, CURRENT_TASK, TASKS_DIR } from "./paths.js";
import { digest, exists, readJson, writeJson } from "./fs-utils.js";
import { loadRules } from "./config.js";
import { scan } from "./files.js";
import { VERSION } from "./version.js";

export const projectKey = root => digest(fs.realpathSync(root));
export const activePath = root => guardPath(root, TASKS_DIR, CURRENT_TASK);
export const latestPath = root => guardPath(root, BASELINES_DIR, LATEST_BASELINE);

export function currentTask(root) {
  if (!exists(activePath(root))) return null;
  const task = readJson(activePath(root));
  if (task.status !== "active" || typeof task.id !== "string" ||
    task.taskDir !== ".patchtrail/tasks/" + task.id) throw new Error("Invalid current task record.");
  guardPath(root, TASKS_DIR, task.id);
  return task;
}

export function runStart(root, { task = null, quiet = false, replaceLegacy = false } = {}) {
  const current = currentTask(root);
  if (current && (!replaceLegacy || current.baseline_id)) {
    throw new Error("Task already active. Run zmg check and zmg task close first.");
  }
  if (replaceLegacy && !current) throw new Error("No legacy task to migrate.");
  const owner = current ?? task;
  const rules = loadRules(root);
  const snapshot = scan(root, rules, "task");
  if (snapshot.gaps.length) throw new Error("Incomplete baseline: " + JSON.stringify(snapshot.gaps));
  const baseline = {
    tool: "patchtrail", version: VERSION, baseline_id: randomUUID(),
    task_id: owner?.id ?? null, createdAt: new Date().toISOString(),
    rootName: path.basename(root), project: rules.project, project_key: projectKey(root),
    git: snapshot.git, files: snapshot.after, dirty: snapshot.dirty,
    staged_entries: snapshot.stagedEntries
  };
  baseline.integrity = digest(JSON.stringify(baseline));
  writeJson(guardPath(root, BASELINES_DIR, baseline.baseline_id + ".json"), baseline);
  writeJson(latestPath(root), { baseline_id: baseline.baseline_id, createdAt: baseline.createdAt });
  if (current) writeJson(activePath(root), { ...current, baseline_id: baseline.baseline_id, baselineCreated: true });
  if (!quiet) console.log("PatchTrail baseline " + baseline.baseline_id + " · zmg check");
  return baseline;
}

export function getBaseline(root, task) {
  const pointer = !task && exists(latestPath(root)) && readJson(latestPath(root));
  const id = task ? task.baseline_id : pointer?.baseline_id;
  if (!id) throw new Error(task ? "Legacy task. Review earlier changes, then zmg start --replace-legacy from now." :
    "Missing or legacy baseline. Inspect prior changes, then run zmg start.");
  const baseline = readJson(guardPath(root, BASELINES_DIR, id + ".json"));
  const { integrity, ...payload } = baseline;
  if (integrity !== digest(JSON.stringify(payload))) throw new Error("Corrupt baseline. Inspect the saved snapshot.");
  if (baseline.baseline_id !== id || baseline.task_id !== (task?.id ?? null) ||
    baseline.project_key !== projectKey(root) || !baseline.files) {
    throw new Error("Baseline belongs to another project or session. Review the original baseline.");
  }
  return baseline;
}
