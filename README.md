# opencode-agent-project

一个 OpenCode V2 自定义 agent 配置项目：用 Markdown 定义 agent、斜杠命令和 skill，用 TypeScript 做校验和脚手架。

## 快速开始

```sh
cd ~/opencode-agent-project
nvm use            # 需要 Node >= 20.11（本机 /usr/local/bin/node 是 14，务必切一下）
npm install
opencode           # 在项目目录里启动 OpenCode
```

默认进入 `architect` agent。可以直接试：

- `/plan-feature 给用户设置加导入导出` — 让 architect 写一份计划到 `plans/`
- `/review` — 后台启动只读 `reviewer` 审查当前 diff
- `/new-agent 一个专门检查 SQL 迁移的 agent` — 走 agent-authoring skill 新增 agent
- 直接说话：「用 reviewer 审查一下 README.md」

> 保存 `.opencode/` 下的文件后 OpenCode 会自动重载，不需要重启。

## 目录结构

```text
.
├── opencode.jsonc                    # 默认模型、default_agent、全局兜底权限
├── AGENTS.md                         # 给 agent 看的仓库约定
├── package.json / tsconfig.json
├── scripts/
│   ├── check.ts                      # 校验 agent/command/skill/config
│   ├── new-agent.ts                  # 生成新 agent 文件
│   └── lib/project.ts                # 共用解析与校验工具
└── .opencode/
    ├── agents/
    │   ├── architect.md              # primary：拆解需求、写计划、分派子 agent
    │   ├── reviewer.md               # subagent：只读审查 diff
    │   ├── doc-writer.md             # subagent：只改 docs/、README.md、AGENTS.md
    │   └── researcher.md             # subagent：调研并给出来源
    ├── commands/
    │   ├── plan-feature.md           # /plan-feature
    │   ├── review.md                 # /review（后台子会话）
    │   └── new-agent.md              # /new-agent
    └── skills/
        └── agent-authoring/
            ├── SKILL.md              # 新增/修改 agent 的流程与规范
            └── references/v2-agent-fields.md
```

## 内置 agent

| Agent | Mode | 模型 | 权限要点 |
| --- | --- | --- | --- |
| `architect` | primary | `opencode/deepseek-v4.1-flash-free` | 不能改源码；只能写 `docs/**`、`plans/**`；可启动子 agent |
| `reviewer` | subagent | 同上 | 只读；shell 只允许 `git diff/status/log/show` |
| `doc-writer` | subagent | 同上 | 只允许改 `docs/**`、`README.md`、`AGENTS.md` |
| `researcher` | subagent | 同上 | 只读，不能执行 shell |

权限规则是**有序列表，最后匹配的生效**，所以写法是「先全禁，再放行具体范围」：

```yaml
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: "docs/**"
    effect: allow
```

`opencode.jsonc` 里的 `permissions` 是全局兜底（`rm -rf *` 直接拒绝，`git push*` 需要确认，读 `.env*` / `*.pem` 需要确认），agent 自己的规则在其后追加。

## 工具脚本

```sh
npm run check        # 校验所有 frontmatter、权限规则、模型是否存在、命令引用的 agent 是否存在
npm run typecheck    # tsc --noEmit，检查 scripts/ 下的 TypeScript
npm run new-agent -- --list
npm run new-agent -- --id security-review --description "审查安全风险" --mode subagent
npm run new-agent -- --id api-designer --description "设计 API" --mode primary --write
```

`new-agent` 生成的 subagent 默认只读（`edit` 和 `shell` 全禁）；需要写文件时加 `--write`。`check` 有 error 时退出码为 1，适合放进 CI。

`check` 会拦住的典型问题：

- 使用了 V1 废弃字段：`tools`、`permission`、`prompt`、`temperature`、`top_p`、`maxSteps`、`disable`
- `mode` / `effect` 取值非法
- `model` 格式不对或不在 `opencode models` 输出里
- Markdown command 里误写 `template`
- command 的 `agent` 指向不存在的 agent
- `default_agent` 指向 subagent

## 常用改动

**换模型**：编辑 `opencode.jsonc` 的 `model`，以及各 agent 文件里的 `model`（`opencode models` 查看可用列表）。子 agent 不写 `model` 时继承父会话模型。

**新增 agent**：推荐 `/new-agent <描述>`，或 `npm run new-agent -- --id ... --description ...`，然后编辑正文写清职责、输出格式、禁止事项，最后 `npm run check`。

**新增命令**：在 `.opencode/commands/` 加 `<name>.md`，正文就是提示模板，可用 `$ARGUMENTS`、`$1`、`` !`命令` ``。

**新增 skill**：在 `.opencode/skills/<kebab-id>/SKILL.md` 写 frontmatter（`name`、`description`）和正文，配套文件放在同目录，正文里用相对路径引用。

## 参考

- OpenCode 文档：<https://opencode.ai/docs/>
- Agents：<https://opencode.ai/docs/agents>
- Commands：<https://opencode.ai/docs/commands>
- Skills：<https://opencode.ai/docs/skills>
- 本仓库字段速查：`.opencode/skills/agent-authoring/references/v2-agent-fields.md`
