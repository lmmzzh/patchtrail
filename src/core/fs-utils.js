import fs from "node:fs";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";

export const digest = data => createHash("sha256").update(data).digest("hex");
export const exists = file => fs.existsSync(file);
export const readJson = file => JSON.parse(fs.readFileSync(file, "utf8"));
export const ensureDir = dir => fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

// Publish a complete file in one rename. Never truncate the previous receipt.
export function writeText(file, text) {
  ensureDir(path.dirname(file));
  const tmp = file + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(tmp, text, { flag: "wx", mode: 0o600 });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function writeJson(file, value) {
  writeText(file, JSON.stringify(value, null, 2) + "\n");
}

export function writeOnce(file, text) {
  if (!exists(file)) return writeText(file, text);
  if (fs.readFileSync(file, "utf8") !== text) {
    throw new Error("Existing archive differs. Inspect " + path.basename(file) + " before retrying.");
  }
}

// Hard-link a complete owner record so a killed process cannot leave a partial lock.
export function serialized(lock, fn) {
  ensureDir(path.dirname(lock));
  const own = lock + "." + randomUUID() + ".tmp";
  fs.writeFileSync(own, String(process.pid), { flag: "wx", mode: 0o600 });
  try {
    try {
      fs.linkSync(own, lock);
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      const pid = Number(fs.readFileSync(lock, "utf8"));
      if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("Invalid PatchTrail lock.");
      try {
        process.kill(pid, 0);
        throw new Error("Another PatchTrail operation is running.");
      } catch (e) {
        if (e.code !== "ESRCH") throw e;
      }
      fs.unlinkSync(lock);
      fs.linkSync(own, lock);
    }
    try { return fn(); } finally { fs.unlinkSync(lock); }
  } finally {
    fs.rmSync(own, { force: true });
  }
}
