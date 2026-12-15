import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./support/fixture.js";

test("PT-03: dirty changes stay separate, including edits to an already dirty file", t => {
  const f = fixture(t);
  f.put("Podfile", "# historical\n");
  f.put("A.swift", "let a = 7\n");
  f.start();
  f.put("A.swift", "let a = 8\n");
  const r = f.check("--strict");
  assert.deepEqual(r.changed_files, ["A.swift"]);
  assert.deepEqual(r.pre_existing, ["A.swift", "Podfile"]);
  assert.deepEqual(r.overlap, ["A.swift"]);
  assert.equal(r.stats.added_lines, 1);
  assert.equal(r.stats.deleted_lines, 1);
  assert.equal(f.exec("check", "--mode", "worktree", "--strict").status, 1);
});

test("PT-04: commits do not erase net changes, including a commit followed by other edits", t => {
  const f = fixture(t);
  f.start();
  f.put("Podfile", "# added\n");
  f.g("add", "Podfile");
  f.g("commit", "-qm", "Dependency");
  f.put("A.swift", "let a = 4\n");
  assert.deepEqual(f.check().changed_files, ["A.swift", "Podfile"]);
  assert.deepEqual(f.check("--mode", "worktree").changed_files, ["A.swift"]);
});

test("PT-05: sibling project is counted separately, inside paths are relative", t => {
  const f = fixture(t, { sub: "North" });
  f.start();
  f.put("../Other/Podfile", "# other\n");
  f.put("Podfile", "# local\n");
  for (const mode of ["task", "worktree", "staged"]) {
    if (mode === "staged") f.g("add", "-A", "Other/Podfile", "North/Podfile");
    const r = f.check("--mode", mode);
    assert.deepEqual(r.changed_files, ["Podfile"]);
    assert.equal(r.outside_project_count, 1);
    assert.equal(r.severity, "high");
  }
});

test("PT-06: staged mode uses only index bytes in both directions, without start", t => {
  const f = fixture(t);
  f.put("A.swift", "let a = 3\n");
  f.g("add", "A.swift");
  f.put("A.swift", "let a = forceUnlock()\n");
  f.put("Podfile", "# untracked\n");
  assert.deepEqual(f.check("--mode", "staged", "--strict").changed_files, ["A.swift"]);
  f.g("add", "A.swift");
  f.put("A.swift", "let a = 3\n");
  const r = f.check("--mode", "staged");
  assert.equal(r.severity, "medium");
  assert.equal(f.exec("check", "--strict", "--mode", "staged").status, 1);
});

test("scope rules use whole path components and a deny takes precedence", t => {
  const f = fixture(t);
  f.start("Edit", "--allow", "View", "--deny", "View/Private");
  for (const name of ["View/A", "ViewPlus/B", "View/Private/C"]) f.put(name, "new");
  const r = f.check();
  assert.deepEqual(r.risks.filter(i => i.type === "out_of_scope").map(i => i.file),
    ["View/Private/C", "ViewPlus/B"]);
  assert.deepEqual(f.read("tasks/current.json").allow, ["View"]);
  assert.equal(r.pass, false);
});

test("PT-11: unborn HEAD still supports an index and an independent session", t => {
  const f = fixture(t, { commit: false });
  f.g("add", "A.swift");
  assert.deepEqual(f.check("--mode", "staged").changed_files, ["A.swift"]);
  f.cli("start");
  f.put("A.swift", "let b = 2\n");
  assert.deepEqual(f.check().changed_files, ["A.swift"]);
  f.cli("handoff");
});
