# PatchTrail

[English](README.md) · [v0.6.0](https://github.com/lmmzzh/patchtrail/releases/tag/v0.6.0) · [运行 SUB-01](examples/sub-01/README.zh-CN.md) · [配合代理使用](docs/ai-usage.zh-CN.md) · [Git 钩子与 JSON](docs/integrations.zh-CN.md)

**多改了哪个文件？** 用本地命令行检查 iOS 或 Flutter 项目变更。区分已有修改与本轮增量，核对实际暂存的内容，把交接绑定到已检查的文件。

[![只允许修改 View.swift，PatchTrail 标出需要复核的 Eligibility.swift。](assets/patchtrail-zh.gif)](examples/sub-01/README.zh-CN.md)

## 看一次范围内修改和一次越界修改

在本仓库根目录运行，需 Git 和 Node.js 18 以上版本。示例新建独立的临时仓库，退出时自动清理。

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

[对比实际报告](examples/sub-01/README.zh-CN.md) · [过期交接如何被发现](docs/task-evidence.zh-CN.md)

## 使用这一版

GitHub **0.6.0** 同时提供 `zmg` 和 `patchtrail`。[npm 0.4.2](https://www.npmjs.com/package/patchtrail/v/0.4.2) 仍为旧行为的 `zmg` 入口。这次 GitHub 发布不包含 npm 更新。

在 macOS 或 Linux 的可信源码目录里安装到临时前缀，也能直接运行 `node bin/zmg.js --help`。无需运行时依赖。

```bash
prefix="$(mktemp -d)"
npm install --offline --ignore-scripts --no-audit --no-fund --prefix "$prefix" .
export PATH="$prefix/node_modules/.bin:$PATH"
zmg --version
patchtrail --version
```

使用 GitHub Release 附件时，先把 `patchtrail-0.6.0.tgz` 和 `SHA256SUMS` 下载到同一空目录。在该目录运行 `shasum -a 256 -c SHA256SUMS`，校验后把上面安装命令最后的 `.` 换成 `./patchtrail-0.6.0.tgz`。

从源码安装时保留检出目录，两个入口均应输出 `0.6.0`。**修改前先切换到目标项目根目录**。

```bash
zmg init --lang zh
zmg task start --goal "更新订阅页按钮文案" --allow Demo/Paywall/View.swift --deny Demo/Billing
# 执行已获准的修改，然后审阅报告。
zmg check --mode task --strict --lang zh
zmg handoff
zmg task close
```

`--allow` 与 `--deny` 可多次传入文件或目录前缀，禁止项优先。路径无法证明行为保持不变，仍须审阅差异。无需任务名时可依次运行 `zmg start`、修改文件、`zmg check`、`zmg handoff`。

## 选择检查方式

| 命令 | 核对内容 |
| --- | --- |
| `zmg check` 或 `--mode task` | 任务或独立会话开始时到当前的净变化，保留期间已提交的增量。 |
| `zmg check --mode worktree` | 项目当前内容相对 HEAD 的变化，含符合条件的未跟踪文件。需要 Git。 |
| `zmg check --mode staged --strict` | Git 索引相对 HEAD 的变化。部分暂存直接读取索引内容，适用于项目根目录提交钩子。 |

只有当前完整有效的任务检查才能用于交接。后续修改、规则变化、检查编号不符或证据缺失会阻止关闭。暂存区和工作区检查不能代替任务证据。`zmg status`、`zmg report` 仅展示历史。允许交接未决风险，编译、设备、权限和购买恢复需另行核实。

使用 `--json` 输出机器可读结果，`--lang en` 或 `--lang zh` 指定报告语言，默认中文。设置 `PATCHTRAIL_LANG=en` 可切换英文会话。严格模式遇到中高风险或不完整证据返回 1。用法、状态和命令错误返回 2。普通模式返回 0 时也要读取 `complete` 与 `pass`。

## 配置与升级

检查 `init` 生成的 `.patchtrail/rules.yml`。`**/` 匹配零层或多层目录。每个工作目录对应一个项目。基线、任务状态、报告和交接留在本地。分享前复核文件名、任务目标和风险描述。

升级前备份 `.patchtrail/`。[迁移与恢复指南](docs/integrations.zh-CN.md)说明旧任务、缺失基线、钩子与回退。[变更记录](CHANGELOG.md) · [MIT 许可](LICENSE)

如需工作流参考，可以选用 [ShipGuard](https://github.com/lmmzzh/shipguard)、[Workflow Kit](https://github.com/lmmzzh/codex-workflow-kit) 或 [iOS Skills](https://github.com/lmmzzh/ios-ai-collaboration-skills)。PatchTrail 可单独使用。
