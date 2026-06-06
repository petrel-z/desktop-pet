import { chmod, copyFile, mkdir } from "node:fs/promises";
import type { AppPaths } from "./appPaths.js";

export async function installCli(paths: AppPaths, bundledCliPath: string): Promise<void> {
  await mkdir(paths.binDir, { recursive: true });
  await copyFile(bundledCliPath, paths.cliFile);

  if (process.platform !== "win32") {
    await chmod(paths.cliFile, 0o755);
  }
}
