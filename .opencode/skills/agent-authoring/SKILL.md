---
name: Agent Authoring
description: 在 OpenCode V2 里新增或修改 agent、command、skill 时的字段规范、权限写法和校验流程
---

# Agent Authoring

在为本项目新增或修改 agent / command / skill 时按本流程执行。

## 1. 先判断该用哪种扩展

| 需求 | 用 |
| --- | --- |
| 一个新的「助手角色」（不同的系统提示、模型、权限） | agent：`.opencode/agents/<id>.md` |
| 一段固定流程的提示模板（`/xxx` 触发） | command：`.opencode/commands/<id>.md` |
| 可复用的多步操作方法（模型按需加载） | skill：`.opencode/skills/<id>/SKILL.md` |
| 工具调用层面的拦截/改写 | plugin（TS），本项目暂未启用 |

## 2. Agent 文件结构

```md
---
description: 一句话说明何时该用这个 agent（子 agent 必填）
mode: subagent        # primary | subagent | all
model: opencode/deepseek-v4.1-flash-free
color: "#7c9cff"      # 可选，六位十六进制
steps: 20             # 可选，最大模型步数
permissions:          # 有序规则，最后匹配的生效
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: "docs/**"
    effect: allow
---

系统提示正文（会替换该 agent 的 provider 基础提示）。
```

字段细节见 `references/v2-agent-fields.md`。

## 3. 权限写法

- 顺序：**先宽后窄**，最后一条匹配的规则生效。所以「全禁 + 白名单」要写成 `deny *` 在前，`allow 具体资源` 在后。
- 常用 action：`shell`、`edit`、`read`、`glob`、`grep`、`webfetch`、`websearch`、`skill`、`subagent`、`external_directory`。
- `shell` 的 resource 是**原始命令文本**，不展开 `~` 和 `$HOME`，用通配符匹配，例如 `"git diff*"`。
- `read` / `edit` / `external_directory` 的 resource 是路径，支持 `~`、`$HOME` 和 glob。
- 子 agent 能做什么由它自己的 `permissions` 决定；父 agent 能否启动它由父的 `subagent` 规则决定。
- `hidden: true` 只影响可见性，不是安全边界。

## 4. 新增 agent 的检查清单

1. `description` 能让人（和模型）判断「什么时候该用它」。
2. `mode` 选对：只在子会话里跑的就用 `subagent`。
3. 不写 V1 废弃字段：`tools`、`permission`、`prompt`、`temperature`、`top_p`、`maxSteps`、`disable`。
4. 模型写成 `provider/model`，变体用 `provider/model#variant`，且 `opencode models` 里存在。
5. 权限遵循最小可用；写文件的 agent 把可写范围限制到具体目录。
6. 正文写清：职责、工作方式、输出格式、禁止事项。

## 5. 校验

```sh
npm run check        # 校验所有 agent/command/skill 的 frontmatter
npm run typecheck    # 校验 scripts/ 下的 TypeScript
npm run new-agent -- --id <id> --mode subagent --description "..."
```

`npm run check` 会检查：必填字段、mode/effect 取值、V1 废弃字段、模型是否存在、权限 action 是否合法、command 的 `agent` 是否真实存在、skill 的 id 格式。

## 6. 改完怎么验证

1. 保存文件后 OpenCode 会自动重载，不需要重启。
2. 用 `/agents` 或直接 `@<id>` 确认 agent 出现。
3. 子 agent 用一句话触发验证，例如「用 reviewer 审查一下当前改动」。
4. 权限不确定时，故意让 agent 越界一次，确认被 `deny` 或被要求确认。
