/**
 * 生成一个新的 agent Markdown 文件。
 *
 * 用法：
 *   npm run new-agent -- --list
 *   npm run new-agent -- --id security-review --description "审查安全风险" --mode subagent
 *   npm run new-agent -- --id api-designer --description "设计 API" --mode primary --write
 */
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, loadConfig, readMarkdown, rel, walkMarkdown } from "./lib/project.ts";

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;
const AGENTS_DIR = path.join(ROOT, ".opencode", "agents");

function readFlag(args: string[], name: string): string | undefined {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) {
    fail(`--${name} 需要一个值`);
  }
  return value;
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

function fail(message: string): never {
  console.error(`错误：${message}`);
  console.error("运行 `npm run new-agent -- --help` 查看用法。");
  process.exit(1);
}

function usage(): void {
  console.log(`用法：
  npm run new-agent -- --list
  npm run new-agent -- --id <id> --description "<用途>" [选项]

选项：
  --id <id>            必填，agent ID，小写 kebab-case，可用 / 分组，如 team/reviewer
  --description <文本> 必填，一句话说明何时使用
  --mode <mode>        primary | subagent | all，默认 subagent
  --model <模型>       默认取 opencode.jsonc 的 model
  --write              给 subagent 放开 edit 和 shell 权限（默认只读）
  --color <#rrggbb>    UI 颜色
  --force              覆盖已存在的文件
  --list               列出当前所有 agent`);
}

async function listAgents(): Promise<void> {
  const files = await walkMarkdown(AGENTS_DIR);
  if (files.length === 0) {
    console.log("还没有自定义 agent。");
    return;
  }
  for (const file of files) {
    try {
      const { data } = await readMarkdown(file);
      const id = path.relative(AGENTS_DIR, file).replace(/\.md$/, "").split(path.sep).join("/");
      const mode = typeof data.mode === "string" ? data.mode : "primary";
      const description = typeof data.description === "string" ? data.description : "(无 description)";
      console.log(`${id.padEnd(24)} ${mode.padEnd(9)} ${description}`);
    } catch (caught) {
      console.error(`${rel(file)}  解析失败：${(caught as Error).message}`);
    }
  }
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

function permissionsBlock(mode: string, write: boolean): string[] {
  if (mode === "primary" || write) {
    return [];
  }
  return [
    "permissions:",
    '  - action: edit',
    '    resource: "*"',
    "    effect: deny",
    '  - action: shell',
    '    resource: "*"',
    "    effect: deny",
  ];
}

function bodyFor(id: string, mode: string): string {
  const role = mode === "subagent" ? "子 agent" : "主 agent";
  return `你是 ${id}，一个${role}。

## 职责

- 待补充：这个 agent 负责什么、不负责什么。

## 工作方式

1. 先读相关代码和文档，确认现状再动手。
2. 每次改动说明「改了什么、为什么、怎么验证」。

## 输出格式

- 结论先行，再给证据（\`文件:行号\` 或命令输出）。

## 约束

- 不修改职责范围外的文件。
- 不确定的内容标注「待确认」，不要编造。
`;
}

const args = process.argv.slice(2);

if (hasFlag(args, "help") || hasFlag(args, "h")) {
  usage();
  process.exit(0);
}

if (hasFlag(args, "list")) {
  await listAgents();
  process.exit(0);
}

const id = readFlag(args, "id");
const description = readFlag(args, "description");
if (!id) fail("缺少 --id");
if (!description) fail("缺少 --description");
if (!ID_PATTERN.test(id)) fail(`--id "${id}" 不合法，只能用小写字母、数字、- 和 /`);

const mode = readFlag(args, "mode") ?? "subagent";
if (!["primary", "subagent", "all"].includes(mode)) {
  fail(`--mode 只能是 primary / subagent / all，实际是 ${mode}`);
}

const config = await loadConfig();
const configuredModel = typeof config?.data.model === "string" ? config.data.model : undefined;
const model = readFlag(args, "model") ?? configuredModel ?? "opencode/deepseek-v4.1-flash-free";

if (!/^[\w.-]+\/[\w.:-]+(#[A-Za-z0-9._-]+)?$/.test(model)) {
  fail(`--model "${model}" 格式不对，应为 provider/model[#variant]`);
}

const color = readFlag(args, "color") ?? "#8ab4f8";
if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail("--color 需要是六位十六进制，例如 #8ab4f8");

const target = path.join(AGENTS_DIR, `${id}.md`);
const force = hasFlag(args, "force");

const exists = await access(target).then(
  () => true,
  () => false,
);
if (exists && !force) {
  fail(`${rel(target)} 已存在，加 --force 覆盖`);
}

const frontmatter = [
  "---",
  `description: ${yamlString(description)}`,
  `mode: ${mode}`,
  `model: ${model}`,
  `color: ${yamlString(color)}`,
  ...permissionsBlock(mode, hasFlag(args, "write")),
  "---",
].join("\n");

await mkdir(path.dirname(target), { recursive: true });
await writeFile(target, `${frontmatter}\n\n${bodyFor(id, mode)}`, "utf8");

console.log(`已创建 ${rel(target)}`);
console.log("");
console.log("下一步：");
console.log("  1. 编辑正文，写清职责、输出格式和禁止事项");
console.log("  2. npm run check");
console.log(`  3. 在 OpenCode 里用 @${id}，或让主 agent 通过 subagent 工具调用它`);
