import { BrowserWindow, screen } from "electron";
import { join, resolve } from "node:path";
import type { AppPaths } from "./appPaths.js";
import type { AppConfig } from "./userFiles.js";

export type AppWindows = {
  control: BrowserWindow;
  pet: BrowserWindow;
  allowPetClose: () => void;
};

export function createWindows(_paths: AppPaths, config: AppConfig): AppWindows {
  let canClosePet = false;
  const control = new BrowserWindow({
    width: 420,
    height: 360,
    title: "MyPet 控制台",
    webPreferences: {
      sandbox: false, 
      preload: resolve("dist-main/src/preload/control.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const petPosition = config.petWindow ?? defaultPetPosition();
  const pet = new BrowserWindow({
    x: petPosition.x,
    y: petPosition.y,
    width: 192,
    height: 208,
    transparent: true,
    resizable: false,
    frame: false,
    // transparent: false,
    // backgroundColor: "#ffffff",
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: {
      sandbox: false, 
      preload: resolve("dist-main/src/preload/pet.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  pet.on("close", (event) => {
    if (!canClosePet) {
      event.preventDefault();
    }
  });

  const devServer = getDevServerUrl();
  if (devServer) {
    void control.loadURL(`${devServer}/src/renderer/control/index.html`);
    void pet.loadURL(`${devServer}/src/renderer/pet/index.html`);
  } else {
    void control.loadFile(join("dist-renderer", "src", "renderer", "control", "index.html"));
    void pet.loadFile(join("dist-renderer", "src", "renderer", "pet", "index.html"));
  }

  if (config.petVisible === false) {
    pet.hide();
  }

  return {
    control,
    pet,
    allowPetClose: () => {
      canClosePet = true;
    }
  };
}

function getDevServerUrl(): string | undefined {
  return process.env.MYPET_DEV_SERVER_URL ?? getCliDevServerUrl();
}

function getCliDevServerUrl(): string | undefined {
  const prefix = "--mypet-dev-server=";
  const argument = process.argv.find((value) => value.startsWith(prefix));
  return argument?.slice(prefix.length);
}

function defaultPetPosition(): { x: number; y: number } {
  const area = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.max(area.x, area.x + area.width - 192 - 24),
    y: Math.max(area.y, area.y + area.height - 208 - 24)
  };
}
