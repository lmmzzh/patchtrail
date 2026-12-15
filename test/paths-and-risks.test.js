import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixture } from "./support/fixture.js";

test("PT-07/08: globstar matches zero or more directories, odd paths and rename endpoints survive", t => {
  const f = fixture(t);
  f.start();
  const paths = ["Payment/F.swift", "Sub/Payment/Flow.swift", "Info.plist", "目录 with spaces/Info.plist",
    "nested/Info.plist", "line\nbreak/Info.plist"];
  for (const file of paths) f.put(file, "sample\n");
  f.g("mv", "A.swift", "移 动.swift");
  for (const r of [f.check(), f.check("--mode", "worktree")]) {
    assert.deepEqual(r.changed_files, [...paths, "A.swift", "移 动.swift"].sort());
    assert.deepEqual(r.risks.map(i => i.file).sort(), paths.sort());
    assert.equal(r.stats.per_file["A.swift"].change, "deleted");
  }
});

test("PT-09: Flutter lockfiles are covered with and without Git", t => {
  for (const git of [true, false]) {
    const f = fixture(t, { git, ios: false });
    f.cli("start");
    f.put("pubspec.lock", "version: 2\n");
    assert.equal(f.check().severity, "high");
    assert.equal(f.exec("check", "--strict").status, 1);
    if (!git) f.fail("check", "--mode", "staged");
  }
});

test("PT-10: unchanged lines and ordinary syntax do not block, new markers still do", t => {
  const f = fixture(t);
  f.put("A.swift", "func valid() -> Bool { return true }\nlet x = forceUnlock()\n");
  f.start();
  f.put("A.swift", f.text("A.swift") + "// comment\n");
  assert.deepEqual(f.check("--strict").risks, []);
  f.put("A.swift", f.text("A.swift") + "if allowed { return true }\n");
  assert.equal(f.check("--strict").severity, "low");
  f.put("A.swift", f.text("A.swift") + "let x = forceUnlock()\n");
  assert.equal(f.check().severity, "medium");
});

test("PT-11: incomplete scans never become passing evidence", t => {
  const f = fixture(t);
  f.start();
  f.put("large.swift", "x".repeat(2 * 1024 * 1024));
  const report = f.check();
  assert.equal(report.complete, false);
  assert.equal(report.pass, false);
  assert(report.gaps.length);
  assert.notEqual(f.exec("check", "--strict").status, 0);
  f.fail("task", "close");
  fs.writeFileSync(f.file(".git/index"), "broken index");
  f.fail("check", "--strict");
});

test("PT-12: JSON stays parseable, report never contains raw source or absolute paths", t => {
  const f = fixture(t);
  f.start();
  f.put("A.swift", "let secretFixture = 8675309\n");
  const report = JSON.parse(f.cli("check", "--json", "--lang", "en"));
  assert.equal(report.mode, "task");
  assert(!JSON.stringify(report).includes(f.cwd));
  assert(!f.text(report.report_path).includes("secretFixture"));
  f.cli("handoff");
  assert.match(f.text(".patchtrail/latest-handoff.md"), /PatchTrail/);
  assert.doesNotMatch(f.text(".patchtrail/latest-handoff.md"), /[\u4e00-\u9fff]/);
});

test("PT-07/09: nested dependency locks and scan modules retain path protection", t => {
  const f = fixture(t);
  f.start();
  for (const file of ["Modules/IdentityScan/Read.swift", "Biometrics/State.swift", "Vendor/Podfile.lock"]) {
    f.put(file, "change\n");
  }
  assert.deepEqual(f.check().risks.map(r => r.type), ["protected_path", "protected_path", "risk_file"]);
  const flutter = fixture(t, { ios: false, git: false });
  flutter.cli("start");
  flutter.put("packages/widget/pubspec.lock", "new\n");
  assert.equal(flutter.check().severity, "high");
});
