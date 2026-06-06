import { constants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import type { AppPaths } from "./appPaths.js";
import { checkCodexHooksEnabled } from "./hooks/codex.js";
import { MYPET_MARKER } from "./hooks/commands.js";

export type HealthItem = {
  id: string;
  label: string;
  ok: boolean;
  message: string;
};

export type HealthResult = {
  ok: boolean;
  items: HealthItem[];
};

export type HealthOptions = {
  paths: AppPaths;
  claudeSettingsPath: string;
  codexHooksPath: string;
  codexConfigPath: string;
  servicePort: number;
  checkHttp: () => Promise<boolean>;
};

export async function runHealthCheck(options: HealthOptions): Promise<HealthResult> {
  const items: HealthItem[] = [
    await fileItem("token", "Token 文件", options.paths.tokenFile),
    await fileItem("port", "Port 文件", options.paths.portFile),
    await fileItem("cli", "Hook CLI", options.paths.cliFile, constants.X_OK),
    await markerItem("claude-hooks", "Claude Code hooks", options.claudeSettingsPath),
    await markerItem("codex-hooks", "Codex hooks", options.codexHooksPath),
    await codexConfigItem(options.codexConfigPath),
    await directoryItem("logs", "日志目录", options.paths.logsDir),
    await httpItem(options.servicePort, options.checkHttp)
  ];

  return {
    ok: items.every((item) => item.ok),
    items
  };
}

async function fileItem(id: string, label: string, path: string, mode = constants.R_OK): Promise<HealthItem> {
  try {
    await access(path, mode);
    return { id, label, ok: true, message: path };
  } catch {
    return { id, label, ok: false, message: `${path} 不可用` };
  }
}

async function directoryItem(id: string, label: string, path: string): Promise<HealthItem> {
  return fileItem(id, label, path, constants.R_OK | constants.W_OK);
}

async function markerItem(id: string, label: string, path: string): Promise<HealthItem> {
  try {
    const text = await readFile(path, "utf8");
    const ok = text.includes(MYPET_MARKER);
    return { id, label, ok, message: ok ? "已安装 MyPet hook" : "未发现 MyPet hook" };
  } catch {
    return { id, label, ok: false, message: `${path} 不可读` };
  }
}

async function codexConfigItem(path: string): Promise<HealthItem> {
  const enabled = await checkCodexHooksEnabled(path);
  return {
    id: "codex-config",
    label: "Codex hooks 开关",
    ok: enabled,
    message: enabled ? "未禁用 hooks" : "config.toml 显式禁用了 hooks"
  };
}

async function httpItem(port: number, checkHttp: () => Promise<boolean>): Promise<HealthItem> {
  const ok = await checkHttp();
  return {
    id: "http",
    label: "本地 HTTP 服务",
    ok,
    message: ok ? `127.0.0.1:${port} 可访问` : `127.0.0.1:${port} 不可访问`
  };
}
