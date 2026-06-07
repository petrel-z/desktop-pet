import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCodexHooksEnabled, installCodexHooks } from "./codex.js";

describe("installCodexHooks", () => {
  it("preserves user hooks and appends mypet hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const hooksPath = join(root, ".codex", "hooks.json");
    await mkdir(join(root, ".codex"), { recursive: true });
    await writeFile(
      hooksPath,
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

    await installCodexHooks(hooksPath, "/tmp/desktop-pet-hook");

    const config = JSON.parse(await readFile(hooksPath, "utf8"));
    expect(config.hooks.PreToolUse).toHaveLength(2);
    expect(config.hooks.PreToolUse[0].hooks[0].command).toBe("echo user hook");
    expect(config.hooks.PreToolUse[1].hooks[0].command).toContain("mypet-managed-hook");
    expect(config.hooks.PermissionRequest[0].hooks[0].command).toContain("--event session.waiting");
    expect(config.hooks.UserPromptSubmit[0].hooks[0].command).toContain("--event user.prompt");
    expect(config.hooks.Stop[0].hooks[0].command).toContain("--event session.end --duration 1500");
  });

  it("updates mypet hooks without duplication", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const hooksPath = join(root, ".codex", "hooks.json");

    await installCodexHooks(hooksPath, "/old/hook");
    await installCodexHooks(hooksPath, "/new/hook");

    const config = JSON.parse(await readFile(hooksPath, "utf8"));
    expect(config.hooks.Stop).toHaveLength(1);
    expect(config.hooks.Stop[0].hooks[0].command).toContain("\"/new/hook\"");
  });

  it("removes only mypet handlers from mixed user groups", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const hooksPath = join(root, ".codex", "hooks.json");
    await mkdir(join(root, ".codex"), { recursive: true });
    await writeFile(
      hooksPath,
      JSON.stringify({
        hooks: {
          Stop: [
            {
              matcher: "*",
              hooks: [
                { type: "command", command: "echo user hook" },
                { type: "command", command: "\"/old/hook\" --marker mypet-managed-hook" }
              ]
            }
          ]
        }
      })
    );

    await installCodexHooks(hooksPath, "/new/hook");

    const config = JSON.parse(await readFile(hooksPath, "utf8"));
    expect(config.hooks.Stop).toHaveLength(2);
    expect(config.hooks.Stop[0].hooks).toHaveLength(1);
    expect(config.hooks.Stop[0].hooks[0].command).toBe("echo user hook");
    expect(config.hooks.Stop[1].hooks[0].command).toContain("\"/new/hook\"");
  });
});

describe("checkCodexHooksEnabled", () => {
  it("returns false when hooks are explicitly disabled", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");
    await writeFile(configPath, "[features]\nhooks = false\n");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(false);
  });

  it("returns false when deprecated codex_hooks is explicitly disabled", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");
    await writeFile(configPath, "[features]\ncodex_hooks = false\n");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(false);
  });

  it("returns true when config file does not disable hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");
    await writeFile(configPath, "[features]\nhooks = true\n");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(true);
  });

  it("returns true when config file is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(true);
  });
});
