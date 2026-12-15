import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { relativePosix } from "./paths.js";

function run(root, args, allowed = [0]) {
  const result = spawnSync("git", args, {
    cwd: root, encoding: "buffer", maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" }
  });
  if (result.error || !allowed.includes(result.status)) {
    throw new Error("Incomplete Git evidence (" + args[0] + "). Check the repository and index.");
  }
  return result;
}

function text(bytes) {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}

function line(root, args, allowed = [0]) {
  return text(run(root, args, allowed).stdout).replace(/\n$/, "");
}

const paths = (root, args) => text(run(root, args).stdout).split("\0").filter(Boolean);
const managed = name => name.split("/").includes(".patchtrail");

// Distinguish a plain directory from a broken working copy.
export function gitInfo(root) {
  let parent = path.resolve(root);
  while (!fs.existsSync(path.join(parent, ".git")) && parent !== path.dirname(parent)) {
    parent = path.dirname(parent);
  }
  if (!fs.existsSync(path.join(parent, ".git")) && !process.env.GIT_DIR) {
    return { isGit: false, prefix: "", commit: null, branch: null };
  }
  const top = line(root, ["rev-parse", "--show-toplevel"]);
  const prefix = relativePosix(fs.realpathSync(top), fs.realpathSync(root));
  if (prefix === ".." || prefix.startsWith("../")) throw new Error("Project outside Git work tree.");
  const branch = line(root, ["symbolic-ref", "-q", "--short", "HEAD"], [0, 1]);
  const commit = line(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], [0, 1]);
  if (!commit && (!branch || run(root, ["show-ref", "--verify", "--quiet", "refs/heads/" + branch], [0, 1]).status === 0)) {
    throw new Error("Cannot resolve Git HEAD.");
  }
  return { isGit: true, prefix: prefix ? prefix + "/" : "", commit: commit || null, branch: branch || null };
}

export function gitChanges(root, info, onlyStaged = false) {
  if (!info.isGit) return { staged: [], unstaged: [], untracked: [], outside: [] };
  const diff = ["diff", "--no-relative", "--no-ext-diff", "--no-renames", "--name-only", "-z"];
  const staged = paths(root, [...diff, "--cached", "--"]);
  const unstaged = onlyStaged ? [] : paths(root, [...diff, "--"]);
  const untracked = onlyStaged ? [] : paths(root, ["ls-files", "--others", "--exclude-standard", "--full-name", "-z", "--", ":/"]);
  const outside = new Set();
  const local = list => list.filter(name => {
    if (managed(name)) return false;
    if (name.startsWith(info.prefix)) return true;
    outside.add(name);
    return false;
  }).map(name => name.slice(info.prefix.length)).sort();
  return { staged: local(staged), unstaged: local(unstaged), untracked: local(untracked), outside: [...outside] };
}

// A tracked policy must come from the same index as the files it evaluates.
export function indexedPolicy(root, name) {
  const info = gitInfo(root);
  if (!info.isGit) throw new Error("Staged review requires Git.");
  const entries = paths(root, ["ls-files", "--stage", "-z", "--", name]);
  if (!entries.length) {
    if (info.commit && paths(root, ["ls-tree", "-z", info.commit, "--", name]).length) {
      throw new Error("PatchTrail policy was removed from the index. Review this deletion.");
    }
    return null;
  }
  if (entries.length !== 1 || !/^100(?:644|755) [\da-f]+ 0\t/.test(entries[0])) {
    throw new Error("Resolve the indexed PatchTrail policy before reviewing changes.");
  }
  const contents = readBlob(root, entries[0].split(" ")[1], 1024 * 1024);
  if (!contents) throw new Error("PatchTrail policy exceeds 1 MiB.");
  return contents;
}

export function indexFiles(root) {
  const files = new Map();
  for (const item of paths(root, ["ls-files", "--stage", "-z", "--", "."])) {
    const end = item.indexOf("\t");
    const [mode, hash, stage] = item.slice(0, end).split(" ");
    const name = item.slice(end + 1);
    if (managed(name)) continue;
    if (stage !== "0") throw new Error("Unmerged index. Resolve conflicts before checking.");
    files.set(name, { mode, hash });
  }
  return files;
}

export function headFiles(root, info) {
  const files = new Map();
  if (!info.commit) return files;
  for (const item of paths(root, ["ls-tree", "-r", "-z", info.commit, "--", "."])) {
    const end = item.indexOf("\t");
    const [mode, , hash] = item.slice(0, end).split(" ");
    const name = item.slice(end + 1);
    if (!managed(name)) files.set(name, { mode, hash });
  }
  return files;
}

export function readBlob(root, hash, limit) {
  if (Number(line(root, ["cat-file", "-s", hash])) > limit) return null;
  return run(root, ["cat-file", "blob", hash]).stdout;
}
