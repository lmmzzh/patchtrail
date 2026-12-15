import fs from "node:fs";
import path from "node:path";

export const GUARD_DIR = ".patchtrail";
export const RULES_FILE = "rules.yml";
export const BASELINES_DIR = "baselines";
export const REPORTS_DIR = "reports";
export const HANDOFFS_DIR = "handoffs";
export const TASKS_DIR = "tasks";
export const LATEST_BASELINE = "latest.json";
export const LATEST_CHECK = "latest-check.json";
export const LATEST_HANDOFF = "latest-handoff.md";
export const CURRENT_TASK = "current.json";

export function guardPath(root, ...parts) {
  let dir = path.resolve(root);
  for (const part of [GUARD_DIR, ...parts]) {
    if (!part || part === "." || part === ".." || /[\\/\0]/.test(part)) {
      throw new Error("Invalid PatchTrail path segment.");
    }
    dir = path.join(dir, part);
    if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error("PatchTrail state cannot be a symlink: " + part);
    }
  }
  return dir;
}

export function relativePosix(root, filePath) {
  return path.relative(root, filePath).split(path.sep).join("/");
}
