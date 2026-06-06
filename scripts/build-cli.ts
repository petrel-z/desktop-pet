import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { cliOutputName, resolveBuildStatus } from "./buildCli.js";

const outputName = cliOutputName();
const outputPath = resolve("dist-cli", outputName);

mkdirSync("dist-cli", { recursive: true });

const result = spawnSync("go", ["build", "-o", outputPath, "."], {
  cwd: "cli",
  stdio: "inherit"
});

const buildStatus = resolveBuildStatus(result, outputPath, existsSync);
if (buildStatus.message) {
  const write = buildStatus.status === 0 ? console.warn : console.error;
  write(buildStatus.message);
}

process.exit(buildStatus.status);
