import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { installCli } from "./cliInstaller.js";

describe("installCli", () => {
  it("copies cli into stable user bin path", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const source = join(root, "source-cli");
    await writeFile(source, "binary");

    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    await installCli(paths, source);

    await expect(readFile(paths.cliFile, "utf8")).resolves.toBe("binary");
    const mode = (await stat(paths.cliFile)).mode;
    expect(mode & 0o111).toBeGreaterThan(0);
  });
});
