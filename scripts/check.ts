/**
 * 校验 .opencode/ 下的 agent、command、skill 以及 opencode.jsonc。
 *
 * 用法：npm run check
 * 退出码：有 error 时为 1，只有 warn 时为 0。
 */
import path from "node:path";
import {
  AGENT_MODES,
  BUILTIN_AGENTS,
  DEPRECATED_AGENT_FIELDS,
  EFFECTS,
  PERMISSION_ACTIONS,
  ROOT,
  availableModels,
  isPermissionRule,
  issue,
  loadConfig,
  modelId,
  readMarkdown,
  rel,
  walkMarkdown,
  type Issue,
  type ParsedFile,
} from "./lib/project.ts";

const issues: Issue[] = [];
const models = availableModels();
const agentModes = new Map<string, string>();
const agentIds = new Set<string>(BUILTIN_AGENTS);

if (!models) {
  issues.push(
    issue("warn", ".", "无法执行 `opencode models`，已跳过模型存在性校验（opencode 不在 PATH？）"),
  );
}

function error(file: string, message: string): void {
  issues.push(issue("error", file, message));
}

function warn(file: string, message: string): void {
  issues.push(issue("warn", file, message));
}

function checkModel(value: unknown, file: string, where: string): void {
  if (value === undefined) return;
  if (typeof value !== "string" || value.trim() === "") {
    error(file, `${where} 需要是 "provider/model" 或 "provider/model#variant" 字符串`);
    return;
  }
  const id = modelId(value);
  if (!id) {
    error(file, `${where} 格式不对：${JSON.stringify(value)}，应为 provider/model[#variant]`);
    return;
  }
  if (models && !models.has(id)) {
    error(file, `${where} 指向的模型 ${id} 不在 \`opencode models\` 输出中`);
  }
}

function checkPermissions(value: unknown, file: string, where: string): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    error(file, `${where} 必须是规则数组 [{ action, resource, effect }]`);
    return;
  }

  value.forEach((rule, index) => {
    const label = `${where} 第 ${index + 1} 条规则`;
    if (!isPermissionRule(rule)) {
      error(file, `${label}需要 action、resource、effect 三个字符串字段`);
      return;
    }
    if (!(EFFECTS as readonly string[]).includes(rule.effect)) {
      error(file, `${label}的 effect 只能是 allow / ask / deny，实际是 ${rule.effect}`);
    }
    if (rule.action !== "*" && !(PERMISSION_ACTIONS as readonly string[]).includes(rule.action)) {
      warn(file, `${label}使用了未在文档中列出的 action：${rule.action}`);
    }
  });
}

function checkAgentFields(data: ParsedFile["data"], file: string, where: string): void {
  for (const field of DEPRECATED_AGENT_FIELDS) {
    if (field in data) {
      error(file, `${where} 使用了 V1 废弃字段 ${field}，请改用 permissions / system 等 V2 字段`);
    }
  }

  if ("mode" in data && !(AGENT_MODES as readonly unknown[]).includes(data.mode)) {
    error(file, `${where} 的 mode 只能是 primary / subagent / all，实际是 ${String(data.mode)}`);
  }

  if ("steps" in data) {
    const steps = data.steps;
    if (typeof steps !== "number" || !Number.isInteger(steps) || steps <= 0) {
      error(file, `${where} 的 steps 需要是正整数`);
    }
  }

  for (const field of ["hidden", "disabled"]) {
    if (field in data && typeof data[field] !== "boolean") {
      error(file, `${where} 的 ${field} 需要是布尔值`);
    }
  }

  if ("color" in data && !/^#[0-9a-fA-F]{6}$/.test(String(data.color))) {
    error(file, `${where} 的 color 需要是六位十六进制，例如 "#7c9cff"`);
  }

  checkModel(data.model, file, `${where} 的 model`);
  checkPermissions(data.permissions, file, where);
}

async function checkAgents(): Promise<void> {
  const dir = path.join(ROOT, ".opencode", "agents");
  const files = await walkMarkdown(dir);
  const seen = new Map<string, string>();

  for (const file of files) {
    let parsed: ParsedFile;
    try {
      parsed = await readMarkdown(file);
    } catch (caught) {
      error(rel(file), `frontmatter 解析失败：${(caught as Error).message}`);
      continue;
    }

    const { data, body } = parsed;
    const fileRel = parsed.rel;
    const id =
      typeof data.name === "string" && data.name.trim() !== ""
        ? data.name.trim()
        : path.relative(dir, file).replace(/\.md$/, "").split(path.sep).join("/");

    if (seen.has(id)) {
      error(fileRel, `agent ID "${id}" 与 ${seen.get(id)} 重复`);
    }
    seen.set(id, fileRel);
    agentIds.add(id);

    const mode = typeof data.mode === "string" ? data.mode : "primary";
    agentModes.set(id, mode);

    if (typeof data.description !== "string" || data.description.trim() === "") {
      error(fileRel, "缺少 description；子 agent 依赖它让父 agent 判断何时使用");
    }
    if (body === "") {
      warn(fileRel, "系统提示正文为空");
    }

    checkAgentFields(data, fileRel, `agent "${id}"`);

    if (id.includes("/") && typeof data.name === "string") {
      warn(fileRel, `显式 name 会覆盖路径推导的 ID，当前 ID 为 "${id}"`);
    }
  }
}

async function checkCommands(): Promise<void> {
  const dir = path.join(ROOT, ".opencode", "commands");
  const files = await walkMarkdown(dir);

  for (const file of files) {
    let parsed: ParsedFile;
    try {
      parsed = await readMarkdown(file);
    } catch (caught) {
      error(rel(file), `frontmatter 解析失败：${(caught as Error).message}`);
      continue;
    }

    const { data, body } = parsed;
    const fileRel = parsed.rel;
    const name = path.relative(dir, file).replace(/\.md$/, "").split(path.sep).join("/");

    if ("template" in data) {
      error(fileRel, `Markdown command 用正文作为 template，不要在 frontmatter 里写 template`);
    }
    if (body === "") {
      error(fileRel, `command "/${name}" 的正文为空，没有可提交的提示词`);
    }

    if ("agent" in data) {
      if (typeof data.agent !== "string") {
        error(fileRel, "agent 需要是 agent ID 字符串");
      } else if (!agentIds.has(data.agent)) {
        error(fileRel, `agent "${data.agent}" 不存在（可用：${[...agentIds].sort().join(", ")}）`);
      }
    }

    if ("subagent" in data && typeof data.subagent !== "boolean") {
      error(fileRel, "subagent 需要是布尔值");
    }
    if ("subtask" in data) {
      warn(fileRel, "subtask 已废弃，请改用 subagent");
    }

    checkModel(data.model, fileRel, `command "/${name}" 的 model`);
  }
}

async function checkSkills(): Promise<void> {
  const dir = path.join(ROOT, ".opencode", "skills");
  const files = await walkMarkdown(dir);
  const skillFiles = files.filter(
    (file) => path.basename(file) === "SKILL.md" || path.dirname(file) === dir,
  );

  for (const file of skillFiles) {
    let parsed: ParsedFile;
    try {
      parsed = await readMarkdown(file);
    } catch (caught) {
      error(rel(file), `frontmatter 解析失败：${(caught as Error).message}`);
      continue;
    }

    const { data, body } = parsed;
    const fileRel = parsed.rel;
    const id =
      path.basename(file) === "SKILL.md"
        ? path.basename(path.dirname(file))
        : path.basename(file, ".md");

    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
      warn(fileRel, `skill ID "${id}" 建议使用小写 kebab-case`);
    }
    if (typeof data.description !== "string" || data.description.trim() === "") {
      warn(fileRel, "缺少 description，模型不会自动发现这个 skill");
    }
    if (body === "") {
      error(fileRel, "SKILL.md 正文为空");
    }
    if ("disable-model-invocation" in data && typeof data["disable-model-invocation"] !== "boolean") {
      error(fileRel, "disable-model-invocation 需要是布尔值");
    }
  }
}

async function checkConfig(): Promise<void> {
  const config = await loadConfig();
  if (!config) {
    warn(".", "没有找到 opencode.jsonc / opencode.json");
    return;
  }

  const file = rel(config.file);
  const data = config.data;

  if (!("$schema" in data)) {
    warn(file, "建议加上 $schema 以获得编辑器补全和校验");
  }

  checkModel(data.model, file, "顶层 model");
  checkPermissions(data.permissions, file, "顶层 permissions");

  const agents = data.agents;
  if (agents !== undefined) {
    if (typeof agents !== "object" || agents === null || Array.isArray(agents)) {
      error(file, "agents 需要是对象：{ \"<id>\": { ... } }");
    } else {
      for (const [id, value] of Object.entries(agents as Record<string, unknown>)) {
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
          error(file, `agents.${id} 需要是对象`);
          continue;
        }
        checkAgentFields(value as ParsedFile["data"], file, `agents.${id}`);
      }
    }
  }

  if (typeof data.default_agent === "string") {
    if (!agentIds.has(data.default_agent)) {
      error(file, `default_agent "${data.default_agent}" 不存在`);
    } else if (agentModes.get(data.default_agent) === "subagent") {
      error(file, `default_agent "${data.default_agent}" 是 subagent，不能作为主 agent`);
    }
  } else if (data.default_agent !== undefined) {
    error(file, "default_agent 需要是字符串");
  }
}

function report(): number {
  const errors = issues.filter((item) => item.level === "error");
  const warnings = issues.filter((item) => item.level === "warn");
  const sorted = [...errors, ...warnings].sort((a, b) => a.file.localeCompare(b.file));

  for (const item of sorted) {
    const label = item.level === "error" ? "error" : "warn ";
    console.log(`${label} ${item.file}\n      ${item.message}`);
  }

  if (sorted.length > 0) console.log("");

  const agents = [...agentModes.keys()].filter((id) => !BUILTIN_AGENTS.includes(id as never));
  console.log(
    `检查完成：${agents.length} 个自定义 agent，${issues.length} 个问题（${errors.length} error / ${warnings.length} warn）`,
  );

  return errors.length > 0 ? 1 : 0;
}

await checkAgents();
await checkCommands();
await checkSkills();
await checkConfig();
process.exitCode = report();
