import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MyPetEvent } from "../../shared/protocol.js";
import { buildHookCommand, MYPET_MARKER } from "./commands.js";

type ClaudeSettings = {
  hooks?: Record<string, ClaudeMatcherGroup[]>;
  [key: string]: unknown;
};

type ClaudeMatcherGroup = {
  matcher?: string;
  hooks?: Array<{ type: "command"; command: string }>;
  [key: string]: unknown;
};

const SESSION_END_DURATION_MS = 1500;

const CLAUDE_ENTRIES: Array<{ event: string; kind: MyPetEvent; duration?: number }> = [
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "Notification", kind: "session.waiting" },
  { event: "Stop", kind: "session.end", duration: SESSION_END_DURATION_MS }
];

export async function installClaudeHooks(settingsPath: string, cliPath: string): Promise<void> {
  const settings = await readJson<ClaudeSettings>(settingsPath, { hooks: {} });
  settings.hooks ??= {};

  for (const entry of CLAUDE_ENTRIES) {
    const existing = settings.hooks[entry.event] ?? [];
    const preserved = existing.filter((group) => !groupContainsMarker(group));
    preserved.push({
      matcher: "*",
      hooks: [
        {
          type: "command",
          command: buildHookCommand(cliPath, "claude-code", entry.kind, entry.duration)
        }
      ]
    });
    settings.hooks[entry.event] = preserved;
  }

  await writeJsonAtomic(settingsPath, settings);
}

function groupContainsMarker(group: ClaudeMatcherGroup): boolean {
  return (group.hooks ?? []).some((hook) => hook.command.includes(MYPET_MARKER));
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
