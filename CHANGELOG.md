# Changelog

## 0.6.0 · 2026-12-15

- Bind each task to a baseline and a check. Recompute evidence before handoff and close. Earlier tasks and stale reports cannot close new work.
- Keep the standalone `zmg start` workflow and add the `patchtrail` command. Choose task, worktree or staged evidence. Add exact path scopes, JSON and English or Chinese reports.
- Handle pre-existing work, commits during a task, shared Git roots, partial staging, exact moves, Unicode, Flutter locks and scan gaps. The example hook checks the index.
- Add [offline reproduction](examples/sub-01/README.md), migration tests, syntax checks, package smoke tests and CI.

This release combines the planned evidence corrections and command changes. It does not create a historical 0.5.0 tag. See [upgrade and rollback](docs/integrations.md) or [中文升级说明](docs/integrations.zh-CN.md).

## 0.4.2

[Prior npm package](https://www.npmjs.com/package/patchtrail/v/0.4.2) · [source](https://github.com/lmmzzh/patchtrail/tree/093606a9c31f57e944cc8f535cbf33720ca80086). Older global checks lack task binding. Keep reports for reference and establish a new baseline for future work.
