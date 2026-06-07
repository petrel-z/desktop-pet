import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { broadcastPetState, registerIpc } from "./ipc.js";
import type { AppWindows } from "./windows.js";

const electronMock = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();

  return {
    handlers,
    ipcMain: {
      handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
        handlers.set(channel, handler);
      })
    },
    shell: {
      openPath: vi.fn(async () => "")
    }
  };
});

vi.mock("electron", () => ({
  ipcMain: electronMock.ipcMain,
  shell: electronMock.shell
}));

describe("registerIpc", () => {
  const originalArgv = process.argv;

  beforeEach(() => {
    electronMock.handlers.clear();
    electronMock.ipcMain.handle.mockClear();
    electronMock.shell.openPath.mockClear();
    delete process.env.MYPET_DEV_SERVER_URL;
    process.argv = [...originalArgv];
  });

  afterEach(() => {
    delete process.env.MYPET_DEV_SERVER_URL;
    process.argv = originalArgv;
  });

  it("registers status and toggle handlers", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    const windows = createFakeWindows(true);
    const config = {};

    registerIpc({
      paths,
      windows,
      config,
      getCurrentState: () => "idle",
      getHookWarning: () => "hooks disabled",
      runHealthCheck: async () => ({ ok: true, items: [] })
    });

    await expect(callHandler("control:get-status")).resolves.toEqual({
      petVisible: true,
      currentState: "idle",
      hookWarning: "hooks disabled"
    });
    await expect(callHandler("control:toggle-pet")).resolves.toEqual({ petVisible: false });
    expect(windows.pet.hide).toHaveBeenCalled();
    expect(config).toEqual({ petVisible: false });
    await expect(readFile(paths.configFile, "utf8")).resolves.toContain("\"petVisible\": false");
  });

  it("registers health, logs, asset, and moved handlers", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    const windows = createFakeWindows(true);
    const config = {};

    registerIpc({
      paths,
      windows,
      config,
      getCurrentState: () => "running",
      getHookWarning: () => undefined,
      runHealthCheck: async () => ({ ok: false, items: [{ id: "http", label: "HTTP", ok: false, message: "down" }] })
    });

    await expect(callHandler("control:health-check")).resolves.toEqual({
      ok: false,
      items: [{ id: "http", label: "HTTP", ok: false, message: "down" }]
    });
    await expect(callHandler("control:open-logs")).resolves.toBe("");
    expect(electronMock.shell.openPath).toHaveBeenCalledWith(paths.logsDir);
    await expect(callHandler("pet:get-asset-path")).resolves.toBe(pathToFileURL(paths.kunSpritesheet).toString());

    await windows.pet.emit("moved");

    expect(config).toEqual({ petWindow: { x: 7, y: 8 } });
    await expect(readFile(paths.configFile, "utf8")).resolves.toContain("\"x\": 7");
  });

  it("returns a Vite fs asset URL for the pet spritesheet in dev mode", async () => {
    process.argv = [...originalArgv, "--mypet-dev-server=http://127.0.0.1:5173"];
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());

    registerIpc({
      paths,
      windows: createFakeWindows(true),
      config: {},
      getCurrentState: () => "running",
      getHookWarning: () => undefined,
      runHealthCheck: async () => ({ ok: true, items: [] })
    });

    await expect(callHandler("pet:get-asset-path")).resolves.toBe(
      `http://127.0.0.1:5173/@fs${pathToFileURL(paths.kunSpritesheet).pathname}`
    );
  });
});

describe("broadcastPetState", () => {
  it("sends pet state to the pet window", () => {
    const windows = createFakeWindows(true);

    broadcastPetState(windows, "running");

    expect(windows.pet.webContents.send).toHaveBeenCalledWith("pet:state", "running");
  });
});

async function callHandler(channel: string): Promise<unknown> {
  const handler = electronMock.handlers.get(channel);
  if (handler === undefined) {
    throw new Error(`Missing handler: ${channel}`);
  }
  return handler();
}

function createFakeWindows(initialPetVisible: boolean): AppWindows {
  let petVisible = initialPetVisible;
  const movedListeners: Array<() => Promise<void> | void> = [];

  const control = {
    isVisible: vi.fn(() => true),
    hide: vi.fn(),
    show: vi.fn(),
    on: vi.fn(),
    getPosition: vi.fn(() => [0, 0] as [number, number]),
    webContents: { send: vi.fn() }
  };
  const pet = {
    isVisible: vi.fn(() => petVisible),
    hide: vi.fn(() => {
      petVisible = false;
    }),
    show: vi.fn(() => {
      petVisible = true;
    }),
    on: vi.fn((event: string, listener: () => Promise<void> | void) => {
      if (event === "moved") {
        movedListeners.push(listener);
      }
    }),
    emit: async (event: string) => {
      if (event === "moved") {
        for (const listener of movedListeners) {
          await listener();
        }
      }
    },
    getPosition: vi.fn(() => [7, 8] as [number, number]),
    webContents: { send: vi.fn() }
  };

  return { control, pet } as unknown as AppWindows;
}
