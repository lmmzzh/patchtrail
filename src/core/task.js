import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { runStart, activePath, currentTask } from "./baseline.js";
import { writeJson, writeText, writeOnce, readJson, exists } from "./fs-utils.js";
import { guardPath, TASKS_DIR, HANDOFFS_DIR } from "./paths.js";
import { runHandoff } from "./handoff.js";

function scopePath(value) {
  const name = value.replace(/^\.\//, "").replace(/\/$/, "");
  if (!name || name.includes("\\") || name.split("/").some(p => !p || p === "." || p === "..")) {
    throw new Error("Use project-relative files or directory prefixes for scope.");
  }
  return name;
}

export function runTaskStart(root, args) {
  if (currentTask(root)) throw new Error("An active task already exists.");
  const task = { id: randomUUID(), goal: "", allow: [], deny: [], status: "active",
    createdAt: new Date().toISOString(), baselineCreated: true };
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];
    if (!value?.trim() || value.startsWith("--")) throw new Error("Missing value for " + flag);
    if (flag === "--goal" && !task.goal) task.goal = value.trim();
    else if (flag === "--allow" || flag === "--deny") task[flag.slice(2)].push(scopePath(value));
    else throw new Error("Unknown or repeated option: " + flag);
  }
  if (!task.goal) throw new Error("zmg task start --goal <description>");
  task.taskDir = ".patchtrail/tasks/" + task.id;
  task.baseline_id = runStart(root, { task, quiet: true }).baseline_id;
  const local = name => guardPath(root, TASKS_DIR, task.id, name);
  const capsule = ["# Task", task.goal, "Allowed: " + (task.allow.join(", ") || "Unspecified"),
    "Excluded: " + (task.deny.join(", ") || "Unspecified"), "Next: zmg check → zmg handoff → zmg task close"];
  writeText(local("task-capsule.md"), capsule.join("\n\n") + "\n");
  writeText(local("notes.md"), "# Notes\n");
  writeJson(activePath(root), task);
  console.log("PatchTrail task " + task.taskDir + " · zmg check");
}

export function runTaskClose(root) {
  const task = currentTask(root);
  if (!task) throw new Error("No active task.");
  const { result, markdown } = runHandoff(root, { quiet: true });
  const record = guardPath(root, TASKS_DIR, task.id, "task.json");
  const handoffPath = task.taskDir + "/handoff.md";
  const receipt = { ...task, status: "closed", closedAt: new Date().toISOString(),
    check_id: result.check_id, handoffPath, verification: "unverified", risks: result.risks.length };
  const handoff = guardPath(root, TASKS_DIR, task.id, "handoff.md");
  const previous = exists(record) ? readJson(record) : null;
  if (previous && (previous.id !== task.id || previous.baseline_id !== task.baseline_id ||
      previous.status !== "closed" || typeof previous.check_id !== "string")) {
    throw new Error("Existing task archive differs. Check the task record.");
  }
  // If the final unlink was interrupted, a recheck may legitimately have a new ID.
  // Retain each completed check under handoffs/ without creating another task.
  if (previous && previous.check_id === result.check_id) {
    writeOnce(handoff, markdown);
  } else {
    if (previous) {
      const prior = guardPath(root, HANDOFFS_DIR, previous.check_id + "-handoff.md");
      const existing = exists(handoff) && fs.readFileSync(handoff, "utf8");
      if (existing && existing !== markdown && existing !== fs.readFileSync(prior, "utf8")) {
        throw new Error("Task handoff edited locally. Preserve your notes before retrying.");
      }
      receipt.previous_check_id = previous.check_id;
    }
    writeText(handoff, markdown);
    writeJson(record, receipt);
  }
  fs.unlinkSync(activePath(root));
  console.log("PatchTrail closed · " + handoffPath + " · unresolved risks: " + result.risks.length);
}
