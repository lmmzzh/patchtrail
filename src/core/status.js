import { latestPath, currentTask } from "./baseline.js";
import { guardPath, LATEST_CHECK, RULES_FILE } from "./paths.js";
import { exists, readJson } from "./fs-utils.js";

export function showStatus(root, lang) {
  const task = currentTask(root);
  const latest = guardPath(root, LATEST_CHECK);
  const r = exists(latest) && readJson(latest);
  console.log("PatchTrail", {
    initialized: exists(guardPath(root, RULES_FILE)), baseline: exists(latestPath(root)),
    task: task?.id ?? null, last_mode: r?.mode ?? null, last_report: r?.report_path ?? null
  });
  console.log(lang === "en" ? "History only. Handoff rechecks freshness." : "此处仅列历史记录，交接时会再核对有效性。");
}
