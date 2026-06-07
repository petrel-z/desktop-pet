import { describe, expect, it, vi } from "vitest";
import { createControlApi } from "./controlApi.js";

describe("control preload", () => {
  it("exposes the control api", async () => {
    const ipcRenderer = {
      invoke: vi.fn(async (channel: string) => channel)
    };
    const api = createControlApi(ipcRenderer);

    await expect(api.getStatus()).resolves.toBe("control:get-status");
    await expect(api.togglePet()).resolves.toBe("control:toggle-pet");
    await expect(api.healthCheck()).resolves.toBe("control:health-check");
    await expect(api.openLogs()).resolves.toBe("control:open-logs");
  });
});
