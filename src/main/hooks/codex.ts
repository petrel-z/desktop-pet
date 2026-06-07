import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MyPetEvent } from "../../shared/protocol.js";
import { buildHookCommand, MYPET_MARKER } from "./commands.js";

type CodexHooksConfig = {
  hooks?: Record<string, CodexHookEntry[]>;
  [key: string]: unknown;
};

type CodexHookEntry = CodexMatcherGroup | CodexCommandHook;

type CodexMatcherGroup = {
  matcher?: string;
  hooks?: CodexCommandHook[];
  [key: string]: unknown;
};

type CodexCommandHook = {
  type?: string;
  command?: string;
  [key: string]: unknown;
};

const SESSION_END_DURATION_MS = 1500;

const CODEX_ENTRIES: Array<{ event: string; kind: MyPetEvent; duration?: number }> = [
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "PermissionRequest", kind: "session.waiting" },
  { event: "Stop", kind: "session.end", duration: SESSION_END_DURATION_MS }
];

export async function installCodexHooks(hooksPath: string, cliPath: string): Promise<void> {
  const config = await readJson<CodexHooksConfig>(hooksPath, { hooks: {} });
  config.hooks ??= {};

  for (const entry of CODEX_ENTRIES) {
    const existing = config.hooks[entry.event] ?? [];
    const preserved = existing.flatMap((hookEntry) => {
      const next = removeMypetHandlers(hookEntry);
      return next === undefined ? [] : [next];
    });

    preserved.push({
      matcher: "*",
      hooks: [
        {
          type: "command",
          command: buildHookCommand(cliPath, "codex", entry.kind, entry.duration)
        }
      ]
    });
    config.hooks[entry.event] = preserved;
  }

  await writeJsonAtomic(hooksPath, config);
}

export async function checkCodexHooksEnabled(configPath: string): Promise<boolean> {
  try {
    const text = await readFile(configPath, "utf8");
    return !featuresDisableHooks(text);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return true;
    }
    throw error;
  }
}

function removeMypetHandlers(entry: CodexHookEntry): CodexHookEntry | undefined {
  if (isCommandHook(entry)) {
    return entry.command.includes(MYPET_MARKER) ? undefined : entry;
  }

  if (!Array.isArray(entry.hooks)) {
    return entry;
  }

  const hooks = entry.hooks.filter((hook) => !hook.command?.includes(MYPET_MARKER));
  if (hooks.length === 0) {
    return undefined;
  }

  return { ...entry, hooks };
}

function isCommandHook(entry: CodexHookEntry): entry is CodexCommandHook & { command: string } {
  return typeof entry.command === "string";
}

function featuresDisableHooks(text: string): boolean {
  let inFeatures = false;

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      inFeatures = trimmed === "[features]";
      continue;
    }

    if (!inFeatures) {
      continue;
    }

    const withoutComment = trimmed.replace(/\s+#.*$/, "");
    if (/^(hooks|codex_hooks)\s*=\s*false\s*$/i.test(withoutComment)) {
      return true;
    }
  }

  return false;
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.mypet.tmp`;
  await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tempPath, path);
}
