import { beforeEach, describe, expect, it, vi } from "vitest";

const electronMock = vi.hoisted(() => {
  const exposed = new Map<string, Record<string, unknown>>();

  return {
    exposed,
    contextBridge: {
      exposeInMainWorld: vi.fn((key: string, api: Record<string, unknown>) => {
        exposed.set(key, api);
      })
    },
    ipcRenderer: {
      invoke: vi.fn(async (channel: string) => channel)
    }
  };
});

vi.mock("electron", () => ({
  contextBridge: electronMock.contextBridge,
  ipcRenderer: electronMock.ipcRenderer
}));

describe("control preload", () => {
  beforeEach(async () => {
    vi.resetModules();
    electronMock.exposed.clear();
    electronMock.contextBridge.exposeInMainWorld.mockClear();
    electronMock.ipcRenderer.invoke.mockClear();
    await import("./control.js");
  });

  it("exposes the control api", async () => {
    const api = electronMock.exposed.get("mypet") as {
      getStatus: () => Promise<string>;
      togglePet: () => Promise<string>;
      healthCheck: () => Promise<string>;
      openLogs: () => Promise<string>;
    };

    await expect(api.getStatus()).resolves.toBe("control:get-status");
    await expect(api.togglePet()).resolves.toBe("control:toggle-pet");
    await expect(api.healthCheck()).resolves.toBe("control:health-check");
    await expect(api.openLogs()).resolves.toBe("control:open-logs");
  });
});
