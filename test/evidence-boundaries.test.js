import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixture } from "./support/fixture.js";

test("PT-06: staged review reads indexed policy even if the worktree copy changes", t => {
  const f = fixture(t);
  f.g("add", ".patchtrail/rules.yml");
  f.g("commit", "-qm", "Review policy");
  f.put("Podfile", "# staged\n");
  f.g("add", "Podfile");
  f.put(".patchtrail/rules.yml", f.text(".patchtrail/rules.yml").replace('"**/Podfile"', '"Elsewhere"'));
  assert.equal(f.exec("check", "--strict", "--mode", "staged").status, 1);
  assert.equal(f.read("latest-check.json").rules_source, "index");
  fs.unlinkSync(f.file(".patchtrail/rules.yml"));
  assert.equal(f.exec("check", "--strict", "--mode", "staged").status, 1);
  f.g("add", "-u", ".patchtrail/rules.yml");
  f.fail("check", "--mode", "staged");
});

test("PT-06: staged changes in a sibling project are counted independently of unstaged ones", t => {
  const f = fixture(t, { sub: "North" });
  f.g("config", "diff.relative", "true");
  f.put("../Other/Podfile", "# outside");
  f.put("../Other/Local.swift", "// outside");
  f.put("A.swift", "let stage = 2");
  f.g("add", "North/A.swift", "Other/Podfile");
  const report = f.check("--mode", "staged");
  assert.deepEqual(report.changed_files, ["A.swift"]);
  assert.equal(report.outside_project_count, 1);
  assert.equal(f.check("--mode", "worktree").outside_project_count, 2);
});

test("PT-08: a unique exact move keeps both paths without inventing temporary code", t => {
  const f = fixture(t);
  f.put("A.swift", "let enabled = forceUnlock()\n");
  f.start();
  f.g("mv", "A.swift", "New Name.swift");
  const r = f.check("--strict");
  assert.deepEqual(r.possible_renames, [{ from: "A.swift", to: "New Name.swift" }]);
  assert.equal(r.stats.added_lines, 0);
  assert.equal(r.stats.deleted_lines, 0);
  assert.deepEqual(r.risks, []);
});

test("PT-11: a read error cannot complete a task or destroy its last evidence", t => {
  const f = fixture(t);
  f.start();
  f.put("A.swift", "let stage = 2");
  const first = f.check();
  const report = f.text(first.report_path);
  fs.unlinkSync(f.file("A.swift"));
  fs.mkdirSync(f.file("A.swift"));
  const r = f.check();
  assert.equal(r.complete, false);
  assert.equal(r.gaps[0].file, "A.swift");
  f.fail("handoff");
  assert.equal(f.text(first.report_path), report);
  fs.rmdirSync(f.file("A.swift"));
  f.put("A.swift", "let stage = 3");
  f.check();
  f.close();
});

test("PT-11: malformed rules, tampered baselines and edited receipts fail closed", t => {
  const f = fixture(t);
  const policy = f.text(".patchtrail/rules.yml");
  f.put(".patchtrail/rules.yml", "risk_files:\n    - Podfile\n");
  f.fail("start");
  f.put(".patchtrail/rules.yml", policy);
  f.start();
  f.put("A.swift", "let updated = 1");
  const r = f.check();
  const stored = "reports/" + r.check_id + "-check.json";
  f.put(".patchtrail/" + stored, JSON.stringify({ ...f.read(stored), changed_files: [] }));
  f.fail("task", "close");
  const before = "baselines/" + r.baseline_id + ".json";
  const base = f.read(before);
  base.files = {};
  f.put(".patchtrail/" + before, JSON.stringify(base));
  f.fail("check");
});

test("PT-11: independent reports cannot move across roots or follow a state symlink", t => {
  const a = fixture(t);
  const b = fixture(t);
  a.cli("start");
  a.check();
  fs.cpSync(a.file(".patchtrail"), b.file(".patchtrail"), { recursive: true });
  b.fail("handoff");
  fs.renameSync(b.file(".patchtrail"), b.file(".state"));
  fs.symlinkSync(b.file(".state"), b.file(".patchtrail"), "dir");
  b.fail("init");
});

test("PT-12: shared Markdown masks home paths and common access token forms", t => {
  const f = fixture(t);
  const local = "/" + "Users/" + "sample/account";
  const marker = "ghp_" + "Z".repeat(36);
  f.start("Look at " + local + " with " + marker);
  const r = f.check();
  f.cli("handoff");
  for (const path of [r.report_path, ".patchtrail/latest-handoff.md"]) {
    const markdown = f.text(path);
    assert.ok(!markdown.includes(local));
    assert.ok(!markdown.includes("Z".repeat(36)));
  }
});
