# 本仓库的 agent 约定

这个仓库本身就是一个 OpenCode 配置项目，改动集中在 `.opencode/`。

## 目录职责

```text
.opencode/agents/      agent 定义（系统提示 + 模型 + 权限）
.opencode/commands/    斜杠命令（提示词模板）
.opencode/skills/      按需加载的操作手册
scripts/               TypeScript 校验和脚手架
opencode.jsonc         默认模型、默认 agent、全局兜底权限
```

## 改动规则

- 新增或修改 agent 前，先读 `.opencode/skills/agent-authoring/SKILL.md`。
- 只使用 V2 字段。禁止出现 `tools`、`permission`、`prompt`、`temperature`、`top_p`、`maxSteps`、`disable`。
- 权限遵循最小可用：先写宽规则，再写例外，最后匹配的规则生效。
- 可写文件的 agent 必须把 `edit` 限制到具体目录（如 `docs/**`），不要直接放开 `*`。
- 子 agent 必须有 `description`，写清「什么时候用它」。

## 验证

```sh
npm run check      # frontmatter、权限、模型、命令引用
npm run typecheck  # scripts/ 的 TypeScript
```

提交前两条都要通过。`check` 有 error 时退出码为 1。
