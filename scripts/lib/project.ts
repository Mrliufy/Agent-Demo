import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseJsonc } from "jsonc-parser";
import { parse as parseYaml } from "yaml";

export const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));

export const BUILTIN_AGENTS = ["build", "plan", "general", "explore"] as const;
export const AGENT_MODES = ["primary", "subagent", "all"] as const;
export const EFFECTS = ["allow", "ask", "deny"] as const;
export const PERMISSION_ACTIONS = [
  "shell",
  "edit",
  "read",
  "glob",
  "grep",
  "webfetch",
  "websearch",
  "skill",
  "subagent",
  "external_directory",
] as const;

/** V1 字段在 V2 里已废弃，出现在新文件里一律报错。 */
export const DEPRECATED_AGENT_FIELDS = [
  "tools",
  "permission",
  "prompt",
  "temperature",
  "top_p",
  "maxSteps",
  "disable",
] as const;

export type Level = "error" | "warn";
export type Issue = { level: Level; file: string; message: string };

export type PermissionRule = {
  action: string;
  resource: string;
  effect: string;
};

export type Frontmatter = Record<string, unknown>;

export type ParsedFile = {
  file: string;
  rel: string;
  data: Frontmatter;
  body: string;
};

export function rel(file: string): string {
  return path.relative(ROOT, file) || ".";
}

export function issue(level: Level, file: string, message: string): Issue {
  return { level, file, message };
}

/** 解析 Markdown 的 YAML frontmatter；没有 frontmatter 时返回空对象和原文。 */
export function parseFrontmatter(source: string): { data: Frontmatter; body: string } {
  const text = source.replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") {
    return { data: {}, body: text.trim() };
  }

  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (end === -1) {
    throw new Error("frontmatter 以 --- 开始但没有结束标记");
  }

  const yamlText = lines.slice(1, end).join("\n");
  const data = (parseYaml(yamlText) ?? {}) as Frontmatter;
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new Error("frontmatter 必须是键值映射");
  }

  return { data, body: lines.slice(end + 1).join("\n").trim() };
}

/** 递归收集目录下的 .md 文件，跳过隐藏目录和 node_modules。 */
export async function walkMarkdown(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkMarkdown(full)));
    } else if (entry.name.endsWith(".md")) {
      files.push(full);
    }
  }
  return files;
}

export async function readMarkdown(file: string): Promise<ParsedFile> {
  const source = await readFile(file, "utf8");
  const { data, body } = parseFrontmatter(source);
  return { file, rel: rel(file), data, body };
}

export type ProjectConfig = {
  file: string;
  data: Frontmatter;
};

/** 读取项目根目录的 opencode.jsonc（JSONC 允许注释和尾逗号）。 */
export async function loadConfig(): Promise<ProjectConfig | null> {
  for (const name of ["opencode.jsonc", "opencode.json"]) {
    const file = path.join(ROOT, name);
    try {
      const text = await readFile(file, "utf8");
      const errors: { error: number; offset: number; length: number }[] = [];
      const data = parseJsonc(text, errors, { allowTrailingComma: true });
      if (errors.length > 0) {
        throw new Error(`${name} 解析失败，第一个错误 offset=${errors[0]?.offset}`);
      }
      return { file, data: (data ?? {}) as Frontmatter };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
  }
  return null;
}

/** 通过 `opencode models` 获取可用模型；命令不可用时返回 null。 */
export function availableModels(): Set<string> | null {
  try {
    const output = execFileSync("opencode", ["models"], {
      encoding: "utf8",
      timeout: 20_000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const models = output
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    return models.length > 0 ? new Set(models) : null;
  } catch {
    return null;
  }
}

/** 校验 `provider/model[#variant]` 形式，返回去掉变体后的模型 ID。 */
export function modelId(value: string): string | null {
  const match = /^([\w.-]+\/[\w.:-]+)(#[A-Za-z0-9._-]+)?$/.exec(value.trim());
  return match ? (match[1] as string) : null;
}

export function isPermissionRule(value: unknown): value is PermissionRule {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const rule = value as Record<string, unknown>;
  return (
    typeof rule.action === "string" &&
    typeof rule.resource === "string" &&
    typeof rule.effect === "string"
  );
}
