import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  app: {
    getPath: vi.fn(() => "/tmp"),
    on: vi.fn(),
    quit: vi.fn(),
    whenReady: vi.fn()
  }
}));

import { findAvailablePort } from "./index.js";

describe("findAvailablePort", () => {
  it("returns the first port accepted by the listener check", async () => {
    const checked: number[] = [];

    const port = await findAvailablePort(17891, async (candidate: number) => {
      checked.push(candidate);
      return candidate === 17893;
    });

    expect(port).toBe(17893);
    expect(checked).toEqual([17891, 17892, 17893]);
  });

  it("throws when no port in the scan range is available", async () => {
    await expect(findAvailablePort(17891, async () => false, 2)).rejects.toThrow("no available port found");
  });
});
