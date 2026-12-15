import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { digest } from "./fs-utils.js";
import { gitChanges, gitInfo, headFiles, indexFiles, readBlob } from "./git.js";
import { matchesAny } from "./glob.js";

const LIMIT = 1024 * 1024;
const IGNORED = new Set([".git", ".patchtrail", "node_modules", "Pods", "build",
  "DerivedData", ".dart_tool", ".idea", ".vscode"]);
const BINARY = /\.(png|jpe?g|gif|zip|pdf|mp[34]|webp|wav|ttf|woff2?)$/i;

function plainFiles(root, folder = "", names = []) {
  for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
    const file = folder ? folder + "/" + entry.name : entry.name;
    if (IGNORED.has(entry.name)) continue;
    if (entry.isDirectory()) plainFiles(root, file, names);
    else names.push(file);
  }
  return names;
}

function hashLarge(file) {
  const hash = createHash("sha256");
  const buf = Buffer.alloc(65536);
  const fd = fs.openSync(file, "r");
  try {
    let read;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null))) hash.update(buf.subarray(0, read));
    return hash.digest("hex");
  } finally { fs.closeSync(fd); }
}

// Persist fingerprints, never source text. Only the current scan keeps transient lines.
function describe(data, mode, name, rules, live, fallbackHash) {
  const result = { mode, hash: data ? digest(data) : fallbackHash };
  if (mode === "120000") return result;
  const protectedFile = matchesAny(name, [...rules.risk_files, ...rules.protected_paths]);
  if (!data || data.includes(0)) {
    if (protectedFile || !BINARY.test(name)) result.gap = data ? "binary" : "over-1-MiB";
    return result;
  }
  const lines = data.length ? data.toString("utf8").split("\n") : [];
  if (lines.at(-1) === "") lines.pop();
  result.lines = lines.length;
  result.keys = lines.map(line => digest(line).slice(0, 32));
  if (live) Object.defineProperty(result, "text", { value: lines });
  return result;
}

function disk(root, name, rules, live) {
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) throw new Error("Invalid project path");
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (fs.realpathSync(path.dirname(file)) !== path.dirname(file)) {
    throw new Error("Directory symlink cannot be scanned");
  }
  if (stat.isSymbolicLink()) {
    return describe(Buffer.from(fs.readlinkSync(file)), "120000", name, rules, live);
  }
  if (!stat.isFile()) throw new Error("Unsupported file type");
  const mode = stat.mode & 0o111 ? "100755" : "100644";
  if (stat.size > LIMIT) return describe(null, mode, name, rules, live, hashLarge(file));
  return describe(fs.readFileSync(file), mode, name, rules, live);
}

function blob(root, name, entry, rules, live) {
  if (!entry) return undefined;
  if (entry.mode === "160000") return { mode: entry.mode, hash: entry.hash, gap: "submodule" };
  const data = readBlob(root, entry.hash, LIMIT);
  return describe(data, entry.mode, name, rules, live, entry.hash);
}

export function sameFile(a, b) {
  return a?.hash === b?.hash && a?.mode === b?.mode;
}

export function scan(root, rules, mode, baseline = null) {
  const git = gitInfo(root);
  if (baseline && (baseline.git.isGit !== git.isGit || baseline.git.prefix !== git.prefix)) {
    throw new Error("Repository root changed. Review the original baseline.");
  }
  const state = gitChanges(root, git, mode === "staged");
  if (!git.isGit && mode !== "task") throw new Error("This mode requires Git.");
  const before = baseline?.files ?? Object.create(null);
  const after = Object.create(null);
  const gaps = [];
  const index = git.isGit ? indexFiles(root) : new Map();
  const head = mode === "task" ? null : headFiles(root, git);
  const staged = mode === "staged";
  let candidates;
  if (mode === "task") {
    candidates = git.isGit ? [...index.keys(), ...state.untracked] : plainFiles(root);
  } else {
    candidates = staged ? state.staged : [...state.staged, ...state.unstaged, ...state.untracked];
  }
  for (const name of new Set(candidates)) {
    try {
      if (head && head.has(name)) before[name] = blob(root, name, head.get(name), rules, false);
      const entry = staged ? blob(root, name, index.get(name), rules, true) :
        disk(root, name, rules, Boolean(baseline || head));
      if (entry) after[name] = entry;
    } catch (err) {
      gaps.push({ file: name, reason: err.code || "unreadable" });
    }
  }
  const files = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
    .filter(name => !sameFile(Object.hasOwn(before, name) ? before[name] : undefined, after[name]));
  if (baseline || head) {
    for (const file of files) {
      const reason = after[file]?.gap ?? before[file]?.gap;
      if (reason) gaps.push({ file, reason });
    }
  }
  const { staged: cached, unstaged, untracked, outside } = state;
  return { git, files, before, after, gaps, outsideCount: outside.length,
    dirty: { staged: cached, unstaged, untracked },
    stagedEntries: cached.map(name => [name, index.get(name) ?? null]) };
}

// A one-to-one content match is a possible move. Ambiguous copies keep both deltas.
export function possibleRenames(snapshot) {
  const groups = new Map();
  for (const name of snapshot.files) {
    const old = Object.hasOwn(snapshot.before, name) && snapshot.before[name];
    const current = snapshot.after[name];
    if (old && current) continue;
    const entry = old || current;
    if (!entry || entry.gap) continue;
    const key = entry.mode + ":" + entry.hash;
    if (!groups.has(key)) groups.set(key, { added: [], deleted: [] });
    groups.get(key)[old ? "deleted" : "added"].push(name);
  }
  const pairs = [];
  for (const { added, deleted } of groups.values()) {
    if (deleted.length === 1 && added.length === 1) pairs.push({ from: deleted[0], to: added[0] });
  }
  return pairs;
}

// Count occurrences so duplicating an existing temporary marker is still an addition.
// A pure reordering changes the file hash but introduces no new line content.
export function lineDelta(before, after) {
  const remaining = new Map();
  for (const key of before?.keys ?? []) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  const added = [];
  for (const [index, key] of (after?.keys ?? []).entries()) {
    const n = remaining.get(key) ?? 0;
    if (n) remaining.set(key, n - 1);
    else added.push(after.text[index]);
  }
  const deleted = [...remaining.values()].reduce((total, count) => total + count, 0);
  return { added, deleted };
}
