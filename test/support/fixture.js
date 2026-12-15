import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const bin = fileURLToPath(new URL("../../bin/zmg.js", import.meta.url));
export function fixture(t, { git = true, commit = true, sub = "", ios = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "pt fixture "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cwd = path.join(dir, sub);
  const file = name => path.join(cwd, name);
  const put = (name, data) => {
    mkdirSync(path.dirname(file(name)), { recursive: true });
    writeFileSync(file(name), data);
  };
  const text = name => readFileSync(file(name), "utf8");
  const read = name => JSON.parse(text(".patchtrail/" + name));
  const env = {
    ...process.env, HOME: dir, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Demo", GIT_AUTHOR_EMAIL: "demo@example.invalid",
    GIT_COMMITTER_NAME: "Demo", GIT_COMMITTER_EMAIL: "demo@example.invalid"
  };
  for (const key of ["GIT_INDEX_FILE", "GIT_DIR", "GIT_WORK_TREE"]) delete env[key];
  const run = (cmd, args, from = cwd, extra = {}) =>
    spawnSync(cmd, args, { cwd: from, env: { ...env, ...extra }, encoding: "utf8", timeout: 20000 });
  function ok(result) {
    assert.equal(result.status, 0, result.stderr + result.stdout);
    return result.stdout;
  }
  const g = (...args) => ok(run("git", args, dir));
  const exec = (...args) => run(process.execPath, [bin, ...args]);
  const cli = (...args) => ok(exec(...args));
  function fail(...args) {
    const result = exec(...args);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    return result.stderr;
  }
  put(ios ? "Demo.xcodeproj/project.pbxproj" : "pubspec.yaml", "# demo\n");
  put("A.swift", "let a = 1\n");
  if (sub) put("../Other/Podfile", "# dependency\n");
  if (git) {
    g("init", "-q");
    if (commit) { g("add", "."); g("commit", "-qm", "Start"); }
  }
  cli("init");
  const start = (goal = "Alpha", ...args) => cli("task", "start", "--goal", goal, ...args);
  const check = (...args) => { cli("check", ...args); return read("latest-check.json"); };
  const close = () => cli("task", "close");
  return { file, cwd, bin, put, text, read, g, run, exec, cli, fail, start, check, close };
}
