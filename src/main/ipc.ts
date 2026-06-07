import { ipcMain, shell } from "electron";
import { pathToFileURL } from "node:url";
import type { AppPaths } from "./appPaths.js";
import type { HealthResult } from "./health.js";
import type { AppConfig } from "./userFiles.js";
import { saveConfig } from "./userFiles.js";
import type { AppWindows } from "./windows.js";
import type { PetState } from "../shared/protocol.js";

export type IpcContext = {
  paths: AppPaths;
  windows: AppWindows;
  config: AppConfig;
  getCurrentState: () => PetState;
  getHookWarning: () => string | undefined;
  runHealthCheck: () => Promise<HealthResult>;
};

export function registerIpc(context: IpcContext): void {
  ipcMain.handle("control:get-status", () => ({
    petVisible: context.windows.pet.isVisible(),
    currentState: context.getCurrentState(),
    hookWarning: context.getHookWarning()
  }));

  ipcMain.handle("control:toggle-pet", async () => {
    if (context.windows.pet.isVisible()) {
      context.windows.pet.hide();
      context.config.petVisible = false;
    } else {
      context.windows.pet.show();
      context.config.petVisible = true;
    }

    await saveConfig(context.paths, context.config);
    return { petVisible: context.windows.pet.isVisible() };
  });

  ipcMain.handle("control:health-check", () => context.runHealthCheck());
  ipcMain.handle("control:open-logs", () => shell.openPath(context.paths.logsDir));
  ipcMain.handle("pet:get-asset-path", () => {
    const devServer = getDevServerUrl();
    if (devServer) {
      return `${devServer}/@fs${pathToFileURL(context.paths.kunSpritesheet).pathname}`;
    }
    return pathToFileURL(context.paths.kunSpritesheet).toString();
  });

  context.windows.pet.on("moved", async () => {
    const [x = 0, y = 0] = context.windows.pet.getPosition();
    context.config.petWindow = { x, y };
    await saveConfig(context.paths, context.config);
  });
}

export function broadcastPetState(windows: AppWindows, state: PetState): void {
  windows.pet.webContents.send("pet:state", state);
}

function getDevServerUrl(): string | undefined {
  const value = process.env.MYPET_DEV_SERVER_URL ?? getCliDevServerUrl();
  return value?.replace(/\/$/, "");
}

function getCliDevServerUrl(): string | undefined {
  const prefix = "--mypet-dev-server=";
  const argument = process.argv.find((value) => value.startsWith(prefix));
  return argument?.slice(prefix.length);
}
