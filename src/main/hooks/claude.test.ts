import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { installClaudeHooks } from "./claude.js";

describe("installClaudeHooks", () => {
  it("preserves user hooks and appends mypet hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const settingsPath = join(root, ".claude", "settings.json");
    await mkdir(join(root, ".claude"), { recursive: true });
    await writeFile(
      settingsPath,
      JSON.stringify({
        hooks: {
          PreToolUse: [
            {
              matcher: "Bash",
              hooks: [{ type: "command", command: "echo user hook" }]
            }
          ]
        }
      })
    );

    await installClaudeHooks(settingsPath, "/tmp/desktop-pet-hook");

    const settings = JSON.parse(await readFile(settingsPath, "utf8"));
    expect(settings.hooks.PreToolUse).toHaveLength(2);
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toBe("echo user hook");
    expect(settings.hooks.PreToolUse[1].hooks[0].command).toContain("mypet-managed-hook");
    expect(settings.hooks.UserPromptSubmit[0].hooks[0].command).toContain("--event user.prompt");
    expect(settings.hooks.Stop[0].hooks[0].command).toContain("--event session.end --duration 1500");
  });

  it("updates existing mypet hook without duplication", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const settingsPath = join(root, ".claude", "settings.json");

    await installClaudeHooks(settingsPath, "/old/hook");
    await installClaudeHooks(settingsPath, "/new/hook");

    const settings = JSON.parse(await readFile(settingsPath, "utf8"));
    const preTool = settings.hooks.PreToolUse;

    expect(preTool).toHaveLength(1);
    expect(preTool[0].hooks[0].command).toContain("\"/new/hook\"");
  });
});
