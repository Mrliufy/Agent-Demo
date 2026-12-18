# OpenCode V2 agent 字段速查

## Agent 字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 仅 Markdown 文件；显式指定 agent ID，覆盖路径推导 |
| `description` | string | 用途说明；子 agent 必填，父 agent 据此选择 |
| `mode` | `primary` \| `subagent` \| `all` | 新建自定义 agent 默认 `primary` |
| `model` | `provider/model[#variant]` | 子 agent 未配置时继承父会话模型 |
| `system` | string | 仅 JSONC 使用；Markdown 用正文 |
| `permissions` | rule[] | `{ action, resource, effect }`，最后匹配生效 |
| `steps` | positive int | 最大模型步数，最后一步要求用文本总结 |
| `hidden` | bool | 从列表和子 agent 目录中隐藏（非安全边界） |
| `color` | `#rrggbb` | UI 颜色 |
| `disabled` | bool | 在该配置层级移除内置或自定义 agent |
| `request` | object | 每 agent 的 header/body 覆盖；V2 尚未随请求发送 |

## Command 字段

| 字段 | 说明 |
| --- | --- |
| 正文 | 提示模板（Markdown） |
| `template` | 仅 JSONC，Markdown 不写 |
| `description` | 命令列表里显示 |
| `agent` | 运行时切换到的 agent |
| `model` | 覆盖模型，优先级最高 |
| `subagent` | `true` 后台子会话，`false` 强制当前会话 |
| `subtask` | 已废弃，`subagent` 优先 |

占位符：`$ARGUMENTS` 全量参数，`$1`/`$2` 位置参数。Shell 注入：`` !`cmd` ``（在权限流程之外执行，只放可信命令）。

## 目录与 ID

```text
.opencode/agents/team/reviewer.md   →  ID: team/reviewer
.opencode/commands/team/review.md   →  /team/review
.opencode/skills/agent-authoring/SKILL.md  →  skill ID: agent-authoring
```

## 权限 action

`shell`、`edit`、`read`、`glob`、`grep`、`webfetch`、`websearch`、`skill`、`subagent`、`external_directory`。

`effect` 只能是 `allow`、`ask`、`deny`。
