import { beforeEach, describe, expect, it, vi } from "vitest";

const electronMock = vi.hoisted(() => {
  const exposed = new Map<string, Record<string, unknown>>();
  const listeners = new Map<string, (event: unknown, state: string) => void>();

  return {
    exposed,
    listeners,
    contextBridge: {
      exposeInMainWorld: vi.fn((key: string, api: Record<string, unknown>) => {
        exposed.set(key, api);
      })
    },
    ipcRenderer: {
      invoke: vi.fn(async (channel: string) => channel),
      on: vi.fn((channel: string, listener: (event: unknown, state: string) => void) => {
        listeners.set(channel, listener);
      }),
      off: vi.fn((channel: string) => {
        listeners.delete(channel);
      })
    }
  };
});

vi.mock("electron", () => ({
  contextBridge: electronMock.contextBridge,
  ipcRenderer: electronMock.ipcRenderer
}));

describe("pet preload", () => {
  beforeEach(async () => {
    vi.resetModules();
    electronMock.exposed.clear();
    electronMock.listeners.clear();
    electronMock.contextBridge.exposeInMainWorld.mockClear();
    electronMock.ipcRenderer.invoke.mockClear();
    electronMock.ipcRenderer.on.mockClear();
    electronMock.ipcRenderer.off.mockClear();
    await import("./pet.js");
  });

  it("exposes asset lookup and state subscription api", async () => {
    const api = electronMock.exposed.get("mypetPet") as {
      getAssetPath: () => Promise<string>;
      onStateChange: (callback: (state: string) => void) => () => void;
    };
    const callback = vi.fn();

    await expect(api.getAssetPath()).resolves.toBe("pet:get-asset-path");
    const unsubscribe = api.onStateChange(callback);
    electronMock.listeners.get("pet:state")?.({}, "running");
    unsubscribe();

    expect(callback).toHaveBeenCalledWith("running");
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("pet:state", expect.any(Function));
  });
});
