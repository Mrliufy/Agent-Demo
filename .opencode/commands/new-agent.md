---
description: 新增一个 agent（走 agent-authoring skill 的规范）
agent: architect
---

用 `agent-authoring` skill 新增一个 agent：$ARGUMENTS

流程：

1. 用一句话确认这个 agent 的职责边界和不该做的事。
2. 选择 `mode`（`primary` / `subagent` / `all`）并说明理由。
3. 按最小权限原则写 `permissions`（先写宽规则，再写例外，最后匹配生效）。
4. 生成 `.opencode/agents/<id>.md`，正文包含：职责、工作方式、输出格式、约束。
5. 运行 `npm run check` 校验，把结果贴出来。
