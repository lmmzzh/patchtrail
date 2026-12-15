# Git、JSON 与恢复

[English](integrations.md) · [首页](../README.zh-CN.md) · [检查依据](task-evidence.zh-CN.md)

## 选择模式

```bash
zmg check --mode staged --strict --json --lang zh
zmg check --mode worktree --json
zmg check --mode task --json
```

先在项目根运行 `zmg init`。上面只有第三条需要活动任务或独立基线。首次提交前暂存模式与空树比较。检测到 Git 仓库但命令不可用、索引损坏或发生合并冲突时停止。普通目录支持任务基线和任务检查，修改前先建立基线。

在项目根目录使用 [pre-commit 示例](../examples/git-hooks/pre-commit)，需要 0.6.0 或更高版本。先检查现有钩子及 `core.hooksPath`。合并到自己的钩子，或先在测试目录试用并保留可执行位。不要覆盖团队钩子。共用 Git 时逐个选择项目，另查整个仓库，包括未跟踪文件。单个子项目的检查无法覆盖相邻应用。

## 读取结果

| 退出码 | 含义 |
| --- | --- |
| 0 | 已生成检查。普通模式还需读取 `complete`、`gaps`、`pass` 和 `severity`。 |
| 1 | 严格模式发现覆盖不足或中高风险。仍可读取 JSON。 |
| 2 | 输入、状态、Git 或读写错误。查看标准错误。禁止拿上次报告替代。 |

扫描完成时 `--json` 向标准输出写入一个对象。第 1 版结构包含 `check_id`、`mode`、`task_id`、`baseline_id`、`rules_hash`、`rules_source`、`change_fingerprint`、`changed_files`、`possible_renames`、`pre_existing`、`overlap`、`outside_project_count`、`stats`、`risks` 和 `manual_verification`。低风险语法提示可与 `pass: true` 同时出现。业务验证另行处理。

## 调整规则

修改 `.patchtrail/rules.yml` 时沿用生成的两空格缩进、带引号的值和列表。仅支持该格式子集。完整路径段 `**` 匹配零层或多层目录，`*` 在一层内匹配。范围参数使用项目相对路径原文。新增和删除都检查路径，临时代码提示关注新增的行内容。文件与改动规模上限生效，旧字段 `max_function_lines` 保留备用。

Git 下遵循未跟踪文件的忽略规则。无 Git 时排除依赖、构建、编辑器和工具目录。普通二进制资源只记指纹。不支持的文件和超过 1 MiB 的变化文本可能留下缺口，需要人工复查。证据不足时无法生成任务交接。

## 升级与回退

1. 复核现有工作，私下保存 `.patchtrail/`、旧钩子和原命令。单独安装新版，核对两版入口。
2. 旧 Markdown 作为历史。旧独立会话重新运行 `zmg start`。0.4.2 活动任务没有基线编号时，**先检查先前改动**，再执行 `zmg start --replace-legacy`。新比较从迁移时刻开始，早先修改不计入新增量。
3. 运行 `zmg check`，核对后运行 `zmg handoff`。具名任务使用 `zmg task close` 关闭。写入中断时检查活动状态，在内容未变时重试同一操作。证据已变化则保留现场并复查。
4. 回退时在项目外保留新报告，切回原命令所在的 PATH，恢复与原版相配的备份和钩子。卸载临时安装时从 PATH 移除对应目录，仅处理该次安装。避免让旧版操作新版状态。

只分享复核后的片段。原始 JSON 和快照包含项目元数据、文件名、目标与摘要。Markdown 会遮盖部分常见凭据和主目录路径，检查前仍按私有材料处理。规则与本地忽略文件可能出现在 Git 差异里。
