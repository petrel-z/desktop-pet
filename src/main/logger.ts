import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import type { AppPaths } from "./appPaths.js";

export type Logger = {
  info(message: string, meta?: unknown): Promise<void>;
  warn(message: string, meta?: unknown): Promise<void>;
  error(message: string, meta?: unknown): Promise<void>;
};

export function createLogger(paths: AppPaths, maxBytes = 1_000_000): Logger {
  async function rotateIfNeeded(): Promise<void> {
    await mkdir(paths.logsDir, { recursive: true });

    try {
      const current = await stat(paths.logFile);
      if (current.size > maxBytes) {
        await rename(paths.logFile, paths.rotatedLogFile);
      }
    } catch {
      return;
    }
  }

  async function write(level: "INFO" | "WARN" | "ERROR", message: string, meta?: unknown): Promise<void> {
    await rotateIfNeeded();
    const suffix = meta === undefined ? "" : ` ${JSON.stringify(meta)}`;
    const line = `${new Date().toISOString()} ${level} ${message}${suffix}\n`;
    await writeFile(paths.logFile, line, { flag: "a" });
  }

  return {
    info: (message, meta) => write("INFO", message, meta),
    warn: (message, meta) => write("WARN", message, meta),
    error: (message, meta) => write("ERROR", message, meta)
  };
}
