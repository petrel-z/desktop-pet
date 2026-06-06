import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const outputName = process.platform === "win32" ? "desktop-pet-hook.exe" : "desktop-pet-hook";
const outputPath = resolve("dist-cli", outputName);

mkdirSync("dist-cli", { recursive: true });

const result = spawnSync("go", ["build", "-o", outputPath, "."], {
  cwd: "cli",
  stdio: "inherit"
});

process.exit(result.status ?? 1);
