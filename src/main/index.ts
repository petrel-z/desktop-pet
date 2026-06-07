import { app } from "electron";
import { once } from "node:events";
import { createServer as createNetServer } from "node:net";
import { join } from "node:path";
import { createAppPaths } from "./appPaths.js";
import { installCli } from "./cliInstaller.js";
import { createEventServer } from "./eventServer.js";
import { runHealthCheck } from "./health.js";
import { installClaudeHooks } from "./hooks/claude.js";
import { installCodexHooks } from "./hooks/codex.js";
import { createLogger } from "./logger.js";
import { broadcastPetState, registerIpc } from "./ipc.js";
import { StateQueue } from "./stateQueue.js";
import { ensurePortFile, ensureTokenFile, ensureUserDirs, loadConfig } from "./userFiles.js";
import { createWindows } from "./windows.js";

type PortCheck = (port: number) => Promise<boolean>;

let hookWarning: string | undefined;

export async function bootstrap(): Promise<void> {
  await app.whenReady();

  const paths = createAppPaths();
  await ensureUserDirs(paths);
  const logger = createLogger(paths);
  await logger.info("app starting");

  const token = await ensureTokenFile(paths);
  const config = await loadConfig(paths);
  const home = app.getPath("home");
  const bundledCli = join(
    process.cwd(),
    "dist-cli",
    process.platform === "win32" ? "desktop-pet-hook.exe" : "desktop-pet-hook"
  );

  try {
    await installCli(paths, bundledCli);
    await installClaudeHooks(join(home, ".claude", "settings.json"), paths.cliFile);
    await installCodexHooks(join(home, ".codex", "hooks.json"), paths.cliFile);
  } catch (error) {
    hookWarning = "Hooks need attention";
    await logger.warn("hook or cli setup failed", { error: String(error) });
  }

  const windows = createWindows(paths, config);
  const queue = new StateQueue((state) => broadcastPetState(windows, state), 250);
  const port = await findAvailablePort(17891);
  const server = createEventServer({
    token,
    logger,
    onEvent: (state, request) => queue.enqueue(state, request.duration)
  });

  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  await ensurePortFile(paths, port);
  await logger.info("http server listening", { port });

  registerIpc({
    paths,
    windows,
    config,
    getCurrentState: () => queue.getCurrent(),
    getHookWarning: () => hookWarning,
    runHealthCheck: () =>
      runHealthCheck({
        paths,
        claudeSettingsPath: join(home, ".claude", "settings.json"),
        codexHooksPath: join(home, ".codex", "hooks.json"),
        codexConfigPath: join(home, ".codex", "config.toml"),
        servicePort: port,
        checkHttp: async () => {
          try {
            const response = await fetch(`http://127.0.0.1:${port}/v1/events`, {
              method: "POST",
              headers: { "X-Mypet-Token": "health-check" },
              body: "{}"
            });
            return response.status === 401;
          } catch {
            return false;
          }
        }
      })
  });

  app.on("before-quit", () => {
    windows.allowPetClose();
    queue.dispose();
    server.close();
  });
}

export async function findAvailablePort(startPort: number, check: PortCheck = canListen, scanSize = 100): Promise<number> {
  for (let offset = 0; offset < scanSize; offset += 1) {
    const port = startPort + offset;
    if (await check(port)) {
      return port;
    }
  }

  throw new Error("no available port found");
}

async function canListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createNetServer();

    server.once("error", () => {
      resolve(false);
    });

    server.listen(port, "127.0.0.1", () => {
      server.close(() => {
        resolve(true);
      });
    });
  });
}

if (process.env.NODE_ENV !== "test" && process.env.VITEST !== "true") {
  void bootstrap().catch((error) => {
    console.error(error);
    app.quit();
  });
}
