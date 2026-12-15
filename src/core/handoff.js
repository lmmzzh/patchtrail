import { checkedEvidence } from "./check.js";
import { renderMarkdownReport } from "./report.js";
import { guardPath, HANDOFFS_DIR, LATEST_HANDOFF } from "./paths.js";
import { writeOnce, writeText } from "./fs-utils.js";

export function runHandoff(root, { quiet = false } = {}) {
  const result = checkedEvidence(root);
  const markdown = renderMarkdownReport(result, true);
  const name = result.check_id + "-handoff.md";
  writeOnce(guardPath(root, HANDOFFS_DIR, name), markdown);
  writeText(guardPath(root, LATEST_HANDOFF), markdown);
  if (!quiet) console.log(".patchtrail/handoffs/" + name);
  return { result, markdown };
}
