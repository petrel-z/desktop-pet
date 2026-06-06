import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { ensurePortFile, ensureTokenFile, loadConfig, saveConfig } from "./userFiles.js";

describe("userFiles", () => {
  it("creates and reuses token", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(root, process.cwd());

    const first = await ensureTokenFile(paths);
    const second = await ensureTokenFile(paths);

    expect(first).toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect((await stat(paths.tokenFile)).isFile()).toBe(true);
  });

  it("writes port file", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(root, process.cwd());

    await ensurePortFile(paths, 17891);

    await expect(readFile(paths.portFile, "utf8")).resolves.toBe("17891");
  });

  it("round trips config", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(root, process.cwd());

    await saveConfig(paths, { petWindow: { x: 10, y: 20 }, petVisible: false });

    await expect(loadConfig(paths)).resolves.toEqual({
      petWindow: { x: 10, y: 20 },
      petVisible: false
    });
  });
});
