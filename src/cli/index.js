import fs from "node:fs";
import { runInit } from "../core/config.js";
import { runStart } from "../core/baseline.js";
import { runCheck } from "../core/check.js";
import { runHandoff } from "../core/handoff.js";
import { showReport } from "../core/report.js";
import { showStatus } from "../core/status.js";
import { runTaskStart, runTaskClose } from "../core/task.js";
import { guardPath, RULES_FILE } from "../core/paths.js";
import { serialized, exists } from "../core/fs-utils.js";
import { VERSION } from "../core/version.js";

const help = `PatchTrail · zmg or patchtrail
  zmg init [--lang en|zh]
  zmg start [--replace-legacy]    Independent baseline; migrate only a legacy task
  zmg task start --goal "Update UI" [--allow path]... [--deny path]...
  zmg check [--mode task|worktree|staged] [--strict] [--json] [--lang en|zh]
  zmg handoff                     Recheck the active task or standalone session
  zmg task close                  Archive one verified snapshot, keep open risks
  zmg status [--lang en|zh] | report | --version | --help
Exit: 0 completed, 1 strict review failed, 2 usage/state/error.
Default language zh; set PATCHTRAIL_LANG=en or choose it at check time.`;

function options(args, check = false) {
  const flags = { lang: process.env.PATCHTRAIL_LANG ?? "zh", mode: "task" };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--lang") flags.lang = args[++i];
    else if (check && arg === "--mode") flags.mode = args[++i];
    else if (check && ["--json", "--strict"].includes(arg)) flags[arg.slice(2)] = true;
    else throw new Error("Unknown option: " + arg);
  }
  if (!["en", "zh"].includes(flags.lang) || !["task", "worktree", "staged"].includes(flags.mode)) {
    throw new Error("Invalid language or mode. See zmg --help.");
  }
  return flags;
}

export function runCli([cmd = "--help", ...args], cwd) {
  try {
    if (["--help", "-h", "help"].includes(cmd)) return console.log(help);
    if (["--version", "-v"].includes(cmd)) return console.log(VERSION);
    const root = fs.realpathSync(cwd);
    if (cmd === "status") return showStatus(root, options(args).lang);
    if (cmd === "report") return showReport(root);
    if (cmd !== "init" && cmd !== "check" && !exists(guardPath(root, RULES_FILE))) throw new Error("Run zmg init first.");
    serialized(guardPath(root, "tasks", "operation.lock"), () => {
      if (cmd === "init") return runInit(root, options(args).lang);
      if (cmd === "check") return runCheck(root, options(args, true));
      if (cmd === "task" && args[0] === "start") return runTaskStart(root, args.slice(1));
      if (cmd === "task" && args.join(" ") === "close") return runTaskClose(root);
      if (cmd === "handoff" && !args.length) return runHandoff(root);
      if (["start", "baseline"].includes(cmd) && (!args.length || args.join(" ") === "--replace-legacy")) {
        return runStart(root, { replaceLegacy: args.length > 0 });
      }
      throw new Error("Unknown command or arguments. See zmg --help.");
    });
  } catch (err) {
    console.error("PatchTrail: " + err.message);
    process.exitCode = 2;
  }
}
