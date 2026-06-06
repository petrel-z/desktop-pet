import { homedir } from "node:os";
import { join, resolve } from "node:path";

export type AppPaths = {
  userDir: string;
  tokenFile: string;
  portFile: string;
  configFile: string;
  binDir: string;
  cliFile: string;
  logsDir: string;
  logFile: string;
  rotatedLogFile: string;
  assetsDir: string;
  kunPetDir: string;
  kunManifest: string;
  kunSpritesheet: string;
};

export function createAppPaths(userDir = join(homedir(), ".mypet"), projectRoot = process.cwd()): AppPaths {
  const assetsDir = resolve(projectRoot, "assets");
  const kunPetDir = join(assetsDir, "pets", "kun");
  const cliName = process.platform === "win32" ? "desktop-pet-hook.exe" : "desktop-pet-hook";

  return {
    userDir,
    tokenFile: join(userDir, "token"),
    portFile: join(userDir, "port"),
    configFile: join(userDir, "config.json"),
    binDir: join(userDir, "bin"),
    cliFile: join(userDir, "bin", cliName),
    logsDir: join(userDir, "logs"),
    logFile: join(userDir, "logs", "app.log"),
    rotatedLogFile: join(userDir, "logs", "app.log.1"),
    assetsDir,
    kunPetDir,
    kunManifest: join(kunPetDir, "pet.json"),
    kunSpritesheet: join(kunPetDir, "spritesheet.webp")
  };
}
