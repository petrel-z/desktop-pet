import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { createWindows } from "./windows.js";

const electronMock = vi.hoisted(() => {
  type WindowOptions = Record<string, unknown>;

  const createdWindows: FakeBrowserWindow[] = [];
  const screen = {
    getPrimaryDisplay: vi.fn(() => ({
      workArea: { x: 0, y: 0, width: 1440, height: 900 }
    }))
  };

  class FakeBrowserWindow {
    readonly options: WindowOptions;
    readonly loadURL = vi.fn();
    readonly loadFile = vi.fn();
    readonly hide = vi.fn();
    readonly closeListeners: Array<(event: { preventDefault: () => void }) => void> = [];
    readonly on = vi.fn((event: string, listener: (event: { preventDefault: () => void }) => void) => {
      if (event === "close") {
        this.closeListeners.push(listener);
      }

      return this;
    });

    constructor(options: WindowOptions) {
      this.options = options;
      createdWindows.push(this);
    }

    emitClose(): { preventDefault: ReturnType<typeof vi.fn> } {
      const event = { preventDefault: vi.fn() };

      for (const listener of this.closeListeners) {
        listener(event);
      }

      return event;
    }
  }

  return { BrowserWindow: FakeBrowserWindow, createdWindows, screen };
});

vi.mock("electron", () => ({
  BrowserWindow: electronMock.BrowserWindow,
  screen: electronMock.screen
}));

describe("createWindows", () => {
  const originalArgv = process.argv;

  beforeEach(() => {
    electronMock.createdWindows.length = 0;
    electronMock.screen.getPrimaryDisplay.mockReturnValue({
      workArea: { x: 0, y: 0, width: 1440, height: 900 }
    });
    delete process.env.MYPET_DEV_SERVER_URL;
    process.argv = [...originalArgv];
  });

  afterEach(() => {
    delete process.env.MYPET_DEV_SERVER_URL;
    process.argv = originalArgv;
  });

  it("creates control and pet windows from saved config", () => {
    const paths = createAppPaths("/tmp/mypet", process.cwd());

    const windows = createWindows(paths, {
      petWindow: { x: 12, y: 34 },
      petVisible: false
    });

    expect(electronMock.createdWindows).toHaveLength(2);
    const [control, pet] = electronMock.createdWindows;
    expect(windows.control).toBe(control);
    expect(windows.pet).toBe(pet);
    expect(control?.options).toMatchObject({
      width: 420,
      height: 360,
      title: "MyPet 控制台"
    });
    expect(control?.options.webPreferences).toMatchObject({
      preload: resolve("dist-main/src/preload/control.js"),
      contextIsolation: true,
      nodeIntegration: false
    });
    expect(pet?.options).toMatchObject({
      x: 12,
      y: 34,
      width: 192,
      height: 208,
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      resizable: false,
      hasShadow: false
    });
    expect(pet?.options.webPreferences).toMatchObject({
      preload: resolve("dist-main/src/preload/pet.js"),
      contextIsolation: true,
      nodeIntegration: false
    });
    expect(pet?.hide).toHaveBeenCalled();
    expect(control?.loadFile).toHaveBeenCalledWith(join("dist-renderer", "src", "renderer", "control", "index.html"));
    expect(pet?.loadFile).toHaveBeenCalledWith(join("dist-renderer", "src", "renderer", "pet", "index.html"));
  });

  it("uses the dev server and default pet position", () => {
    process.env.MYPET_DEV_SERVER_URL = "http://127.0.0.1:5173";
    const paths = createAppPaths("/tmp/mypet", process.cwd());

    createWindows(paths, {});

    const [control, pet] = electronMock.createdWindows;
    expect(pet?.options).toMatchObject({
      x: 1224,
      y: 668
    });
    expect(control?.loadURL).toHaveBeenCalledWith("http://127.0.0.1:5173/src/renderer/control/index.html");
    expect(pet?.loadURL).toHaveBeenCalledWith("http://127.0.0.1:5173/src/renderer/pet/index.html");
  });

  it("uses the dev server from the Electron command line", () => {
    process.argv = [...originalArgv, "--mypet-dev-server=http://127.0.0.1:5173"];
    const paths = createAppPaths("/tmp/mypet", process.cwd());

    createWindows(paths, {});

    const [control, pet] = electronMock.createdWindows;
    expect(control?.loadURL).toHaveBeenCalledWith("http://127.0.0.1:5173/src/renderer/control/index.html");
    expect(pet?.loadURL).toHaveBeenCalledWith("http://127.0.0.1:5173/src/renderer/pet/index.html");
  });

  it("prevents closing the pet window until the app is quitting", () => {
    const paths = createAppPaths("/tmp/mypet", process.cwd());

    const windows = createWindows(paths, {});
    const [, pet] = electronMock.createdWindows;

    const closeEvent = pet?.emitClose();
    expect(closeEvent?.preventDefault).toHaveBeenCalledOnce();

    windows.allowPetClose();
    const quittingCloseEvent = pet?.emitClose();
    expect(quittingCloseEvent?.preventDefault).not.toHaveBeenCalled();
  });
});
