// Match whole path segments. A globstar may also consume zero segments.
export function matchesGlob(filePath, pattern) {
  const names = filePath.split("/");
  const parts = pattern.replace(/^\.\//, "").split("/");
  let positions = new Set([0]);
  for (const part of parts) {
    if (!positions.size) return false;
    if (part === "**") {
      for (let n = Math.min(...positions); n <= names.length; n++) positions.add(n);
      continue;
    }
    const match = new RegExp("^" + part.split("*").map(s =>
      s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "s");
    positions = new Set([...positions].filter(i => i < names.length && match.test(names[i])).map(i => i + 1));
  }
  return positions.has(names.length);
}

export const matchesAny = (file, patterns) => patterns.some(pattern => matchesGlob(file, pattern));
