# With a coding agent

[简体中文](ai-usage.zh-CN.md) · [Installation](../README.md) · [Example](../examples/sub-01/README.md)

A user who asks for analysis only expects the project to stay untouched. Do not run `init`, `start`, `check` or `handoff` during that phase. Each writes local state. Inspect existing instructions, evidence and uncertainties.

## After the user approves the edit

> Confirm the intended project root and existing edits. Initialize PatchTrail if needed. Start a named task before editing. Allow only the paywall view and exclude the billing directory. Keep unrelated work intact. After the edit, check the task and review its report. Explain each unresolved risk and any missing evidence before archiving.

```bash
zmg init --lang en
zmg task start --goal "Update the paywall label" --allow Demo/Paywall/View.swift --deny Demo/Billing
# Make the approved edit, then inspect the report.
zmg check --mode task --strict --lang en
zmg handoff
zmg task close
```

Use a new line per command and inspect each result before proceeding. `zmg check --strict` may flag a legitimate but sensitive change. Acknowledge it in the review, decide whether it belongs and record any remaining work. No command automatically stages or restores project files.

## Example handoff

- Observed in the fixture — one view edit. Earlier notes and one sibling edit stay separate.
- Open — confirm keyboard reachability, the old route, purchase, restore and external entitlement state.
- Next — test both remote selection paths with a synthetic account.

If there is no permission to run a build, record that gap. If the report goes stale, review the new diff, run `zmg check` again and cite its new check ID. A second agent should read the report from the same checkout. Keep private filenames and identifiers local.
