# Git, JSON and recovery

[简体中文](integrations.zh-CN.md) · [Home](../README.md) · [Evidence model](task-evidence.md)

## Select a mode

```bash
zmg check --mode staged --strict --json --lang en
zmg check --mode worktree --json
zmg check --mode task --json
```

Initialize the project with `zmg init`. Only the third example needs an active task or standalone baseline. `--mode staged` works before the first commit by comparing against an empty tree. An unavailable Git command in a detected repository, broken index or merge conflict stops the operation. A plain directory supports task baselines and task checks. Start one before editing.

Use the [pre-commit example](../examples/git-hooks/pre-commit) at the project root with version 0.6.0 or later. Inspect existing hooks and `core.hooksPath` first. Merge the example into your existing hook or use it in a test checkout with the executable bit preserved. Do not replace a teammate’s hook. In a shared Git root select each project separately and inspect the full repository, including untracked files. A check inside one subdirectory cannot cover sibling apps.

## Consume results

| Exit | Meaning |
| --- | --- |
| 0 | The review ran. In advisory mode inspect `complete`, `gaps`, `pass` and `severity`. |
| 1 | Strict mode found incomplete coverage or medium/high risk. JSON is still available. |
| 2 | Invalid input, state, Git or I/O error. Read stderr. Never reuse a previous report as a substitute. |

`--json` writes one object to stdout on a completed scan. Schema 1 includes `check_id`, `mode`, `task_id`, `baseline_id`, `rules_hash`, `rules_source`, `change_fingerprint`, `changed_files`, `possible_renames`, `pre_existing`, `overlap`, `outside_project_count`, `stats`, `risks` and `manual_verification`. A low-severity syntax hint can coexist with `pass: true`. Review remains separate from product verification.

## Tune the project

Edit the generated `.patchtrail/rules.yml` with its existing two-space structure, quoted values and lists. Only this subset is supported. A whole segment `**` spans zero or more directories. `*` matches within one segment. Scope flags are literal project-relative paths. Reviewed path rules include additions and deletions. Temporary-code hints use newly introduced line content. File and change limits are enforced. The legacy `max_function_lines` field is reserved.

Git checks respect ignored untracked files. Outside Git, dependency, build, editor and tool directories are excluded. Ordinary binary assets are fingerprinted only. Unsupported files and changed text beyond 1 MiB can leave gaps. Inspect those manually. No incomplete review can create a task handoff.

## Upgrade or roll back

1. Review existing work. Save a private copy of `.patchtrail/`, local hooks and the old executable. Install the new CLI separately and check both versions.
2. Keep old Markdown as history. For a legacy standalone session use `zmg start`. For an existing 0.4.2 active task with no baseline ID use `zmg start --replace-legacy` **only after reviewing prior work**. The new comparison starts now. Earlier edits remain outside this new delta.
3. Run `zmg check`, inspect the output and run `zmg handoff`. Close a named task with `zmg task close`. After an interrupted write, inspect the active state and retry the same operation on unchanged files. If evidence has changed, preserve it and recheck.
4. To roll back, preserve new reports outside the project, switch PATH back to the original executable and restore its matching saved state and hook. To uninstall a temporary prefix, remove it from PATH and retire only that installation. Avoid running older tools against newer state.

Only share a reviewed excerpt. Raw JSON and snapshots contain project metadata, filenames, goals and hashes. Markdown masks some common credentials and home paths. Treat all generated artifacts as private until inspected. The rules and local ignore file can be visible to Git.
