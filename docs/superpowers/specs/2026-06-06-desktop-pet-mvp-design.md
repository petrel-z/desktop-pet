# 桌面宠物 MVP 设计

## 目标

实现一个跨平台桌面宠物，让它可以响应 Claude Code 和 Codex 的 hook 事件。第一版是本地开发 MVP：应用需要能在本地运行，启动时自动安装或修复全局 hooks，渲染内置的 `kun` 宠物 spritesheet，并且在任何失败情况下都不能影响用户正常使用 agent。

## 功能目标

- 提供一个 Electron 桌面应用，包含普通控制窗口和透明置顶宠物窗口。
- 使用 Go 编写轻量 CLI：`desktop-pet-hook`，作为 agent hook 实际执行的命令。
- 应用启动时自动安装或修复 Claude Code 和 Codex 的全局 hook 配置。
- 提供本地 HTTP 事件接口，包含 token 鉴权、令牌桶限流、参数校验和状态队列。
- 使用 `192x208` 的原始单帧尺寸渲染 `kun` 宠物 spritesheet。
- MVP 只面向本地开发运行，不做安装包、签名、自动更新或正式发布流程。

## 非目标

- MVP 不做应用安装包或正式打包发布。
- 不做开机自启动。
- 不做多宠物扫描、导入或样式切换。
- 不做点击穿透模式，也不做点击穿透开关。
- 控制窗口不提供 hook 安装、更新或卸载按钮；hook 安装在应用启动时自动执行。
- 健康检查只展示结果，不提供一键修复。

## 整体架构

MyPet 由一个 Electron 应用和一个 Go CLI 组成。

Electron 主进程负责：

- 初始化 `~/.mypet` 本地目录
- 管理 token 和 port 文件
- 启动本地 HTTP 服务
- 执行限流和事件参数校验
- 执行事件到宠物状态的映射
- 管理状态队列
- 自动部署 CLI
- 自动安装或修复全局 hooks
- 写日志和日志轮转
- 管理控制窗口和宠物窗口生命周期
- 管理控制窗口与宠物渲染窗口之间的 IPC

控制窗口是普通应用窗口，MVP 只提供三个操作：

- 显示或隐藏宠物
- 执行健康检查
- 打开日志目录

宠物窗口是透明、无边框、始终置顶窗口。窗口固定为 `192x208`，可以拖动，并记住上次位置。第一次启动时默认放在主屏幕右下角。

Go CLI 会被安装到稳定的用户路径：

```text
~/.mypet/bin/desktop-pet-hook
```

Agent hook 调用这个 CLI，而不是在 hook 配置里直接写 raw `curl`。CLI 读取 `~/.mypet/token` 和 `~/.mypet/port`，发送本地 HTTP 请求，然后静默退出。失败时不能影响 Claude Code 或 Codex。

运行链路：

```text
Claude Code / Codex 原生 hook
  -> ~/.mypet/bin/desktop-pet-hook --agent ... --event ...
  -> POST http://127.0.0.1:<port>/v1/events
  -> token 校验 / 限流 / 请求校验
  -> MyPet event 映射成 pet state
  -> 状态队列
  -> 透明宠物窗口播放动画
```

## 用户数据目录

应用创建和管理：

```text
~/.mypet/
  token
  port
  config.json
  bin/
    desktop-pet-hook
  logs/
    app.log
```

`token` 保存首次启动时生成的随机密钥。在 macOS 和 Linux 上，应尽量设置为 `0600` 权限。

`port` 保存应用当前运行时实际监听的端口。

`config.json` 保存轻量应用偏好，例如宠物窗口上次位置。

`logs/app.log` 保存应用日志。如果日志超过约 `1MB`，轮转为 `app.log.1`。

内置宠物素材不放在 `~/.mypet` 中。MVP 将素材放在项目和应用资源目录中：

```text
assets/pets/kun/pet.json
assets/pets/kun/spritesheet.webp
```

## CLI 设计

hook CLI 使用 Go 编写，并为不同平台编译成小型原生二进制。

支持参数：

```text
desktop-pet-hook
  --agent claude-code|codex
  --event tool.before|tool.after|session.end|session.error|session.waiting|user.prompt
  --duration <milliseconds>
  --marker mypet-managed-hook
```

`--duration` 可选。`--marker` 也可选，并且会被 CLI 忽略；它只用于在不适合写结构化 metadata 的 hook schema 中留下稳定标识。

CLI 行为：

- 从 `~/.mypet/token` 读取 token
- 从 `~/.mypet/port` 读取端口
- 向 `127.0.0.1:<port>` 发送 `POST /v1/events`
- 设置较短 HTTP 超时
- 默认不输出内容
- 即使应用未运行或请求失败，也返回成功
- 永远不能阻塞或破坏 agent 的正常流程
- 忽略只用于 hook 管理的 MyPet marker 信息

Electron 应用启动时会部署或更新 CLI：将应用内置的 CLI 二进制复制到 `~/.mypet/bin/desktop-pet-hook`。hook 文件使用这个稳定绝对路径，不依赖 `PATH`。

## Hook 管理

Electron 应用启动时自动安装 hooks。安装过程必须幂等：

- 如果 MyPet hooks 已存在，则更新或修复
- 如果 MyPet hooks 不存在，则添加
- 永远不覆盖用户自己管理的 hooks
- 永远不重复追加 MyPet hooks

MVP 固定管理这些路径：

```text
~/.claude/settings.json
~/.codex/hooks.json
~/.codex/config.toml
```

MVP 不支持用户自定义这些路径。

如果 hook 配置文件不存在，MyPet 创建该 agent 对应的最小有效配置文件。如果文件存在但无法解析，MyPet 不覆盖它；只提示 hook setup warning，并把解析错误写入日志。

MyPet 使用这个 marker 标记自己管理的 hook 条目：

```text
mypet-managed-hook
```

该 marker 用于更新、修复和未来卸载 MyPet 管理的条目。没有这个 marker 的用户条目必须保留。

如果 agent hook schema 支持结构化 metadata，MyPet 可以使用 `id` 或 `metadata.managedBy` 等字段。如果额外字段不安全，则在 command 字符串中加入 `--marker mypet-managed-hook`，并由 CLI 忽略该参数。

合并算法：

```text
读取已有配置
  -> 确保目标 hook event 容器存在
  -> 删除或替换该 event 下包含 mypet-managed-hook 的旧 MyPet 条目
  -> 保留所有非 MyPet 条目
  -> 追加当前版本的 MyPet 条目
  -> 原子写回配置文件
```

Claude Code adapter：

```ts
[
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "Notification", kind: "session.waiting" },
  { event: "Stop", kind: "session.end" }
]
```

Codex adapter：

```ts
[
  { event: "UserPromptSubmit", kind: "user.prompt" },
  { event: "PreToolUse", kind: "tool.before" },
  { event: "PostToolUse", kind: "tool.after" },
  { event: "PermissionRequest", kind: "session.waiting" },
  { event: "Stop", kind: "session.end" }
]
```

`session.error` 是 MyPet 支持的内部事件，但 MVP 不要求每个 agent adapter 都提供原生错误 hook。如果某个 agent 没有对应 hook，就不安装该事件。

同一个 Claude Code 或 Codex 事件可能有多个匹配 hook 同时运行。MyPet 不依赖 hook 执行顺序。MyPet hook 只是旁路通知：发送事件给本地服务，然后成功退出。

对于 Codex，如果 `~/.codex/config.toml` 中显式关闭 hooks，例如 `[features].hooks = false`，健康检查要提示 warning。MVP 不强行覆盖用户关闭 hooks 的选择。

如果自动安装或修复 hook 失败，应用继续运行。控制窗口显示非阻塞提示，例如 `Hooks need attention`，并将失败原因写入日志。

## HTTP API

本地服务只监听 loopback：

```text
127.0.0.1:<port>
```

端口策略：

- 优先尝试 `17891`
- 如果不可用，查找下一个可用端口
- 将实际端口写入 `~/.mypet/port`

接口：

```text
POST /v1/events
```

请求头：

```text
X-Mypet-Token: <token>
Content-Type: application/json
```

请求体：

```ts
{
  agent: "claude-code" | "codex",
  event:
    | "tool.before"
    | "tool.after"
    | "session.end"
    | "session.error"
    | "session.waiting"
    | "user.prompt",
  duration?: number
}
```

`duration` 单位为毫秒。有效范围：

```text
250 <= duration <= 60000
```

成功响应示例：

```json
{
  "ok": true,
  "accepted": true,
  "agent": "codex",
  "event": "tool.before",
  "state": "running",
  "queued": true
}
```

错误响应：

- token 缺失或错误：`401`
- 请求体非法：`400`
- 触发限流：`429`

所有接受和拒绝的请求都要写日志。

## 限流

服务使用令牌桶限流：

```text
rate: 10 requests per second
capacity: 20 requests
```

超过限制的请求返回 `429`，且不进入状态队列。这些默认值后续应该可配置，并允许用户增大。

## Event 到 State 映射

MVP 将 MyPet 事件映射成宠物状态：

```json
{
  "tool.before": "running",
  "tool.after": "idle",
  "session.end": "waving",
  "session.error": "failed",
  "session.waiting": "waiting",
  "user.prompt": "jumping"
}
```

渲染器支持所有素材状态，即使 MVP hooks 不会全部触发：

```text
idle
running-right
running-left
waving
jumping
failed
waiting
running
review
```

## 状态队列

状态队列的作用是让快速连续的状态变化可见，避免新状态瞬间覆盖旧状态。

规则：

- 接受的事件映射为状态后，按到达顺序处理
- 每个状态至少展示 `250ms`
- 如果新状态和当前状态相同，不重复入队，只刷新当前状态的计时
- 如果传入 `duration`，到期后切回 `idle`
- `duration` 严格按时间生效，不等待动画循环播放完
- 如果没有传 `duration`，状态保持到下一个事件改变它

`tool.before` 不设置特殊超时。如果 `tool.before` 将状态切到 `running`，但后续没有事件到达，宠物会一直保持 `running`。

## 宠物渲染

MVP 只使用内置 `kun` 宠物。

spritesheet 规格：

```text
atlas: 1536 x 1872
grid: 8 columns x 9 rows
frame: 192 x 208
window: 192 x 208
scale: 1
```

状态帧配置：

```ts
const STATES = {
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
  "running-left":  { row: 2, count: 8, dur: 120, last: 220 },
  waving:          { row: 3, count: 4, dur: 140, last: 280 },
  jumping:         { row: 4, count: 5, dur: 140, last: 280 },
  failed:          { row: 5, count: 8, dur: 140, last: 240 },
  waiting:         { row: 6, count: 6, dur: 150, last: 260 },
  running:         { row: 7, count: 6, dur: 120, last: 220 },
  review:          { row: 8, count: 6, dur: 150, last: 280 }
};
```

渲染行为：

- 使用 canvas 绘制帧
- 显式 `frames` 数组直接指定列号和持续时间
- 简写配置从 `0..count-1` 展开帧
- `dur` 用于普通帧
- 如果存在 `last`，则最后一帧使用 `last`
- `slow` 会将该状态每一帧的持续时间乘以对应倍率
- 状态切换时从该状态第 0 帧重新播放
- 动画循环播放，直到状态队列切换到新状态

## 控制窗口

控制窗口只有 MVP 控件：

- 显示或隐藏宠物
- 健康检查
- 打开日志目录

如果启动时 hook 或 CLI 设置需要注意，控制窗口显示非阻塞提示。

## 健康检查

健康检查展示：

- `~/.mypet/token` 是否存在
- `~/.mypet/port` 是否存在
- HTTP 服务是否可本地访问
- `~/.mypet/bin/desktop-pet-hook` 是否存在且可执行
- Claude Code hook 是否已安装
- Codex hook 是否已安装
- Codex hooks 是否没有被 `~/.codex/config.toml` 禁用
- 日志目录是否可写

MVP 的健康检查是只读的，不包含一键修复。

## 日志

日志写入：

```text
~/.mypet/logs/app.log
```

日志内容包括：

- 应用启动和关闭
- 选择的端口
- token 文件创建或复用
- CLI 部署或更新
- hook 安装或修复
- hook 安装失败
- 健康检查结果
- HTTP 请求接受和拒绝
- 限流
- 参数校验失败
- 状态变化

当 `app.log` 超过约 `1MB` 时，轮转为 `app.log.1`。

## 开发版 MVP 范围

第一版只需要能在开发环境运行：

- 本地 Electron 应用启动
- 本地 Go CLI 构建
- CLI 部署到 `~/.mypet/bin`
- 自动安装或修复 hooks
- HTTP 服务和宠物动画
- 控制窗口 MVP 操作

第一版不做安装包、签名、自动更新或正式分发。

