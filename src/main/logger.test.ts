import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { createLogger } from "./logger.js";

describe("logger", () => {
  it("writes log lines", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(root, process.cwd());
    const logger = createLogger(paths, 1024);

    await logger.info("hello", { port: 17891 });

    const text = await readFile(paths.logFile, "utf8");
    expect(text).toContain("INFO");
    expect(text).toContain("hello");
    expect(text).toContain("\"port\":17891");
  });

  it("rotates log when size is over limit", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(root, process.cwd());
    const logger = createLogger(paths, 10);

    await mkdir(paths.logsDir, { recursive: true });
    await writeFile(paths.logFile, "this is already too long");
    await logger.info("rotated");

    const rotated = await readFile(paths.rotatedLogFile, "utf8");
    const current = await readFile(paths.logFile, "utf8");
    expect(rotated).toContain("too long");
    expect(current).toContain("rotated");
  });
});
