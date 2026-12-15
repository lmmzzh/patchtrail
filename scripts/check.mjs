import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { VERSION } from "../src/core/version.js";

const manifest = JSON.parse(fs.readFileSync("package.json"));
assert.equal(manifest.version, VERSION);
assert.equal(manifest.bin.zmg, manifest.bin.patchtrail);
assert.ok(fs.readFileSync("CHANGELOG.md", "utf8").includes("## " + VERSION));
assert.ok(fs.readFileSync("examples/git-hooks/pre-commit", "utf8").includes("check --mode staged --strict"));
let count = 0;
function check(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) check(name);
    if (entry.isFile() && /\.m?js$/.test(name)) {
      execFileSync(process.execPath, ["--check", name], { stdio: "inherit" });
      count++;
    }
  }
}
for (const dir of ["src", "bin", "test", "examples", "scripts"]) check(dir);
console.log("PatchTrail", VERSION, "· syntax OK for", count, "JS files");
