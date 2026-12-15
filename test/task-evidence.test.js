import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixture } from "./support/fixture.js";

test("PT-01: an earlier task cannot close the next one", t => {
  const f = fixture(t);
  f.start();
  f.put("A.swift", "let a = 2\n");
  const a = f.check();
  f.cli("handoff");
  f.close();
  f.start("Beta");
  f.put("Podfile", "# newly changed\n");
  const b = f.read("tasks/current.json");
  f.fail("task", "close");
  f.fail("handoff");
  assert.equal(f.read("tasks/current.json").id, b.id);
  assert(!fs.existsSync(f.file(b.taskDir + "/handoff.md")));
  const report = f.check();
  assert.notEqual(report.check_id, a.check_id);
  f.close();
  assert.match(f.text(b.taskDir + "/handoff.md"), /Beta/);
  assert.doesNotMatch(f.text(b.taskDir + "/handoff.md"), /Alpha/);
  assert.equal(f.read("tasks/" + b.id + "/task.json").check_id, report.check_id);
});

test("PT-02: stale content, new paths and rules invalidate a check", t => {
  const f = fixture(t);
  f.start();
  f.put("A.swift", "let a = 2\n");
  const r = f.check();
  for (const [file, data] of [["A.swift", "let a = 3\n"], ["Podfile", "# unexpected"],
    [".patchtrail/rules.yml", f.text(".patchtrail/rules.yml") + "\n# new\n"]]) {
    f.put(file, data);
    f.fail("handoff");
    f.fail("task", "close");
    f.check();
  }
  assert(fs.existsSync(f.file(r.report_path)));
  f.close();
});

test("global latest is a convenience, staged/worktree reports cannot close a task", t => {
  const f = fixture(t);
  f.start();
  f.fail("start");
  f.put("A.swift", "let a = 2\n");
  f.g("add", "A.swift");
  f.check("--mode", "staged");
  f.fail("task", "close");
  f.check("--mode", "worktree");
  f.fail("task", "close");
  const r = f.check();
  f.check("--mode", "staged");
  f.close();
  assert(f.text(".patchtrail/latest-handoff.md").includes(r.check_id));
});

test("PT-11: interrupted close preserves active task and can retry without duplicate handoffs", t => {
  const f = fixture(t);
  f.start();
  const r = f.check();
  f.cli("handoff");
  const archive = f.file(r.task.task_dir + "/task.json");
  fs.mkdirSync(archive);
  f.fail("task", "close");
  assert.equal(f.read("tasks/current.json").id, r.task.id);
  fs.rmdirSync(archive);
  f.close();
  assert.equal(fs.readdirSync(f.file(".patchtrail/handoffs")).length, 1);
  f.fail("task", "close");
});

test("legacy reports are viewable but cannot be used to close; migrate by checking again", t => {
  const f = fixture(t);
  f.start();
  const old = f.read("baselines/latest.json");
  f.put(".patchtrail/latest-check.json", JSON.stringify({ report_path: "old.md" }));
  f.fail("task", "close");
  f.cli("report");
  f.check();
  f.close();
  f.cli("start");
  f.fail("handoff");
  const fresh = f.check();
  assert.notEqual(fresh.baseline_id, old.baseline_id);
  f.cli("handoff");
});

test("PT-02: a handoff cannot cite a missing or manually altered Markdown report", t => {
  const f = fixture(t);
  f.start();
  const r = f.check();
  const saved = f.text(r.report_path);
  f.put(r.report_path, "# A different review\n");
  f.fail("handoff");
  fs.unlinkSync(f.file(r.report_path));
  f.fail("task", "close");
  f.put(r.report_path, saved);
  f.close();
});

test("PT-11: interruption after writing the receipt permits a fresh check and single archive", t => {
  const f = fixture(t);
  f.start();
  const current = f.text(".patchtrail/tasks/current.json");
  const first = f.check();
  f.close();
  // Model the single missed unlink after publishing the archive.
  f.put(".patchtrail/tasks/current.json", current);
  f.put("A.swift", "let label = 3");
  f.fail("task", "close");
  const second = f.check();
  f.close();
  const record = f.read("tasks/" + first.task_id + "/task.json");
  assert.equal(record.check_id, second.check_id);
  assert.equal(record.previous_check_id, first.check_id);
  assert.equal(fs.readdirSync(f.file(".patchtrail/tasks")).length, 1);
  assert.ok(f.text(first.report_path).includes(first.check_id));
});

test("PT-11: lock ownership and bad input do not create phantom tasks", t => {
  const f = fixture(t);
  const file = ".patchtrail/tasks/operation.lock";
  f.put(file, String(process.pid));
  assert.match(f.fail("task", "start", "--goal", "Busy"), /operation is running/);
  assert.equal(f.text(file), String(process.pid));
  fs.unlinkSync(f.file(file));
  f.put(".patchtrail/rules.yml", "broken: config\n");
  f.fail("task", "start", "--goal", "Bad rules");
  assert.deepEqual(fs.readdirSync(f.file(".patchtrail/tasks")), []);
});
