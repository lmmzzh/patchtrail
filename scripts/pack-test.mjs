import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { VERSION } from "../src/core/version.js";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "patchtrail pack "));
const run = (cmd, args, cwd = process.cwd()) => execFileSync(cmd, args, {
  cwd, encoding: "utf8",
  env: { ...process.env, npm_config_offline: "true", npm_config_ignore_scripts: "true" }
}).trim();
try {
  const [pack] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", temp]));
  assert.equal(pack.version, VERSION);
  const archive = path.join(temp, pack.filename);
  for (const file of pack.files) {
    assert.match(file.path, /^(?:src\/(?:core|cli)\/[\w-]+\.js|bin\/zmg\.js|examples\/(?:git-hooks\/pre-commit|sub-01\/(?:demo\.mjs|[\w.-]+\.(?:md|png)))|docs\/[\w.-]+\.md|README(?:\.zh-CN)?\.md|CHANGELOG\.md|LICENSE|package\.json)$/);
  }
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund",
    "--prefix", temp, archive], temp);
  const root = path.join(temp, "node_modules", "patchtrail");
  for (const item of pack.files) {
    const actual = fs.readFileSync(path.join(root, item.path));
    const expected = fs.readFileSync(item.path);
    if (item.path === "package.json") assert.deepEqual(JSON.parse(actual), JSON.parse(expected));
    else assert.deepEqual(actual, expected);
  }
  for (const name of ["zmg", "patchtrail"]) {
    const cmd = path.join(temp, "node_modules", ".bin", name);
    assert.equal(run(cmd, ["--version"], temp), VERSION);
    assert.match(run(cmd, ["--help"], temp), /--mode task\|worktree\|staged/);
  }
  assert.match(run(process.execPath, ["examples/sub-01/demo.mjs"], root), /stale/);
  console.log("Offline pack", VERSION, "·", pack.files.length, "files · both commands and SUB-01 passed");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
