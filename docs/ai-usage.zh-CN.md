# 配合编码代理

[English](ai-usage.md) · [安装](../README.zh-CN.md) · [案例](../examples/sub-01/README.zh-CN.md)

用户只要求分析时保持项目不变。这一阶段不要运行 `init`、`start`、`check` 或 `handoff`，这些命令会写入本地状态。先读已有指令、依据和不确定项。

## 获得实施授权后

> 确认目标项目根目录和既有修改。按需初始化 PatchTrail，改代码之前启动具名任务。只允许订阅视图，排除交易目录。保留无关工作。实施后检查本任务并审阅报告，归档前说明每项未决风险和证据缺口。

```bash
zmg init --lang zh
zmg task start --goal "更新订阅页按钮文案" --allow Demo/Paywall/View.swift --deny Demo/Billing
# 先完成获准修改，随后检查并审阅。
zmg check --mode task --strict --lang zh
zmg handoff
zmg task close
```

逐条执行并阅读结果。`zmg check --strict` 也可能标记本轮确实需要的敏感改动。评审时确认归属并记录剩余工作。工具不会自动暂存或恢复业务文件。

## 交接示例

- 已观察　演练中只改动一个视图，既有说明和相邻项目改动分别列示。
- 待确认　键盘下操作可达性、旧路由、购买、恢复与外部权益状态。
- 下一步　使用虚构账号测试远程选择的两条路径。

无法运行构建时保留证据缺口。报告过期时先检查新增差异，重跑 `zmg check` 并引用新的检查编号。下一位代理应在同一检出目录读取报告。私有文件名和标识留在本地。
