# PatchTrail

[简体中文](README.zh-CN.md) · [v0.6.0](https://github.com/lmmzzh/patchtrail/releases/tag/v0.6.0) · [Try SUB-01](examples/sub-01/README.md) · [Use with an agent](docs/ai-usage.md) · [Git hooks and JSON](docs/integrations.md)

**Spot the extra edit.** Review changes to an iOS or Flutter project with a local CLI. Keep earlier edits separate, see what is staged and give the next developer a handoff tied to the reviewed files.

[![Only View.swift was in scope. PatchTrail flags Eligibility.swift for review.](assets/patchtrail.gif)](examples/sub-01/README.md)

## See a safe edit and a violation

From this checkout, run the synthetic example with Git and Node.js 18 or newer. It creates its own temporary repository and removes it on exit.

```bash
node examples/sub-01/demo.mjs
```

```text
01 read-only | no project writes during review
02 allowed   | Demo/Paywall/View.swift | prior 1 | outside 1 | strict 0
03 violation | Demo/Billing/Eligibility.swift | strict 1 | review required
04 stale     | Podfile changed | handoff and close blocked | task active
Unverified   | device, purchase, restore, fallback, entitlement service
```

[Compare the actual reports](examples/sub-01/README.md) · [How a stale handoff is detected](docs/task-evidence.md)

## Use this version

The GitHub source for **0.6.0** includes both `zmg` and `patchtrail`. The older [npm 0.4.2](https://www.npmjs.com/package/patchtrail/v/0.4.2) provides `zmg` with the old behavior. The GitHub release does not publish an npm update.

From this trusted checkout on macOS or Linux, install into a disposable prefix or run `node bin/zmg.js --help` directly. No runtime dependencies.

```bash
prefix="$(mktemp -d)"
npm install --offline --ignore-scripts --no-audit --no-fund --prefix "$prefix" .
export PATH="$prefix/node_modules/.bin:$PATH"
zmg --version
patchtrail --version
```

For the GitHub Release archive, download `patchtrail-0.6.0.tgz` and `SHA256SUMS` to the same empty folder. In that folder, check `shasum -a 256 -c SHA256SUMS`. Use the commands above with `./patchtrail-0.6.0.tgz` in place of the final `.` on the install line.

Keep the checkout available for the local source installation. Both commands should print `0.6.0`. Switch to the project root **before changing code**.

```bash
zmg init --lang en
zmg task start --goal "Update the paywall label" --allow Demo/Paywall/View.swift --deny Demo/Billing
# Make the approved edit, then inspect the report.
zmg check --mode task --strict --lang en
zmg handoff
zmg task close
```

Repeat `--allow` and `--deny` for more files or directory prefixes. Denials take priority. A path rule cannot prove a behavioral constraint. Review the diff separately. To work without a named task use `zmg start`, edit, `zmg check` and `zmg handoff`.

## Choose the comparison

| Command | Evidence |
| --- | --- |
| `zmg check` or `--mode task` | Current files against the active task or standalone baseline, including net edits committed since the start. |
| `zmg check --mode worktree` | Current project against HEAD, including eligible untracked paths. Requires Git. |
| `zmg check --mode staged --strict` | Git index against HEAD. Partial staging reads the exact staged bytes. Use for a project-root commit hook. |

Only a fresh, complete task check can support a handoff. A later edit, changed rule, stale check ID or missing evidence prevents close. A staged or worktree check cannot replace task evidence. `zmg status` and `zmg report` show history. A completed handoff can list unresolved risks. Builds, device behavior, permissions and purchase recovery need their own evidence.

Use `--json` for machine output and `--lang en` or `--lang zh` for report language. Default is Chinese. Set `PATCHTRAIL_LANG=en` for an English session. Strict mode returns 1 for medium/high findings or incomplete evidence. Usage, state and command errors return 2. In advisory mode inspect `complete` and `pass` even when the exit code is 0.

## Configuration and upgrades

Review `.patchtrail/rules.yml` created by `init`. `**/` can match zero or more directory levels. One project per working directory. Baselines, task state, reports and handoffs remain local. Inspect filenames, goals and findings before sharing any output.

Back up `.patchtrail/` before switching versions. [Migration and recovery](docs/integrations.md) covers legacy tasks, missing baselines, hook installation and rollback. [Changelog](CHANGELOG.md) · [MIT](LICENSE)

For optional workflow guidance see [ShipGuard](https://github.com/lmmzzh/shipguard), [Workflow Kit](https://github.com/lmmzzh/codex-workflow-kit) and [iOS Skills](https://github.com/lmmzzh/ios-ai-collaboration-skills). PatchTrail works independently.
