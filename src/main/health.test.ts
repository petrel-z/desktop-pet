import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { runHealthCheck } from "./health.js";

describe("runHealthCheck", () => {
  it("reports token, port, cli, hooks, logs, and http status", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    await mkdir(paths.binDir, { recursive: true });
    await mkdir(paths.logsDir, { recursive: true });
    await mkdir(join(root, ".claude"), { recursive: true });
    await mkdir(join(root, ".codex"), { recursive: true });

    await writeFile(paths.tokenFile, "token");
    await writeFile(paths.portFile, "17891");
    await writeFile(paths.cliFile, "cli");
    await chmod(paths.cliFile, 0o755);
    await writeFile(
      join(root, ".claude", "settings.json"),
      JSON.stringify({
        hooks: {
          Stop: [
            {
              matcher: "*",
              hooks: [{ type: "command", command: "desktop-pet-hook --marker mypet-managed-hook" }]
            }
          ]
        }
      })
    );
    await writeFile(
      join(root, ".codex", "hooks.json"),
      JSON.stringify({
        hooks: {
          Stop: [
            {
              matcher: "*",
              hooks: [{ type: "command", command: "desktop-pet-hook --marker mypet-managed-hook" }]
            }
          ]
        }
      })
    );

    const result = await runHealthCheck({
      paths,
      claudeSettingsPath: join(root, ".claude", "settings.json"),
      codexHooksPath: join(root, ".codex", "hooks.json"),
      codexConfigPath: join(root, ".codex", "config.toml"),
      servicePort: 17891,
      checkHttp: async () => true
    });

    expect(result.ok).toBe(true);
    expect(result.items.find((item) => item.id === "token")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "port")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "cli")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "claude-hooks")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "codex-hooks")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "codex-config")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "logs")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "http")?.message).toContain("17891");
  });

  it("reports unhealthy when codex hooks are disabled or http is down", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    await mkdir(paths.binDir, { recursive: true });
    await mkdir(paths.logsDir, { recursive: true });
    await mkdir(join(root, ".claude"), { recursive: true });
    await mkdir(join(root, ".codex"), { recursive: true });

    await writeFile(paths.tokenFile, "token");
    await writeFile(paths.portFile, "17891");
    await writeFile(paths.cliFile, "cli");
    await chmod(paths.cliFile, 0o755);
    await writeFile(join(root, ".claude", "settings.json"), "mypet-managed-hook");
    await writeFile(join(root, ".codex", "hooks.json"), "mypet-managed-hook");
    await writeFile(join(root, ".codex", "config.toml"), "[features]\nhooks = false\n");

    const result = await runHealthCheck({
      paths,
      claudeSettingsPath: join(root, ".claude", "settings.json"),
      codexHooksPath: join(root, ".codex", "hooks.json"),
      codexConfigPath: join(root, ".codex", "config.toml"),
      servicePort: 17891,
      checkHttp: async () => false
    });

    expect(result.ok).toBe(false);
    expect(result.items.find((item) => item.id === "codex-config")?.ok).toBe(false);
    expect(result.items.find((item) => item.id === "http")?.ok).toBe(false);
  });
});
