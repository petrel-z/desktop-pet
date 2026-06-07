import { describe, expect, it, vi } from "vitest";
import { createPetApi } from "./petApi.js";

describe("pet preload", () => {
  it("exposes asset lookup and state subscription api", async () => {
    const listeners = new Map<string, (event: never, state: string) => void>();
    const ipcRenderer = {
      invoke: vi.fn(async (channel: string) => channel),
      on: vi.fn((channel: string, listener: (event: never, state: string) => void) => {
        listeners.set(channel, listener);
      }),
      off: vi.fn((channel: string) => {
        listeners.delete(channel);
      })
    };
    const api = createPetApi(ipcRenderer);
    const callback = vi.fn();

    await expect(api.getAssetPath()).resolves.toBe("pet:get-asset-path");
    const unsubscribe = api.onStateChange(callback);
    listeners.get("pet:state")?.({} as never, "running");
    unsubscribe();

    expect(callback).toHaveBeenCalledWith("running");
    expect(ipcRenderer.off).toHaveBeenCalledWith("pet:state", expect.any(Function));
  });
});
