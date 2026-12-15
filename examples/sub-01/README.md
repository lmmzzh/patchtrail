# SUB-01 · A new paywall with the same purchase behavior

[简体中文](README.zh-CN.md) · [Home](../../README.md) · [How review evidence works](../../docs/task-evidence.md)

> Review the replacement first. Keep purchases, restore, eligibility, remote selection and the old fallback intact. Later, change only the view.

Run from the PatchTrail checkout with Git and Node.js 18+. [The demo](demo.mjs) uses the actual CLI in a disposable Git repository with two projects, simulated Swift files and an earlier notes edit. No app, credentials or model required.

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

To keep the underlying Markdown, run `node examples/sub-01/demo.mjs --reports "$(mktemp -d)/reports"` with a new output directory. Task IDs, timestamps and hashes vary. The two screenshots below show rendered Markdown from this fixture.

| Approved edit | Unexpected eligibility edit |
| --- | --- |
| [![View only](allowed.png)](allowed.png) | [![Forbidden billing path](violation.png)](violation.png) |

1. The analysis reads the view and eligibility fixture. It never runs an initialization command during the read-only phase.
2. After authorization the view changes. `Docs/Notes.md` predates the baseline. A sibling theme change contributes only to the outside count. The first task closes on its own evidence.
3. A second task cannot reuse the first report. It changes the view again and also edits `Demo/Billing/Eligibility.swift`. The strict check returns 1. The view is now both pre-existing and touched again. Review ownership before accepting anything.
4. The fixture restores only its own simulated billing input and gets a new check. A subsequent Podfile edit makes that check stale. Both handoff and close return 2, keeping the task active and the report intact until the disposable repository is removed.

In a real review, inspect authorship and obtain a decision before changing any disputed file. Re-run the check, then verify the UI, remote fallback and transactions separately.

The same example is available as [project instructions](https://github.com/lmmzzh/codex-workflow-kit/tree/main/examples/ios-app-sample/tasks/01-high-risk-subscription-change), [a scope audit](https://github.com/lmmzzh/shipguard/blob/main/examples/sub-01.md) and [an iOS verification matrix](https://github.com/lmmzzh/ios-ai-collaboration-skills/blob/main/examples/sub-01.md).
