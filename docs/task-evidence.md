# Why a task can outlive its Git diff

[简体中文](task-evidence.zh-CN.md) · [Run SUB-01](../examples/sub-01/README.md) · [Integrations](integrations.md)

Imagine two applications under one Git root. Before work begins, the developer edits a Podfile. The agent then edits a view, commits the view and changes a label. A review of uncommitted work alone can blame the task for the Podfile and miss the committed view.

## Ask one question at a time

- **Task** compares the starting file snapshot with current bytes. The already dirty Podfile is listed as pre-existing. A file touched on both sides is an overlap whose author is unknown. Reverting a file to its initial bytes removes the net change.
- **Worktree** compares disk against HEAD. This answers what is pending now. Files in a sibling project contribute only to an outside count. Review the whole repository independently before committing.
- **Staged** compares Git objects in the index against HEAD. A partially staged line is assessed using its staged bytes. A tracked rule file is also read from the index. With local-only rules, the current local policy applies.

[Change-scope tests](../test/change-scope.test.js) reproduce the first two questions. [Boundary tests](../test/evidence-boundaries.test.js) exercise staged policy and exact moves.

## How an old handoff becomes invalid

A task references a unique baseline with the Git prefix, HEAD, pre-existing staged and unstaged paths, index entries and file fingerprints. A new review saves a check ID, content and rule digests, the task and scope, project identity, missing evidence and report metadata. The global latest file is a convenience pointer for browsing.

During handoff or close, PatchTrail re-scans and compares this evidence with the task-specific receipt. Editing the same path again is enough to invalidate it. The previous Markdown stays on disk. Re-running a staged check cannot refresh a task check. Closing writes the handoff and archive before removing the active marker. A failed operation leaves a recovery point. [Replay the failure tests](../test/task-evidence.test.js).

## Limits of the evidence

The comparison is local and file-based. Per-line fingerprints count added and removed occurrences, so a pure reorder changes the file digest but produces no new line content. Unique, byte-identical moves show both paths. Edited moves can appear as independent deletions and additions. This cannot establish which person changed a line, reconstruct every intermediate edit, evaluate business logic or guarantee an atomic view during concurrent writes. Review the actual diff. Keep the checkout quiet while checking and handing off.
