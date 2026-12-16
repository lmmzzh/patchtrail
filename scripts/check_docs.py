"""Offline checks for relative links, language pairs, bundled skills and local-only data."""
from pathlib import Path
from urllib.parse import unquote, urlsplit
import os
import json
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
if (ROOT / ".git").exists():
    tracked = subprocess.check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"])
    paths = {Path(v.decode()) for v in tracked.split(b"\0") if v and Path(v.decode()).is_file()}
else:
    # GitHub release archives have no .git directory. Never enumerate a parent repository.
    ignored = {".git", "node_modules", "__pycache__", ".patchtrail", ".codex-workflow-kit"}
    paths = {p.relative_to(ROOT) for p in ROOT.rglob("*")
             if not ignored.intersection(p.relative_to(ROOT).parts) and p.is_file()}
errors = []
skills = {}
links = 0
private = re.compile(r"/(?:Users|home)/[\w.-]+/|-----BEGIN [A-Z ]*PRIVATE KEY-----|"
                     r"\bgh[pousr]_[A-Za-z0-9]{32,}|\bgithub_pat_[A-Za-z0-9_]{40,}")
for file in sorted(paths):
    if file.is_symlink() or file.suffix in {".log", ".key", ".pem", ".p12", ".mobileprovision"}:
        errors.append(f"{file}: unexpected local artifact or symlink")
        continue
    if file in (Path("assets/patchtrail.gif"), Path("assets/patchtrail-zh.gif")):
        data = file.read_bytes()
        if not data.startswith(b"GIF89a") or not data.endswith(b";"):
            errors.append(f"{file}: invalid README animation")
        continue
    if file.suffix == ".png":
        continue
    try:
        body = file.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        errors.append(f"{file}: review unexpected non-text asset")
        continue
    if private.search(body):
        errors.append(f"{file}: review local path or credential-like material")
    if file.suffix != ".md":
        continue
    if file.name.endswith(".zh-CN.md") and file.with_name(file.name.replace(".zh-CN.md", ".md")) not in paths:
        errors.append(f"{file}: no English counterpart")
    content = re.sub(r"```.*?```", "", body, flags=re.S)
    for href in re.findall(r"\[[^]\n]*\]\(([^)\s]+)\)", content):
        parsed = urlsplit(href)
        if parsed.scheme:
            if parsed.scheme not in ("https", "mailto"):
                errors.append(f"{file}: unexpected link protocol")
            continue
        if not parsed.path:
            continue
        links += 1
        dest = Path(os.path.normpath(file.parent / unquote(parsed.path)))
        if dest not in paths and not any(dest in path.parents for path in paths):
            errors.append(f"{file}: missing relative destination {dest}")
    if file.name not in ("SKILL.md", "SKILL.zh-CN.md"):
        continue
    front = re.match(r"^---\n(.*?)\n---\n", body, flags=re.S)
    if not front:
        errors.append(f"{file}: frontmatter missing")
        continue
    meta = dict(re.findall(r"^([\w-]+):[ \t]*([^\n]+)", front[1], flags=re.M))
    name = meta.get("name", "").strip("'\"")
    if not re.fullmatch("[a-z0-9]+(?:-[a-z0-9]+)*", name) or len(name) > 64 or name != file.parent.name:
        errors.append(f"{file}: invalid skill ID")
    if not meta.get("description", "").strip("'\""):
        errors.append(f"{file}: missing description")
    if file.name == "SKILL.md":
        if name in skills:
            errors.append(f"{file}: duplicates {skills[name]}")
        skills[name] = file
    for ref in re.findall(r"`((?:references|assets)/[^`\n ]+\.(?:md|json|yaml))`", body):
        if file.parent / ref not in paths:
            errors.append(f"{file}: missing resource {ref}")

for required in ("README.md", "README.zh-CN.md", "LICENSE", "CHANGELOG.md"):
    if Path(required) not in paths:
        errors.append("Missing " + required)
if not errors:
    changelog = Path("CHANGELOG.md").read_text(encoding="utf-8")
    current = re.search(r"^## (\d+\.\d+\.\d+)\b", changelog, re.M)
    if not current:
        errors.append("Missing release version in CHANGELOG.md")
    else:
        version = current[1]
        for name in ("README.md", "README.zh-CN.md"):
            if "/releases/tag/v" + version + ")" not in Path(name).read_text(encoding="utf-8"):
                errors.append(f"{name}: current release link missing")
        if os.getenv("GITHUB_REF_TYPE") == "tag" and os.getenv("GITHUB_REF_NAME") != "v" + version:
            errors.append("Tag disagrees with changelog")
        if Path("package.json") in paths:
            if json.loads(Path("package.json").read_text())["version"] != version:
                errors.append("Package version disagrees with changelog")
        if Path("scripts/installer.py") in paths:
            source = Path("scripts/installer.py").read_text()
            if f'VERSION = "{version}"' not in source:
                errors.append("Installer version disagrees with changelog")
if errors:
    sys.exit("\n".join(errors))
print(f"Checked {len(paths)} files, {links} local links and {len(skills)} skill IDs.")
