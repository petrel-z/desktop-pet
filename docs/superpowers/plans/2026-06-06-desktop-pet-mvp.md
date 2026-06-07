# 桌面宠物 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个本地开发可运行的 Electron + Go 桌面宠物 MVP，启动时自动部署 CLI、安装 Claude Code/Codex hooks，并通过本地 HTTP 事件驱动透明宠物窗口动画。

**Architecture:** Electron 主进程负责本地服务、状态队列、hook 管理、CLI 部署、日志和窗口生命周期；Go CLI 是 hook 热路径，只读取 `~/.mypet/token`/`~/.mypet/port` 并发送事件；两个 renderer 页面分别承担控制窗口和宠物动画。核心协议、状态映射、动画配置放在共享模块中，主进程、renderer、Go CLI 通过稳定 JSON 协议解耦。

**Tech Stack:** Electron, TypeScript, Vite, Vitest, Zod, Go, Canvas 2D, Node.js filesystem/http APIs.

---

## 执行说明

当前工作目录 `/Users/petrel/project/desktop-pet` 不是 git 仓库。每个任务末尾给出建议提交信息；如果执行时已经初始化 git，就提交该任务的变更。如果仍然不是 git 仓库，跳过提交，仅保留验证输出。

实施前先阅读设计文档：

- `docs/superpowers/specs/2026-06-06-desktop-pet-mvp-design.md`

参考文档：

- Claude Code hooks: `https://code.claude.com/docs/en/hooks`
- Codex hooks: `https://developers.openai.com/codex/hooks#config-shape`

## 文件结构

创建或修改这些文件：

```text
package.json                         # Node/Electron/Vite/Vitest 脚本和依赖
tsconfig.json                        # TypeScript 基础配置
tsconfig.node.json                   # Electron main/scripts 配置
vite.config.ts                       # 两个 renderer 入口
vitest.config.ts                     # 单元测试配置

assets/pets/kun/pet.json             # 内置宠物 manifest
assets/pets/kun/spritesheet.webp     # 内置宠物 spritesheet

cli/go.mod                           # Go CLI module
cli/main.go                          # desktop-pet-hook CLI
cli/main_test.go                     # CLI 参数、文件读取、HTTP 请求测试

scripts/build-cli.ts                 # 构建当前平台 Go CLI 到 dist-cli/

src/shared/protocol.ts               # agent/event/state 类型、Zod schema、映射
src/shared/animation.ts              # spritesheet 几何和 STATES 动画配置
src/shared/protocol.test.ts          # 协议和事件映射测试
src/shared/animation.test.ts         # 动画帧展开测试

src/main/index.ts                    # Electron 主入口
src/main/appPaths.ts                 # ~/.mypet 路径和资源路径
src/main/logger.ts                   # app.log 和 app.log.1 轮转
src/main/userFiles.ts                # token、port、config.json 管理
src/main/tokenBucket.ts              # 令牌桶
src/main/stateQueue.ts               # 状态队列
src/main/eventServer.ts              # POST /v1/events
src/main/cliInstaller.ts             # 部署 Go CLI 到 ~/.mypet/bin
src/main/hooks/commands.ts           # hook command 构建
src/main/hooks/claude.ts             # ~/.claude/settings.json 合并
src/main/hooks/codex.ts              # ~/.codex/hooks.json/config.toml 检查和合并
src/main/health.ts                   # 健康检查
src/main/windows.ts                  # 控制窗口和宠物窗口
src/main/ipc.ts                      # 控制窗口 IPC 和状态广播

src/main/*.test.ts                   # main 层单元测试

src/preload/control.ts               # 控制窗口 preload API
src/preload/pet.ts                   # 宠物窗口 preload API

src/renderer/control/index.html      # 控制窗口 HTML
src/renderer/control/main.ts         # 控制窗口逻辑和样式注入
src/renderer/pet/index.html          # 宠物窗口 HTML
src/renderer/pet/main.ts             # canvas 动画渲染
src/renderer/pet/main.test.ts        # 动画 renderer 可测试逻辑
```

## Task 1: 初始化 Electron/TypeScript/Vite 工程

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `scripts/build-cli.ts`
- Create: `src/renderer/control/index.html`
- Create: `src/renderer/pet/index.html`

- [ ] **Step 1: 创建 `package.json`**

```json
{
  "name": "desktop-pet",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "dist-main/index.js",
  "scripts": {
    "dev": "npm run build:cli && concurrently -k \"npm:dev:renderer\" \"npm:dev:electron\"",
    "dev:renderer": "vite --host 127.0.0.1",
    "dev:electron": "wait-on tcp:5173 && npm run build:main && electron dist-main/index.js",
    "build:cli": "tsx scripts/build-cli.ts",
    "build:main": "tsc -p tsconfig.node.json",
    "build:renderer": "vite build",
    "build": "npm run build:cli && npm run build:main && npm run build:renderer",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json"
  },
  "dependencies": {
    "electron": "^35.0.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "concurrently": "^9.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.8.0",
    "vite": "^6.0.0",
    "vitest": "^3.0.0",
    "wait-on": "^8.0.0"
  }
}
```

- [ ] **Step 2: 创建 TypeScript 配置**

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "types": ["vitest/globals"]
  },
  "include": ["src/**/*.ts", "vite.config.ts", "vitest.config.ts"]
}
```

`tsconfig.node.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist-main",
    "types": ["node", "electron"]
  },
  "include": ["src/main/**/*.ts", "src/preload/**/*.ts", "scripts/**/*.ts"]
}
```

- [ ] **Step 3: 创建 Vite 和 Vitest 配置**

`vite.config.ts`:

```ts
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: ".",
  build: {
    outDir: "dist-renderer",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        control: resolve(root, "src/renderer/control/index.html"),
        pet: resolve(root, "src/renderer/pet/index.html")
      }
    }
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true
  }
});
```

`vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      reporter: ["text", "html"]
    }
  }
});
```

- [ ] **Step 4: 创建 Go CLI 构建脚本**

`scripts/build-cli.ts`:

```ts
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
```

- [ ] **Step 5: 创建两个 renderer HTML 入口**

`src/renderer/control/index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MyPet 控制台</title>
  </head>
  <body>
    <main id="app"></main>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

`src/renderer/pet/index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MyPet</title>
  </head>
  <body>
    <canvas id="pet" width="192" height="208"></canvas>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 6: 安装依赖并验证**

Run: `npm install`

Expected: `package-lock.json` created and no install errors.

Run: `npm run typecheck`

Expected now: FAIL because source entry files are not created yet. This confirms scripts are wired; later tasks make it pass.

Commit if git exists: `chore: scaffold electron vite project`

## Task 2: 添加内置宠物素材

**Files:**
- Create: `assets/pets/kun/pet.json`
- Create: `assets/pets/kun/spritesheet.webp`

- [ ] **Step 1: 创建素材目录并复制用户提供的 spritesheet**

Run:

```bash
mkdir -p assets/pets/kun
cp /Users/petrel/.codex/pets/kun/spritesheet.webp assets/pets/kun/spritesheet.webp
```

Expected: `assets/pets/kun/spritesheet.webp` exists.

- [ ] **Step 2: 创建 `assets/pets/kun/pet.json`**

```json
{
  "id": "kun",
  "displayName": "小只因",
  "description": "A cute yellow duck mascot styled after a gray-haired basketball dancer in black top, white suspenders, silver pendant, and gray plaid pants.",
  "spritesheetPath": "spritesheet.webp"
}
```

- [ ] **Step 3: 验证素材尺寸**

Run:

```bash
sips -g pixelWidth -g pixelHeight assets/pets/kun/spritesheet.webp
```

Expected:

```text
pixelWidth: 1536
pixelHeight: 1872
```

Commit if git exists: `chore: add bundled kun pet assets`

## Task 3: 实现共享协议和动画配置

**Files:**
- Create: `src/shared/protocol.ts`
- Create: `src/shared/animation.ts`
- Create: `src/shared/protocol.test.ts`
- Create: `src/shared/animation.test.ts`

- [ ] **Step 1: 写协议测试**

`src/shared/protocol.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { EventRequestSchema, mapEventToState } from "./protocol";

describe("EventRequestSchema", () => {
  it("accepts a valid codex tool.before event", () => {
    const result = EventRequestSchema.parse({
      agent: "codex",
      event: "tool.before"
    });

    expect(result).toEqual({ agent: "codex", event: "tool.before" });
  });

  it("accepts duration in the supported range", () => {
    const result = EventRequestSchema.parse({
      agent: "claude-code",
      event: "session.end",
      duration: 1500
    });

    expect(result.duration).toBe(1500);
  });

  it("rejects duration below 250ms", () => {
    expect(() =>
      EventRequestSchema.parse({
        agent: "codex",
        event: "user.prompt",
        duration: 100
      })
    ).toThrow();
  });

  it("maps MVP events to states", () => {
    expect(mapEventToState("tool.before")).toBe("running");
    expect(mapEventToState("tool.after")).toBe("idle");
    expect(mapEventToState("session.end")).toBe("waving");
    expect(mapEventToState("session.error")).toBe("failed");
    expect(mapEventToState("session.waiting")).toBe("waiting");
    expect(mapEventToState("user.prompt")).toBe("jumping");
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/shared/protocol.test.ts`

Expected: FAIL with module not found for `src/shared/protocol.ts`.

- [ ] **Step 3: 实现协议模块**

`src/shared/protocol.ts`:

```ts
import { z } from "zod";

export const AgentSchema = z.enum(["claude-code", "codex"]);

export const MyPetEventSchema = z.enum([
  "tool.before",
  "tool.after",
  "session.end",
  "session.error",
  "session.waiting",
  "user.prompt"
]);

export const PetStateSchema = z.enum([
  "idle",
  "running-right",
  "running-left",
  "waving",
  "jumping",
  "failed",
  "waiting",
  "running",
  "review"
]);

export const EventRequestSchema = z.object({
  agent: AgentSchema,
  event: MyPetEventSchema,
  duration: z.number().int().min(250).max(60_000).optional()
});

export type Agent = z.infer<typeof AgentSchema>;
export type MyPetEvent = z.infer<typeof MyPetEventSchema>;
export type PetState = z.infer<typeof PetStateSchema>;
export type EventRequest = z.infer<typeof EventRequestSchema>;

export const EVENT_TO_STATE: Record<MyPetEvent, PetState> = {
  "tool.before": "running",
  "tool.after": "idle",
  "session.end": "waving",
  "session.error": "failed",
  "session.waiting": "waiting",
  "user.prompt": "jumping"
};

export function mapEventToState(event: MyPetEvent): PetState {
  return EVENT_TO_STATE[event];
}
```

- [ ] **Step 4: 写动画配置测试**

`src/shared/animation.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { FRAME_HEIGHT, FRAME_WIDTH, expandFrames, STATES } from "./animation";

describe("animation config", () => {
  it("uses the requested frame size", () => {
    expect(FRAME_WIDTH).toBe(192);
    expect(FRAME_HEIGHT).toBe(208);
  });

  it("expands shorthand frames and applies last duration", () => {
    expect(expandFrames(STATES.waving)).toEqual([
      { c: 0, d: 140 },
      { c: 1, d: 140 },
      { c: 2, d: 140 },
      { c: 3, d: 280 }
    ]);
  });

  it("applies slow multiplier to explicit frames", () => {
    const frames = expandFrames(STATES.idle);
    expect(frames[0]).toEqual({ c: 0, d: 1680 });
    expect(frames[5]).toEqual({ c: 5, d: 1920 });
  });
});
```

- [ ] **Step 5: 实现动画配置**

`src/shared/animation.ts`:

```ts
import type { PetState } from "./protocol";

export const ATLAS_WIDTH = 1536;
export const ATLAS_HEIGHT = 1872;
export const COLUMNS = 8;
export const ROWS = 9;
export const FRAME_WIDTH = 192;
export const FRAME_HEIGHT = 208;

export type Frame = {
  c: number;
  d: number;
};

type ExplicitStateConfig = {
  row: number;
  frames: Frame[];
  slow?: number;
};

type ShorthandStateConfig = {
  row: number;
  count: number;
  dur: number;
  last?: number;
  slow?: number;
};

export type StateConfig = ExplicitStateConfig | ShorthandStateConfig;

export const STATES: Record<PetState, StateConfig> = {
  idle: {
    row: 0,
    frames: [
      { c: 0, d: 280 },
      { c: 1, d: 110 },
      { c: 2, d: 110 },
      { c: 3, d: 140 },
      { c: 4, d: 140 },
      { c: 5, d: 320 }
    ],
    slow: 6
  },
  "running-right": { row: 1, count: 8, dur: 120, last: 220 },
  "running-left": { row: 2, count: 8, dur: 120, last: 220 },
  waving: { row: 3, count: 4, dur: 140, last: 280 },
  jumping: { row: 4, count: 5, dur: 140, last: 280 },
  failed: { row: 5, count: 8, dur: 140, last: 240 },
  waiting: { row: 6, count: 6, dur: 150, last: 260 },
  running: { row: 7, count: 6, dur: 120, last: 220 },
  review: { row: 8, count: 6, dur: 150, last: 280 }
};

export function expandFrames(config: StateConfig): Frame[] {
  const slow = config.slow ?? 1;
  const frames =
    "frames" in config
      ? config.frames
      : Array.from({ length: config.count }, (_, index) => ({
          c: index,
          d: index === config.count - 1 ? config.last ?? config.dur : config.dur
        }));

  return frames.map((frame) => ({
    c: frame.c,
    d: frame.d * slow
  }));
}
```

- [ ] **Step 6: 验证共享模块**

Run: `npm test -- src/shared`

Expected: PASS.

Commit if git exists: `feat: add shared pet protocol and animation config`

## Task 4: 实现 Go CLI

**Files:**
- Create: `cli/go.mod`
- Create: `cli/main.go`
- Create: `cli/main_test.go`

- [ ] **Step 1: 创建 Go module**

`cli/go.mod`:

```go
module github.com/mypet/desktop-pet/cli

go 1.23
```

- [ ] **Step 2: 写 CLI 测试**

`cli/main_test.go`:

```go
package main

import (
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestParseArgs(t *testing.T) {
	options, err := parseArgs([]string{
		"--agent", "codex",
		"--event", "tool.before",
		"--duration", "1500",
		"--marker", "mypet-managed-hook",
	})
	if err != nil {
		t.Fatalf("parseArgs returned error: %v", err)
	}

	if options.Agent != "codex" {
		t.Fatalf("Agent = %q", options.Agent)
	}
	if options.Event != "tool.before" {
		t.Fatalf("Event = %q", options.Event)
	}
	if options.Duration == nil || *options.Duration != 1500 {
		t.Fatalf("Duration = %v", options.Duration)
	}
}

func TestRunSendsEvent(t *testing.T) {
	tempHome := t.TempDir()
	mypetDir := filepath.Join(tempHome, ".mypet")
	if err := os.MkdirAll(mypetDir, 0o700); err != nil {
		t.Fatal(err)
	}

	var receivedToken string
	var receivedBody map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		receivedToken = r.Header.Get("X-Mypet-Token")
		if err := json.NewDecoder(r.Body).Decode(&receivedBody); err != nil {
			t.Fatal(err)
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()

	_, port, err := net.SplitHostPort(server.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}

	if err := os.WriteFile(filepath.Join(mypetDir, "token"), []byte("secret-token\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(mypetDir, "port"), []byte(port), 0o600); err != nil {
		t.Fatal(err)
	}

	t.Setenv("HOME", tempHome)
	t.Setenv("USERPROFILE", tempHome)

	client := &http.Client{Timeout: time.Second}
	err = run([]string{"--agent", "claude-code", "--event", "session.end"}, client)
	if err != nil {
		t.Fatalf("run returned error: %v", err)
	}

	if receivedToken != "secret-token" {
		t.Fatalf("token header = %q", receivedToken)
	}
	if receivedBody["agent"] != "claude-code" {
		t.Fatalf("agent body = %v", receivedBody["agent"])
	}
	if receivedBody["event"] != "session.end" {
		t.Fatalf("event body = %v", receivedBody["event"])
	}
}

func TestRunIgnoresMissingAppFiles(t *testing.T) {
	tempHome := t.TempDir()
	t.Setenv("HOME", tempHome)
	t.Setenv("USERPROFILE", tempHome)
	client := &http.Client{Timeout: 10 * time.Millisecond}

	if err := run([]string{"--agent", "codex", "--event", "tool.after"}, client); err != nil {
		t.Fatalf("run should swallow operational errors, got %v", err)
	}
}
```

- [ ] **Step 3: 运行测试确认失败**

Run from `cli`: `go test ./...`

Expected: FAIL because `parseArgs` and `run` are undefined.

- [ ] **Step 4: 实现 CLI**

`cli/main.go`:

```go
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type Options struct {
	Agent    string
	Event    string
	Duration *int
	Marker   string
}

type EventPayload struct {
	Agent    string `json:"agent"`
	Event    string `json:"event"`
	Duration *int   `json:"duration,omitempty"`
}

func main() {
	client := &http.Client{Timeout: 800 * time.Millisecond}
	_ = run(os.Args[1:], client)
}

func parseArgs(args []string) (Options, error) {
	fs := flag.NewFlagSet("desktop-pet-hook", flag.ContinueOnError)
	fs.SetOutput(bytes.NewBuffer(nil))

	var options Options
	var durationText string

	fs.StringVar(&options.Agent, "agent", "", "agent name")
	fs.StringVar(&options.Event, "event", "", "event name")
	fs.StringVar(&durationText, "duration", "", "duration in milliseconds")
	fs.StringVar(&options.Marker, "marker", "", "hook marker")

	if err := fs.Parse(args); err != nil {
		return Options{}, err
	}

	if options.Agent != "claude-code" && options.Agent != "codex" {
		return Options{}, fmt.Errorf("invalid agent")
	}

	switch options.Event {
	case "tool.before", "tool.after", "session.end", "session.error", "session.waiting", "user.prompt":
	default:
		return Options{}, fmt.Errorf("invalid event")
	}

	if durationText != "" {
		duration, err := strconv.Atoi(durationText)
		if err != nil {
			return Options{}, fmt.Errorf("invalid duration")
		}
		options.Duration = &duration
	}

	return options, nil
}

func run(args []string, client *http.Client) error {
	options, err := parseArgs(args)
	if err != nil {
		return nil
	}

	home, err := os.UserHomeDir()
	if err != nil {
		return nil
	}

	dir := filepath.Join(home, ".mypet")
	tokenBytes, err := os.ReadFile(filepath.Join(dir, "token"))
	if err != nil {
		return nil
	}

	portBytes, err := os.ReadFile(filepath.Join(dir, "port"))
	if err != nil {
		return nil
	}

	token := strings.TrimSpace(string(tokenBytes))
	port := strings.TrimSpace(string(portBytes))
	if token == "" || port == "" {
		return nil
	}

	payload := EventPayload{
		Agent:    options.Agent,
		Event:    options.Event,
		Duration: options.Duration,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil
	}

	request, err := http.NewRequest(http.MethodPost, "http://127.0.0.1:"+port+"/v1/events", bytes.NewReader(body))
	if err != nil {
		return nil
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("X-Mypet-Token", token)

	response, err := client.Do(request)
	if err != nil {
		return nil
	}
	defer response.Body.Close()

	return nil
}
```

- [ ] **Step 5: 验证 CLI**

Run from `cli`: `go test ./...`

Expected: PASS.

Run: `npm run build:cli`

Expected: creates `dist-cli/desktop-pet-hook` on macOS/Linux or `dist-cli/desktop-pet-hook.exe` on Windows.

Commit if git exists: `feat: add desktop pet hook go cli`

## Task 5: 实现用户目录、日志、token/port/config 管理

**Files:**
- Create: `src/main/appPaths.ts`
- Create: `src/main/logger.ts`
- Create: `src/main/userFiles.ts`
- Create: `src/main/userFiles.test.ts`
- Create: `src/main/logger.test.ts`

- [ ] **Step 1: 写用户文件测试**

`src/main/userFiles.test.ts`:

```ts
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths";
import { ensurePortFile, ensureTokenFile, loadConfig, saveConfig } from "./userFiles";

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
```

- [ ] **Step 2: 写日志测试**

`src/main/logger.test.ts`:

```ts
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths";
import { createLogger } from "./logger";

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

    await writeFile(paths.logFile, "this is already too long");
    await logger.info("rotated");

    const rotated = await readFile(paths.rotatedLogFile, "utf8");
    const current = await readFile(paths.logFile, "utf8");
    expect(rotated).toContain("too long");
    expect(current).toContain("rotated");
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `npm test -- src/main/userFiles.test.ts src/main/logger.test.ts`

Expected: FAIL because main modules do not exist.

- [ ] **Step 4: 实现路径模块**

`src/main/appPaths.ts`:

```ts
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
```

- [ ] **Step 5: 实现用户文件模块**

`src/main/userFiles.ts`:

```ts
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { AppPaths } from "./appPaths";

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
```

- [ ] **Step 6: 实现日志模块**

`src/main/logger.ts`:

```ts
import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import type { AppPaths } from "./appPaths";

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
```

- [ ] **Step 7: 验证用户目录模块**

Run: `npm test -- src/main/userFiles.test.ts src/main/logger.test.ts`

Expected: PASS.

Commit if git exists: `feat: add mypet user files and logging`

## Task 6: 实现令牌桶和状态队列

**Files:**
- Create: `src/main/tokenBucket.ts`
- Create: `src/main/stateQueue.ts`
- Create: `src/main/tokenBucket.test.ts`
- Create: `src/main/stateQueue.test.ts`

- [ ] **Step 1: 写令牌桶测试**

`src/main/tokenBucket.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { TokenBucket } from "./tokenBucket";

describe("TokenBucket", () => {
  it("allows requests up to capacity", () => {
    const bucket = new TokenBucket({ ratePerSecond: 10, capacity: 2, now: () => 0 });

    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(false);
  });

  it("refills over time", () => {
    let now = 0;
    const bucket = new TokenBucket({ ratePerSecond: 10, capacity: 2, now: () => now });

    bucket.take();
    bucket.take();
    now = 100;

    expect(bucket.take()).toBe(true);
  });
});
```

- [ ] **Step 2: 写状态队列测试**

`src/main/stateQueue.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { StateQueue } from "./stateQueue";
import type { PetState } from "../shared/protocol";

describe("StateQueue", () => {
  it("emits states in order with minimum display time", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("running");
    queue.enqueue("idle");

    expect(emitted).toEqual(["running"]);
    vi.advanceTimersByTime(249);
    expect(emitted).toEqual(["running"]);
    vi.advanceTimersByTime(1);
    expect(emitted).toEqual(["running", "idle"]);

    vi.useRealTimers();
  });

  it("does not enqueue duplicate current state", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("running");
    queue.enqueue("running");
    vi.advanceTimersByTime(250);

    expect(emitted).toEqual(["running"]);
    vi.useRealTimers();
  });

  it("returns to idle after duration", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("waving", 500);
    vi.advanceTimersByTime(500);

    expect(emitted).toEqual(["waving", "idle"]);
    vi.useRealTimers();
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `npm test -- src/main/tokenBucket.test.ts src/main/stateQueue.test.ts`

Expected: FAIL because modules do not exist.

- [ ] **Step 4: 实现令牌桶**

`src/main/tokenBucket.ts`:

```ts
type TokenBucketOptions = {
  ratePerSecond: number;
  capacity: number;
  now?: () => number;
};

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly now: () => number;

  constructor(private readonly options: TokenBucketOptions) {
    this.tokens = options.capacity;
    this.now = options.now ?? (() => Date.now());
    this.lastRefill = this.now();
  }

  take(): boolean {
    this.refill();

    if (this.tokens < 1) {
      return false;
    }

    this.tokens -= 1;
    return true;
  }

  private refill(): void {
    const current = this.now();
    const elapsedMs = current - this.lastRefill;
    if (elapsedMs <= 0) {
      return;
    }

    const refillAmount = (elapsedMs / 1000) * this.options.ratePerSecond;
    this.tokens = Math.min(this.options.capacity, this.tokens + refillAmount);
    this.lastRefill = current;
  }
}
```

- [ ] **Step 5: 实现状态队列**

`src/main/stateQueue.ts`:

```ts
import type { PetState } from "../shared/protocol";

type QueueItem = {
  state: PetState;
  duration?: number;
};

export class StateQueue {
  private current: PetState = "idle";
  private queue: QueueItem[] = [];
  private minTimer: NodeJS.Timeout | undefined;
  private durationTimer: NodeJS.Timeout | undefined;
  private locked = false;

  constructor(
    private readonly emit: (state: PetState) => void,
    private readonly minDisplayMs = 250
  ) {}

  enqueue(state: PetState, duration?: number): boolean {
    if (state === this.current) {
      this.refreshDuration(duration);
      return false;
    }

    if (this.queue.at(-1)?.state === state) {
      return false;
    }

    const item: QueueItem = duration === undefined ? { state } : { state, duration };
    this.queue.push(item);
    this.pump();
    return true;
  }

  getCurrent(): PetState {
    return this.current;
  }

  private pump(): void {
    if (this.locked) {
      return;
    }

    const next = this.queue.shift();
    if (!next) {
      return;
    }

    this.setCurrent(next.state, next.duration);
    this.locked = true;
    this.minTimer = setTimeout(() => {
      this.locked = false;
      this.pump();
    }, this.minDisplayMs);
  }

  private setCurrent(state: PetState, duration?: number): void {
    this.current = state;
    this.emit(state);
    this.refreshDuration(duration);
  }

  private refreshDuration(duration?: number): void {
    if (this.durationTimer) {
      clearTimeout(this.durationTimer);
      this.durationTimer = undefined;
    }

    if (duration !== undefined && this.current !== "idle") {
      this.durationTimer = setTimeout(() => {
        this.setCurrent("idle");
      }, Math.max(duration, this.minDisplayMs));
    }
  }

  dispose(): void {
    if (this.minTimer) {
      clearTimeout(this.minTimer);
    }
    if (this.durationTimer) {
      clearTimeout(this.durationTimer);
    }
  }
}
```

- [ ] **Step 6: 验证队列和限流**

Run: `npm test -- src/main/tokenBucket.test.ts src/main/stateQueue.test.ts`

Expected: PASS.

Commit if git exists: `feat: add rate limiter and state queue`

## Task 7: 实现 HTTP 事件服务

**Files:**
- Create: `src/main/eventServer.ts`
- Create: `src/main/eventServer.test.ts`

- [ ] **Step 1: 写 HTTP 服务测试**

`src/main/eventServer.test.ts`:

```ts
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { createLogger } from "./logger";
import { createAppPaths } from "./appPaths";
import { createEventServer } from "./eventServer";

describe("eventServer", () => {
  it("accepts valid event and returns mapped state", async () => {
    const paths = createAppPaths(await mkdtemp(join(tmpdir(), "mypet-")), process.cwd());
    const logger = createLogger(paths);
    const states: string[] = [];
    const server = createEventServer({
      token: "secret",
      logger,
      onEvent: (state) => {
        states.push(state);
        return true;
      }
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (typeof address !== "object" || address === null) {
      throw new Error("missing address");
    }

    const response = await fetch(`http://127.0.0.1:${address.port}/v1/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Mypet-Token": "secret"
      },
      body: JSON.stringify({ agent: "codex", event: "tool.before" })
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      state: "running"
    });
    expect(states).toEqual(["running"]);

    server.close();
  });

  it("rejects invalid token", async () => {
    const paths = createAppPaths(await mkdtemp(join(tmpdir(), "mypet-")), process.cwd());
    const server = createEventServer({
      token: "secret",
      logger: createLogger(paths),
      onEvent: () => true
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (typeof address !== "object" || address === null) {
      throw new Error("missing address");
    }

    const response = await fetch(`http://127.0.0.1:${address.port}/v1/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent: "codex", event: "tool.before" })
    });

    expect(response.status).toBe(401);
    server.close();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/main/eventServer.test.ts`

Expected: FAIL because `eventServer.ts` does not exist.

- [ ] **Step 3: 实现 HTTP 服务**

`src/main/eventServer.ts`:

```ts
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { EventRequestSchema, mapEventToState, type EventRequest, type PetState } from "../shared/protocol";
import { TokenBucket } from "./tokenBucket";
import type { Logger } from "./logger";

type EventServerOptions = {
  token: string;
  logger: Logger;
  onEvent: (state: PetState, request: EventRequest) => boolean;
};

export function createEventServer(options: EventServerOptions) {
  const bucket = new TokenBucket({ ratePerSecond: 10, capacity: 20 });

  return createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/v1/events") {
      writeJson(response, 404, { ok: false, error: "not_found" });
      return;
    }

    if (request.headers["x-mypet-token"] !== options.token) {
      await options.logger.warn("event rejected invalid token");
      writeJson(response, 401, { ok: false, error: "invalid_token" });
      return;
    }

    if (!bucket.take()) {
      await options.logger.warn("event rejected rate limited");
      writeJson(response, 429, { ok: false, error: "rate_limited" });
      return;
    }

    const body = await readBody(request);
    const parsed = EventRequestSchema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      await options.logger.warn("event rejected invalid body", parsed.error.flatten());
      writeJson(response, 400, { ok: false, error: "invalid_body" });
      return;
    }

    const state = mapEventToState(parsed.data.event);
    const queued = options.onEvent(state, parsed.data);
    await options.logger.info("event accepted", {
      agent: parsed.data.agent,
      event: parsed.data.event,
      state,
      queued
    });

    writeJson(response, 200, {
      ok: true,
      accepted: true,
      agent: parsed.data.agent,
      event: parsed.data.event,
      state,
      queued
    });
  });
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function writeJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}
```

- [ ] **Step 4: 补上 JSON parse 失败处理**

Replace the parse block in `src/main/eventServer.ts` with:

```ts
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      await options.logger.warn("event rejected malformed json");
      writeJson(response, 400, { ok: false, error: "malformed_json" });
      return;
    }

    const parsed = EventRequestSchema.safeParse(raw);
```

- [ ] **Step 5: 验证 HTTP 服务**

Run: `npm test -- src/main/eventServer.test.ts`

Expected: PASS.

Commit if git exists: `feat: add local event http service`

## Task 8: 实现 CLI 部署和 hook command 构建

**Files:**
- Create: `src/main/cliInstaller.ts`
- Create: `src/main/hooks/commands.ts`
- Create: `src/main/cliInstaller.test.ts`
- Create: `src/main/hooks/commands.test.ts`

- [ ] **Step 1: 写 command 构建测试**

`src/main/hooks/commands.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildHookCommand } from "./commands";

describe("buildHookCommand", () => {
  it("quotes cli path and adds marker", () => {
    expect(buildHookCommand("/Users/me/.mypet/bin/desktop-pet-hook", "codex", "tool.before")).toBe(
      "\"/Users/me/.mypet/bin/desktop-pet-hook\" --agent codex --event tool.before --marker mypet-managed-hook"
    );
  });

  it("includes duration when provided", () => {
    expect(buildHookCommand("/bin/hook", "claude-code", "session.end", 1500)).toBe(
      "\"/bin/hook\" --agent claude-code --event session.end --duration 1500 --marker mypet-managed-hook"
    );
  });
});
```

- [ ] **Step 2: 实现 command 构建**

`src/main/hooks/commands.ts`:

```ts
import type { Agent, MyPetEvent } from "../../shared/protocol";

export const MYPET_MARKER = "mypet-managed-hook";

export function buildHookCommand(cliPath: string, agent: Agent, event: MyPetEvent, duration?: number): string {
  const parts = [
    quote(cliPath),
    "--agent",
    agent,
    "--event",
    event
  ];

  if (duration !== undefined) {
    parts.push("--duration", String(duration));
  }

  parts.push("--marker", MYPET_MARKER);
  return parts.join(" ");
}

function quote(value: string): string {
  return `"${value.replaceAll("\"", "\\\"")}"`;
}
```

- [ ] **Step 3: 写 CLI installer 测试**

`src/main/cliInstaller.test.ts`:

```ts
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths";
import { installCli } from "./cliInstaller";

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
```

- [ ] **Step 4: 实现 CLI installer**

`src/main/cliInstaller.ts`:

```ts
import { chmod, copyFile, mkdir } from "node:fs/promises";
import type { AppPaths } from "./appPaths";

export async function installCli(paths: AppPaths, bundledCliPath: string): Promise<void> {
  await mkdir(paths.binDir, { recursive: true });
  await copyFile(bundledCliPath, paths.cliFile);

  if (process.platform !== "win32") {
    await chmod(paths.cliFile, 0o755);
  }
}
```

- [ ] **Step 5: 验证**

Run: `npm test -- src/main/hooks/commands.test.ts src/main/cliInstaller.test.ts`

Expected: PASS.

Commit if git exists: `feat: add cli install and hook command builder`

## Task 9: 实现 Claude Code hook 合并

**Files:**
- Create: `src/main/hooks/claude.ts`
- Create: `src/main/hooks/claude.test.ts`

- [ ] **Step 1: 写 Claude hook 合并测试**

`src/main/hooks/claude.test.ts`:

```ts
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { installClaudeHooks } from "./claude";

describe("installClaudeHooks", () => {
  it("preserves user hooks and appends mypet hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const settingsPath = join(root, ".claude", "settings.json");
    await mkdir(join(root, ".claude"), { recursive: true });
    await writeFile(settingsPath, JSON.stringify({
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [{ type: "command", command: "echo user hook" }]
          }
        ]
      }
    }));

    await installClaudeHooks(settingsPath, "/tmp/desktop-pet-hook");

    const settings = JSON.parse(await readFile(settingsPath, "utf8"));
    expect(settings.hooks.PreToolUse).toHaveLength(2);
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toBe("echo user hook");
    expect(settings.hooks.PreToolUse[1].hooks[0].command).toContain("mypet-managed-hook");
    expect(settings.hooks.UserPromptSubmit[0].hooks[0].command).toContain("--event user.prompt");
  });

  it("updates existing mypet hook without duplication", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const settingsPath = join(root, ".claude", "settings.json");

    await installClaudeHooks(settingsPath, "/old/hook");
    await installClaudeHooks(settingsPath, "/new/hook");

    const settings = JSON.parse(await readFile(settingsPath, "utf8"));
    const preTool = settings.hooks.PreToolUse;

    expect(preTool).toHaveLength(1);
    expect(preTool[0].hooks[0].command).toContain("\"/new/hook\"");
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/main/hooks/claude.test.ts`

Expected: FAIL because `claude.ts` does not exist.

- [ ] **Step 3: 实现 Claude hook 合并**

`src/main/hooks/claude.ts`:

```ts
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { buildHookCommand, MYPET_MARKER } from "./commands";
import type { MyPetEvent } from "../../shared/protocol";

type ClaudeSettings = {
  hooks?: Record<string, ClaudeMatcherGroup[]>;
  [key: string]: unknown;
};

type ClaudeMatcherGroup = {
  matcher?: string;
  hooks?: Array<{ type: "command"; command: string }>;
  [key: string]: unknown;
};

const CLAUDE_ENTRIES: Array<{ event: string; kind: MyPetEvent }> = [
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "Notification", kind: "session.waiting" },
  { event: "Stop", kind: "session.end" }
];

export async function installClaudeHooks(settingsPath: string, cliPath: string): Promise<void> {
  const settings = await readJson<ClaudeSettings>(settingsPath, { hooks: {} });
  settings.hooks ??= {};

  for (const entry of CLAUDE_ENTRIES) {
    const existing = settings.hooks[entry.event] ?? [];
    const preserved = existing.filter((group) => !groupContainsMarker(group));
    preserved.push({
      matcher: "*",
      hooks: [
        {
          type: "command",
          command: buildHookCommand(cliPath, "claude-code", entry.kind)
        }
      ]
    });
    settings.hooks[entry.event] = preserved;
  }

  await writeJsonAtomic(settingsPath, settings);
}

function groupContainsMarker(group: ClaudeMatcherGroup): boolean {
  return (group.hooks ?? []).some((hook) => hook.command.includes(MYPET_MARKER));
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.mypet.tmp`;
  await writeFile(tempPath, JSON.stringify(value, null, 2));
  await rename(tempPath, path);
}
```

- [ ] **Step 4: 验证 Claude hook 合并**

Run: `npm test -- src/main/hooks/claude.test.ts`

Expected: PASS.

Commit if git exists: `feat: merge claude code hooks`

## Task 10: 实现 Codex hook 合并和 config 检查

**Files:**
- Create: `src/main/hooks/codex.ts`
- Create: `src/main/hooks/codex.test.ts`

- [ ] **Step 1: 写 Codex hook 测试**

`src/main/hooks/codex.test.ts`:

```ts
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { checkCodexHooksEnabled, installCodexHooks } from "./codex";

describe("installCodexHooks", () => {
  it("preserves user hooks and appends mypet hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const hooksPath = join(root, ".codex", "hooks.json");
    await mkdir(join(root, ".codex"), { recursive: true });
    await writeFile(hooksPath, JSON.stringify({
      hooks: {
        PreToolUse: [
          { type: "command", command: "echo user hook" }
        ]
      }
    }));

    await installCodexHooks(hooksPath, "/tmp/desktop-pet-hook");

    const config = JSON.parse(await readFile(hooksPath, "utf8"));
    expect(config.hooks.PreToolUse).toHaveLength(2);
    expect(config.hooks.PreToolUse[0].command).toBe("echo user hook");
    expect(config.hooks.PreToolUse[1].command).toContain("mypet-managed-hook");
    expect(config.hooks.PermissionRequest[0].command).toContain("--event session.waiting");
  });

  it("updates mypet hooks without duplication", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const hooksPath = join(root, ".codex", "hooks.json");

    await installCodexHooks(hooksPath, "/old/hook");
    await installCodexHooks(hooksPath, "/new/hook");

    const config = JSON.parse(await readFile(hooksPath, "utf8"));
    expect(config.hooks.Stop).toHaveLength(1);
    expect(config.hooks.Stop[0].command).toContain("\"/new/hook\"");
  });
});

describe("checkCodexHooksEnabled", () => {
  it("returns false when hooks are explicitly disabled", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");
    await writeFile(configPath, "[features]\nhooks = false\n");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(false);
  });

  it("returns true when config file does not disable hooks", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const configPath = join(root, "config.toml");
    await writeFile(configPath, "[features]\nhooks = true\n");

    await expect(checkCodexHooksEnabled(configPath)).resolves.toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/main/hooks/codex.test.ts`

Expected: FAIL because `codex.ts` does not exist.

- [ ] **Step 3: 实现 Codex hook 合并**

`src/main/hooks/codex.ts`:

```ts
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { buildHookCommand, MYPET_MARKER } from "./commands";
import type { MyPetEvent } from "../../shared/protocol";

type CodexHooksConfig = {
  hooks?: Record<string, CodexHook[]>;
  [key: string]: unknown;
};

type CodexHook = {
  type?: "command";
  command: string;
  [key: string]: unknown;
};

const CODEX_ENTRIES: Array<{ event: string; kind: MyPetEvent }> = [
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "PermissionRequest", kind: "session.waiting" },
  { event: "Stop", kind: "session.end" }
];

export async function installCodexHooks(hooksPath: string, cliPath: string): Promise<void> {
  const config = await readJson<CodexHooksConfig>(hooksPath, { hooks: {} });
  config.hooks ??= {};

  for (const entry of CODEX_ENTRIES) {
    const existing = config.hooks[entry.event] ?? [];
    const preserved = existing.filter((hook) => !hook.command.includes(MYPET_MARKER));
    preserved.push({
      type: "command",
      command: buildHookCommand(cliPath, "codex", entry.kind)
    });
    config.hooks[entry.event] = preserved;
  }

  await writeJsonAtomic(hooksPath, config);
}

export async function checkCodexHooksEnabled(configPath: string): Promise<boolean> {
  try {
    const text = await readFile(configPath, "utf8");
    return !/\[features\][\s\S]*?^\s*hooks\s*=\s*false\s*$/m.test(text);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return true;
    }
    throw error;
  }
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.mypet.tmp`;
  await writeFile(tempPath, JSON.stringify(value, null, 2));
  await rename(tempPath, path);
}
```

- [ ] **Step 4: 验证 Codex hook 合并**

Run: `npm test -- src/main/hooks/codex.test.ts`

Expected: PASS.

Commit if git exists: `feat: merge codex hooks`

## Task 11: 实现健康检查

**Files:**
- Create: `src/main/health.ts`
- Create: `src/main/health.test.ts`

- [ ] **Step 1: 写健康检查测试**

`src/main/health.test.ts`:

```ts
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths";
import { runHealthCheck } from "./health";

describe("runHealthCheck", () => {
  it("reports token, port, cli, hooks, and logs", async () => {
    const root = await mkdtemp(join(tmpdir(), "mypet-"));
    const paths = createAppPaths(join(root, ".mypet"), process.cwd());
    await mkdir(paths.binDir, { recursive: true });
    await mkdir(paths.logsDir, { recursive: true });
    await mkdir(join(root, ".claude"), { recursive: true });
    await mkdir(join(root, ".codex"), { recursive: true });

    await writeFile(paths.tokenFile, "token");
    await writeFile(paths.portFile, "17891");
    await writeFile(paths.cliFile, "cli");
    await writeFile(join(root, ".claude", "settings.json"), JSON.stringify({
      hooks: {
        Stop: [{ matcher: "*", hooks: [{ type: "command", command: "desktop-pet-hook --marker mypet-managed-hook" }] }]
      }
    }));
    await writeFile(join(root, ".codex", "hooks.json"), JSON.stringify({
      hooks: {
        Stop: [{ type: "command", command: "desktop-pet-hook --marker mypet-managed-hook" }]
      }
    }));

    const result = await runHealthCheck({
      paths,
      claudeSettingsPath: join(root, ".claude", "settings.json"),
      codexHooksPath: join(root, ".codex", "hooks.json"),
      codexConfigPath: join(root, ".codex", "config.toml"),
      servicePort: 17891,
      checkHttp: async () => true
    });

    expect(result.items.find((item) => item.id === "token")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "claude-hooks")?.ok).toBe(true);
    expect(result.items.find((item) => item.id === "codex-hooks")?.ok).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- src/main/health.test.ts`

Expected: FAIL because `health.ts` does not exist.

- [ ] **Step 3: 实现健康检查**

`src/main/health.ts`:

```ts
import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import type { AppPaths } from "./appPaths";
import { MYPET_MARKER } from "./hooks/commands";
import { checkCodexHooksEnabled } from "./hooks/codex";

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

type HealthOptions = {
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
```

- [ ] **Step 4: 验证健康检查**

Run: `npm test -- src/main/health.test.ts`

Expected: PASS.

Commit if git exists: `feat: add desktop pet health checks`

## Task 12: 实现 Electron 窗口和 IPC

**Files:**
- Create: `src/main/windows.ts`
- Create: `src/main/windows.test.ts`
- Create: `src/main/ipc.ts`
- Create: `src/main/ipc.test.ts`
- Create: `src/preload/control.ts`
- Create: `src/preload/control.test.ts`
- Create: `src/preload/pet.ts`
- Create: `src/preload/pet.test.ts`

- [ ] **Step 1: 写窗口、IPC、preload 测试**

`src/main/windows.test.ts`:

- Mock `BrowserWindow` 和 `screen`
- 验证控制窗口尺寸、标题、preload 路径
- 验证宠物窗口透明、无边框、置顶、尺寸 `192x208`
- 验证 `petVisible: false` 时调用 `pet.hide()`
- 验证生产模式加载 `dist-renderer/.../index.html`
- 验证 `MYPET_DEV_SERVER_URL` 存在时加载 dev server URL
- 验证默认宠物位置是屏幕右下角，留 24px 边距

`src/main/ipc.test.ts`:

- Mock `ipcMain.handle` 和 `shell.openPath`
- 验证 `control:get-status` 返回 `petVisible/currentState/hookWarning`
- 验证 `control:toggle-pet` 显示/隐藏宠物窗口并写入 config
- 验证 `control:health-check` 返回注入的健康检查结果
- 验证 `control:open-logs` 打开日志目录
- 验证 `pet:get-asset-path` 返回 spritesheet 的 `file://` URL
- 验证宠物窗口 `moved` 后保存 `petWindow`
- 验证 `broadcastPetState` 向 pet renderer 发送 `pet:state`

`src/preload/control.test.ts`:

- Mock `contextBridge` 和 `ipcRenderer`
- 验证 `window.mypet` 暴露：
  - `getStatus -> control:get-status`
  - `togglePet -> control:toggle-pet`
  - `healthCheck -> control:health-check`
  - `openLogs -> control:open-logs`

`src/preload/pet.test.ts`:

- Mock `contextBridge` 和 `ipcRenderer`
- 验证 `window.mypetPet.getAssetPath -> pet:get-asset-path`
- 验证 `window.mypetPet.onStateChange` 监听 `pet:state`
- 验证返回的 unsubscribe 会调用 `ipcRenderer.off`

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
npm test -- src/main/windows.test.ts src/main/ipc.test.ts src/preload/control.test.ts src/preload/pet.test.ts
```

Expected: FAIL because `windows.ts` / `ipc.ts` / preload files do not exist.

- [ ] **Step 3: 创建 preload API 类型和实现**

`src/preload/control.ts`:

```ts
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("mypet", {
  getStatus: () => ipcRenderer.invoke("control:get-status"),
  togglePet: () => ipcRenderer.invoke("control:toggle-pet"),
  healthCheck: () => ipcRenderer.invoke("control:health-check"),
  openLogs: () => ipcRenderer.invoke("control:open-logs")
});
```

`src/preload/pet.ts`:

```ts
import { contextBridge, ipcRenderer } from "electron";
import type { IpcRendererEvent } from "electron";

contextBridge.exposeInMainWorld("mypetPet", {
  onStateChange: (callback: (state: string) => void) => {
    const listener = (_event: IpcRendererEvent, state: string) => callback(state);
    ipcRenderer.on("pet:state", listener);
    return () => ipcRenderer.off("pet:state", listener);
  },
  getAssetPath: () => ipcRenderer.invoke("pet:get-asset-path")
});
```

- [ ] **Step 4: 实现窗口创建**

`src/main/windows.ts`:

```ts
import { BrowserWindow, screen } from "electron";
import { join, resolve } from "node:path";
import type { AppPaths } from "./appPaths.js";
import type { AppConfig } from "./userFiles.js";

export type AppWindows = {
  control: BrowserWindow;
  pet: BrowserWindow;
};

export function createWindows(_paths: AppPaths, config: AppConfig): AppWindows {
  const control = new BrowserWindow({
    width: 420,
    height: 360,
    title: "MyPet 控制台",
    webPreferences: {
      preload: resolve("dist-main/src/preload/control.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const petPosition = config.petWindow ?? defaultPetPosition();
  const pet = new BrowserWindow({
    x: petPosition.x,
    y: petPosition.y,
    width: 192,
    height: 208,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: resolve("dist-main/src/preload/pet.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devServer = process.env.MYPET_DEV_SERVER_URL;
  if (devServer) {
    void control.loadURL(`${devServer}/src/renderer/control/index.html`);
    void pet.loadURL(`${devServer}/src/renderer/pet/index.html`);
  } else {
    void control.loadFile(join("dist-renderer", "src", "renderer", "control", "index.html"));
    void pet.loadFile(join("dist-renderer", "src", "renderer", "pet", "index.html"));
  }

  if (config.petVisible === false) {
    pet.hide();
  }

  return { control, pet };
}

function defaultPetPosition(): { x: number; y: number } {
  const area = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.max(area.x, area.x + area.width - 192 - 24),
    y: Math.max(area.y, area.y + area.height - 208 - 24)
  };
}
```

- [ ] **Step 5: 实现 IPC 注册**

`src/main/ipc.ts`:

```ts
import { ipcMain, shell } from "electron";
import { pathToFileURL } from "node:url";
import type { AppPaths } from "./appPaths.js";
import type { HealthResult } from "./health.js";
import type { AppConfig } from "./userFiles.js";
import { saveConfig } from "./userFiles.js";
import type { AppWindows } from "./windows.js";
import type { PetState } from "../shared/protocol.js";

export type IpcContext = {
  paths: AppPaths;
  windows: AppWindows;
  config: AppConfig;
  getCurrentState: () => PetState;
  getHookWarning: () => string | undefined;
  runHealthCheck: () => Promise<HealthResult>;
};

export function registerIpc(context: IpcContext): void {
  ipcMain.handle("control:get-status", () => ({
    petVisible: context.windows.pet.isVisible(),
    currentState: context.getCurrentState(),
    hookWarning: context.getHookWarning()
  }));

  ipcMain.handle("control:toggle-pet", async () => {
    if (context.windows.pet.isVisible()) {
      context.windows.pet.hide();
      context.config.petVisible = false;
    } else {
      context.windows.pet.show();
      context.config.petVisible = true;
    }
    await saveConfig(context.paths, context.config);
    return { petVisible: context.windows.pet.isVisible() };
  });

  ipcMain.handle("control:health-check", () => context.runHealthCheck());
  ipcMain.handle("control:open-logs", () => shell.openPath(context.paths.logsDir));
  ipcMain.handle("pet:get-asset-path", () => pathToFileURL(context.paths.kunSpritesheet).toString());

  context.windows.pet.on("moved", async () => {
    const [x = 0, y = 0] = context.windows.pet.getPosition();
    context.config.petWindow = { x, y };
    await saveConfig(context.paths, context.config);
  });
}

export function broadcastPetState(windows: AppWindows, state: PetState): void {
  windows.pet.webContents.send("pet:state", state);
}
```

- [ ] **Step 6: 验证 Task 12 定向测试**

Run:

```bash
npm test -- src/main/windows.test.ts src/main/ipc.test.ts src/preload/control.test.ts src/preload/pet.test.ts
```

Expected: PASS.

- [ ] **Step 7: 验证类型和主进程构建**

Run:

```bash
npm run typecheck
npm run build:main
```

Expected: PASS.

- [ ] **Step 8: 验证回归**

Run:

```bash
npm test
npm run build:cli
```

Expected: PASS.

Commit if git exists: `feat: add electron windows and ipc`

## Task 13: 实现宠物 renderer 动画

**Files:**
- Create: `src/renderer/pet/main.ts`
- Create: `src/renderer/pet/main.test.ts`

- [ ] **Step 1: 写动画控制测试**

`src/renderer/pet/main.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getFrameSourceRect } from "./main";

describe("getFrameSourceRect", () => {
  it("returns source rectangle for row and column", () => {
    expect(getFrameSourceRect(7, 2)).toEqual({
      sx: 384,
      sy: 1456,
      sw: 192,
      sh: 208
    });
  });
});
```

- [ ] **Step 2: 实现宠物 renderer**

`src/renderer/pet/main.ts`:

```ts
import { expandFrames, FRAME_HEIGHT, FRAME_WIDTH, STATES } from "../../shared/animation";
import { PetStateSchema, type PetState } from "../../shared/protocol";

declare global {
  interface Window {
    mypetPet?: {
      onStateChange(callback: (state: string) => void): () => void;
      getAssetPath(): Promise<string>;
    };
  }
}

export function getFrameSourceRect(row: number, column: number) {
  return {
    sx: column * FRAME_WIDTH,
    sy: row * FRAME_HEIGHT,
    sw: FRAME_WIDTH,
    sh: FRAME_HEIGHT
  };
}

class PetAnimator {
  private state: PetState = "idle";
  private frameIndex = 0;
  private timer: number | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement
  ) {}

  start(): void {
    this.playState("idle");
  }

  playState(state: PetState): void {
    this.state = state;
    this.frameIndex = 0;
    this.drawAndSchedule();
  }

  private drawAndSchedule(): void {
    if (this.timer !== undefined) {
      window.clearTimeout(this.timer);
    }

    const config = STATES[this.state];
    const frames = expandFrames(config);
    const frame = frames[this.frameIndex] ?? frames[0];
    const ctx = this.canvas.getContext("2d");

    if (!ctx || !frame) {
      return;
    }

    const rect = getFrameSourceRect(config.row, frame.c);
    ctx.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.drawImage(this.image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);

    this.frameIndex = (this.frameIndex + 1) % frames.length;
    this.timer = window.setTimeout(() => this.drawAndSchedule(), frame.d);
  }
}

async function main(): Promise<void> {
  document.body.style.margin = "0";
  document.body.style.overflow = "hidden";
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";

  const canvas = document.querySelector<HTMLCanvasElement>("#pet");
  if (!canvas) {
    throw new Error("missing pet canvas");
  }

  const image = new Image();
  image.src = window.mypetPet ? await window.mypetPet.getAssetPath() : "/assets/pets/kun/spritesheet.webp";
  await image.decode();

  const animator = new PetAnimator(canvas, image);
  animator.start();

  window.mypetPet?.onStateChange((rawState) => {
    const parsed = PetStateSchema.safeParse(rawState);
    if (parsed.success) {
      animator.playState(parsed.data);
    }
  });
}

if (typeof document !== "undefined") {
  void main();
}
```

- [ ] **Step 3: 验证 renderer 单元测试**

Run: `npm test -- src/renderer/pet/main.test.ts`

Expected: PASS.

Commit if git exists: `feat: render pet spritesheet animation`

## Task 14: 实现控制窗口 renderer

**Files:**
- Create: `src/renderer/control/main.ts`

- [ ] **Step 1: 实现控制窗口 UI**

`src/renderer/control/main.ts`:

```ts
type HealthItem = {
  id: string;
  label: string;
  ok: boolean;
  message: string;
};

type Status = {
  petVisible: boolean;
  currentState: string;
  hookWarning?: string;
};

declare global {
  interface Window {
    mypet?: {
      getStatus(): Promise<Status>;
      togglePet(): Promise<{ petVisible: boolean }>;
      healthCheck(): Promise<{ ok: boolean; items: HealthItem[] }>;
      openLogs(): Promise<void>;
    };
  }
}

const root = document.querySelector<HTMLElement>("#app");
if (!root) {
  throw new Error("missing control app root");
}

root.innerHTML = `
  <style>
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #172026;
      background: #f5f7f9;
    }
    .shell {
      padding: 20px;
      display: grid;
      gap: 16px;
    }
    .title {
      font-size: 20px;
      font-weight: 700;
    }
    .warning {
      display: none;
      padding: 10px 12px;
      border: 1px solid #d99b22;
      background: #fff7e6;
      border-radius: 6px;
      color: #6f4700;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    button {
      border: 1px solid #c9d2dc;
      background: #ffffff;
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 13px;
      cursor: pointer;
    }
    button:hover {
      background: #eef3f7;
    }
    .status, .health {
      font-size: 13px;
      line-height: 1.5;
    }
    .health-item {
      display: grid;
      grid-template-columns: 18px 1fr;
      gap: 8px;
      align-items: start;
      padding: 4px 0;
    }
  </style>
  <section class="shell">
    <div class="title">MyPet 控制台</div>
    <div id="warning" class="warning"></div>
    <div id="status" class="status"></div>
    <div class="actions">
      <button id="toggle">显示/隐藏宠物</button>
      <button id="health">健康检查</button>
      <button id="logs">打开日志目录</button>
    </div>
    <div id="health-output" class="health"></div>
  </section>
`;

const warning = document.querySelector<HTMLElement>("#warning")!;
const statusView = document.querySelector<HTMLElement>("#status")!;
const healthOutput = document.querySelector<HTMLElement>("#health-output")!;
const toggleButton = document.querySelector<HTMLButtonElement>("#toggle")!;
const healthButton = document.querySelector<HTMLButtonElement>("#health")!;
const logsButton = document.querySelector<HTMLButtonElement>("#logs")!;

async function refreshStatus(): Promise<void> {
  const status = await window.mypet?.getStatus();
  if (!status) {
    return;
  }

  statusView.textContent = `宠物：${status.petVisible ? "显示" : "隐藏"}，当前状态：${status.currentState}`;
  warning.style.display = status.hookWarning ? "block" : "none";
  warning.textContent = status.hookWarning ?? "";
}

toggleButton.addEventListener("click", async () => {
  await window.mypet?.togglePet();
  await refreshStatus();
});

healthButton.addEventListener("click", async () => {
  const result = await window.mypet?.healthCheck();
  if (!result) {
    return;
  }

  healthOutput.innerHTML = result.items
    .map((item) => `<div class="health-item"><span>${item.ok ? "OK" : "!!"}</span><span>${item.label}: ${item.message}</span></div>`)
    .join("");
});

logsButton.addEventListener("click", () => {
  void window.mypet?.openLogs();
});

void refreshStatus();
```

- [ ] **Step 2: 验证控制窗口类型**

Run: `npm run typecheck`

Expected: PASS.

Commit if git exists: `feat: add control window renderer`

## Task 15: 实现 Electron 主入口编排

**Files:**
- Create: `src/main/index.ts`

- [ ] **Step 1: 实现主入口**

`src/main/index.ts`:

```ts
import { app } from "electron";
import { once } from "node:events";
import { createServer as createNetServer } from "node:net";
import { join } from "node:path";
import { createAppPaths } from "./appPaths";
import { createLogger } from "./logger";
import { ensurePortFile, ensureTokenFile, ensureUserDirs, loadConfig } from "./userFiles";
import { installCli } from "./cliInstaller";
import { installClaudeHooks } from "./hooks/claude";
import { installCodexHooks } from "./hooks/codex";
import { createEventServer } from "./eventServer";
import { StateQueue } from "./stateQueue";
import { createWindows } from "./windows";
import { broadcastPetState, registerIpc } from "./ipc";
import { runHealthCheck } from "./health";

let hookWarning: string | undefined;

async function bootstrap(): Promise<void> {
  await app.whenReady();

  const paths = createAppPaths();
  await ensureUserDirs(paths);
  const logger = createLogger(paths);
  await logger.info("app starting");

  const token = await ensureTokenFile(paths);
  const config = await loadConfig(paths);

  const bundledCli = join(process.cwd(), "dist-cli", process.platform === "win32" ? "desktop-pet-hook.exe" : "desktop-pet-hook");
  try {
    await installCli(paths, bundledCli);
    await installClaudeHooks(join(app.getPath("home"), ".claude", "settings.json"), paths.cliFile);
    await installCodexHooks(join(app.getPath("home"), ".codex", "hooks.json"), paths.cliFile);
  } catch (error) {
    hookWarning = "Hooks need attention";
    await logger.warn("hook or cli setup failed", { error: String(error) });
  }

  const windows = createWindows(paths, config);
  const queue = new StateQueue((state) => broadcastPetState(windows, state), 250);
  const port = await findAvailablePort(17891);
  const server = createEventServer({
    token,
    logger,
    onEvent: (state, request) => queue.enqueue(state, request.duration)
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  await ensurePortFile(paths, port);
  await logger.info("http server listening", { port });

  registerIpc({
    paths,
    windows,
    config,
    getCurrentState: () => queue.getCurrent(),
    getHookWarning: () => hookWarning,
    runHealthCheck: () =>
      runHealthCheck({
        paths,
        claudeSettingsPath: join(app.getPath("home"), ".claude", "settings.json"),
        codexHooksPath: join(app.getPath("home"), ".codex", "hooks.json"),
        codexConfigPath: join(app.getPath("home"), ".codex", "config.toml"),
        servicePort: port,
        checkHttp: async () => {
          try {
            const response = await fetch(`http://127.0.0.1:${port}/v1/events`, {
              method: "POST",
              headers: { "X-Mypet-Token": "health-check" },
              body: "{}"
            });
            return response.status === 401;
          } catch {
            return false;
          }
        }
      })
  });

  app.on("before-quit", () => {
    queue.dispose();
    server.close();
  });
}

async function findAvailablePort(startPort: number): Promise<number> {
  for (let port = startPort; port < startPort + 100; port += 1) {
    const ok = await canListen(port);
    if (ok) {
      return port;
    }
  }
  throw new Error("no available port found");
}

async function canListen(port: number): Promise<boolean> {
  const server = createNetServer();
  server.listen(port, "127.0.0.1");
  const result = await Promise.race([
    once(server, "listening").then(() => true),
    once(server, "error").then(() => false)
  ]);
  if (result) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  return result;
}

void bootstrap().catch((error) => {
  console.error(error);
  app.quit();
});
```

- [ ] **Step 2: 验证 main 构建**

Run: `npm run build:main`

Expected: `dist-main/index.js`, `dist-main/src/preload/control.js`, and `dist-main/src/preload/pet.js` are created.

- [ ] **Step 3: 验证主入口类型**

Run: `npm run typecheck`

Expected: PASS.

Commit if git exists: `feat: wire desktop pet main process`

## Task 16: 运行端到端开发验证

**Files:**
- Modify only if verification exposes bugs in files from earlier tasks.

- [ ] **Step 1: 构建 CLI**

Run: `npm run build:cli`

Expected: `dist-cli/desktop-pet-hook` or `dist-cli/desktop-pet-hook.exe` exists.

- [ ] **Step 2: 运行所有单元测试**

Run: `npm test`

Expected: PASS.

- [ ] **Step 3: 类型检查**

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 4: 启动开发应用**

Run: `npm run dev`

Expected:

- 控制窗口打开。
- 透明宠物窗口打开，尺寸为 `192x208`。
- `~/.mypet/token` exists.
- `~/.mypet/port` exists.
- `~/.mypet/bin/desktop-pet-hook` exists.
- `~/.mypet/logs/app.log` contains startup logs.

- [ ] **Step 5: 手动触发 CLI 事件**

Run:

```bash
~/.mypet/bin/desktop-pet-hook --agent codex --event user.prompt
```

Expected: 宠物切换到 `jumping`。

Run:

```bash
~/.mypet/bin/desktop-pet-hook --agent codex --event tool.before
```

Expected: 宠物切换到 `running`。

Run:

```bash
~/.mypet/bin/desktop-pet-hook --agent codex --event tool.after
```

Expected: 宠物切换到 `idle`。

- [ ] **Step 6: 检查 hook 配置**

Run:

```bash
rg -n "mypet-managed-hook" ~/.claude/settings.json ~/.codex/hooks.json
```

Expected: both files contain MyPet hook commands with `~/.mypet/bin/desktop-pet-hook`.

- [ ] **Step 7: 检查健康检查**

Click `健康检查` in the control window.

Expected:

- token ok
- port ok
- CLI ok
- HTTP ok
- log directory ok
- Claude hook installed if config file is writable
- Codex hook installed if config file is writable
- Codex config warning only if hooks are explicitly disabled

Commit if git exists: `test: verify desktop pet mvp flow`

## Self-Review

- Spec coverage:
  - Electron app, two windows, transparent pet window: covered by Tasks 12, 13, 14, 15.
  - Go CLI and stable user path deployment: covered by Tasks 4 and 8.
  - Automatic hook install/repair for Claude Code and Codex: covered by Tasks 9, 10, 15.
  - Token, port, logs, config under `~/.mypet`: covered by Task 5.
  - HTTP API, token header, validation, rate limiting: covered by Tasks 3, 6, 7.
  - State mapping and queue: covered by Tasks 3 and 6.
  - Kun spritesheet assets and animation config: covered by Tasks 2, 3, 13.
  - Control window scope: covered by Task 14.
  - Development-only verification: covered by Task 16.
- 占位内容扫描:
  - 没有遗留占位标记或未说明清楚的实现步骤。
  - Each code-producing step includes concrete file content or exact replacement text.
- Type consistency:
  - Shared protocol uses `Agent`, `MyPetEvent`, `PetState`, and `EventRequest` consistently.
  - CLI arguments match HTTP request schema.
  - Hook command builder uses the same marker string as hook managers and health checks.
