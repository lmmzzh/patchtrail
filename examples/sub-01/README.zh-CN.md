# SUB-01 · 只替换订阅页展示，保留购买行为

[English](README.md) · [首页](../../README.zh-CN.md) · [理解检查证据](../../docs/task-evidence.zh-CN.md)

> 先预检页面替换，保留购买、恢复、资格判断、远程选择和旧页回退。后续授权时只改视图。

在 PatchTrail 根目录运行，需要 Git 和 Node.js 18 以上版本。[演示程序](demo.mjs)在包含两个项目的临时 Git 仓库调用真实 CLI，所有 Swift 文件和既有笔记修改均为虚构。无需应用、凭据或模型。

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

需要保留原始 Markdown 时运行 `node examples/sub-01/demo.mjs --reports "$(mktemp -d)/reports"`，输出到新目录。每次任务编号、时间和摘要会变化。以下截图取自本演练生成的 Markdown。

| 授权范围内的修改 | 意外修改资格判断 |
| --- | --- |
| [![只改视图](allowed.png)](allowed.png) | [![触碰禁止路径](violation.png)](violation.png) |

1. 只读阶段查看视图和资格判断，不执行初始化命令。
2. 获准后修改视图。`Docs/Notes.md` 是基线建立前的修改。相邻项目的主题只计入项目外数量。本任务用自己的证据关闭。
3. 第二个任务不能复用首份报告。再次改动视图时，还动了 `Demo/Billing/Eligibility.swift`，严格检查返回 1。视图现在属于已有修改与本轮修改的重叠项，接受前需确认归属。
4. 演练只还原自己生成的模拟交易输入，再次检查。随后 Podfile 被改动，刚刚的检查失效。交接与关闭均返回 2，临时仓库清理前任务仍活动，原报告保持完整。

实际项目里遇到有争议的改动，先查明来源和处置决定，再复查差异。界面、远程回退和交易行为还须各自验证。

同一案例另有[项目指令](https://github.com/lmmzzh/codex-workflow-kit/tree/main/examples/ios-app-sample/tasks/01-high-risk-subscription-change)、[范围审计](https://github.com/lmmzzh/shipguard/blob/main/examples/sub-01.zh-CN.md)和 [iOS 验证矩阵](https://github.com/lmmzzh/ios-ai-collaboration-skills/blob/main/examples/sub-01.zh-CN.md)。
