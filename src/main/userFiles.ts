import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { AppPaths } from "./appPaths.js";

export type AppConfig = {
  petWindow?: { x: number; y: number };
  petVisible?: boolean;
};

export async function ensureUserDirs(paths: AppPaths): Promise<void> {
  await mkdir(paths.userDir, { recursive: true });
  await mkdir(paths.binDir, { recursive: true });
  await mkdir(paths.logsDir, { recursive: true });
}

export async function ensureTokenFile(paths: AppPaths): Promise<string> {
  await ensureUserDirs(paths);

  try {
    return (await readFile(paths.tokenFile, "utf8")).trim();
  } catch {
    const token = randomBytes(32).toString("hex");
    await writeFile(paths.tokenFile, token, { mode: 0o600 });
    return token;
  }
}

export async function ensurePortFile(paths: AppPaths, port: number): Promise<void> {
  await ensureUserDirs(paths);
  await writeFile(paths.portFile, String(port), { mode: 0o600 });
}

export async function loadConfig(paths: AppPaths): Promise<AppConfig> {
  try {
    return JSON.parse(await readFile(paths.configFile, "utf8")) as AppConfig;
  } catch {
    return {};
  }
}

export async function saveConfig(paths: AppPaths, config: AppConfig): Promise<void> {
  await ensureUserDirs(paths);
  await writeFile(paths.configFile, JSON.stringify(config, null, 2));
}
