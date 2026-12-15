// Exercise the real CLI in an isolated Git repository with two sibling projects.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--reports")) {
  throw Error("Usage: node examples/sub-01/demo.mjs [--reports NEW_DIRECTORY]");
}
const output = args.length ? path.resolve(args[1]) : null;
if (output) fs.mkdirSync(output, { mode: 0o700 });
function capture(name, report) {
  if (output) fs.copyFileSync(path.join(app, report.report_path), path.join(output, name), fs.constants.COPYFILE_EXCL);
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "sub-01 "));
const app = path.join(temp, "DemoApp");
const tool = fileURLToPath(new URL("../../bin/zmg.js", import.meta.url));
const env = { PATH: process.env.PATH, HOME: temp, GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "Demo", GIT_COMMITTER_NAME: "Demo",
  GIT_AUTHOR_EMAIL: "demo@example.invalid", GIT_COMMITTER_EMAIL: "demo@example.invalid",
  PATCHTRAIL_LANG: "en" };
function run(command, args, cwd, code = 0) {
  const r = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 30000 });
  assert.equal(r.status, code, r.stderr + r.stdout);
  return r.stdout + r.stderr;
}
const git = (...args) => run("git", args, temp);
const cli = (args, code) => run(process.execPath, [tool, ...args], app, code);
const put = (name, content) => {
  const file = path.join(app, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content + "\n");
};
const read = name => fs.readFileSync(path.join(app, name), "utf8");
const view = "Demo/Paywall/View.swift";
const billing = "Demo/Billing/Eligibility.swift";
const notes = "Docs/Notes.md";
const other = "../OtherApp/Theme.swift";
const current = ".patchtrail/tasks/current.json";
const start = () => cli(["task", "start", "--goal", "SUB-01: update the paywall view",
  "--allow", view, "--deny", "Demo/Billing"]);
const check = code => JSON.parse(cli(["check", "--strict", "--json"], code));

try {
  git("init", "-q");
  put("App.xcodeproj/project.pbxproj", "// synthetic marker");
  put(view, 'let label = "Review"');
  put(billing, "let eligible = status.active");
  put(other, 'let theme = "Light"');
  put(notes, "# Notes");
  git("add", ".");
  git("commit", "-qm", "Synthetic control");
  put(notes, "# Earlier edit");
  const before = git("status", "--porcelain");
  assert.match(read(view), /Review/);
  assert.match(read(billing), /status.active/);
  assert.equal(git("status", "--porcelain"), before);
  assert.ok(!fs.existsSync(path.join(app, ".patchtrail")));
  console.log("01 read-only | no project writes during review");

  cli(["init"]);
  start();
  put(view, 'let label = "Review plan"');
  put(other, 'let theme = "Dark"');
  const good = check(0);
  assert.equal(good.pass, true);
  assert.deepEqual(good.changed_files, [view]);
  assert.deepEqual(good.pre_existing, [notes]);
  assert.equal(good.outside_project_count, 1);
  capture("allowed.md", good);
  cli(["handoff"]);
  cli(["task", "close"]);
  console.log("02 allowed   | " + good.changed_files[0] + " | prior 1 | outside 1 | strict 0");

  start();
  assert.match(cli(["task", "close"], 2), /Run zmg check/);
  put(view, 'let label = "Continue"');
  put(billing, "let eligible = status.trial");
  const risk = check(1);
  assert.deepEqual(risk.risks.filter(r => r.type === "out_of_scope").map(r => r.file), [billing]);
  assert.equal(risk.pass, false);
  capture("violation.md", risk);
  console.log("03 violation | " + risk.risks[0].file + " | strict 1 | review required");

  // Reset only this synthetic input. PatchTrail never restores a user's files.
  put(billing, "let eligible = status.active");
  const reviewed = check(0);
  const original = read(reviewed.report_path);
  put("Podfile", "# late edit");
  assert.match(cli(["handoff"], 2), /stale/);
  assert.match(cli(["task", "close"], 2), /stale/);
  assert.equal(JSON.parse(read(current)).id, reviewed.task_id);
  assert.equal(read(reviewed.report_path), original);
  capture("before-late-edit.md", reviewed);
  assert.equal(read(notes), "# Earlier edit\n");
  console.log("04 stale     | Podfile changed | handoff and close blocked | task active");
  console.log("Unverified   | device, purchase, restore, fallback, entitlement service");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
