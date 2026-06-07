# MyPet 架构设计

## 架构目标

MyPet 是一个通过 Claude Code 和 Codex hooks 驱动的桌面宠物应用。架构目标是把 hook 热路径、桌面应用生命周期、HTTP 安全边界、状态调度和动画渲染拆清楚，让 MVP 能快速落地，同时保留后续支持多宠物、更多 agent 和正式打包分发的空间。

核心原则：

- hook 触发不能阻塞或破坏 agent 正常工作
- 本地服务只监听 `127.0.0.1`
- hook 配置只调用稳定 CLI，不暴露 token 和端口细节
- Electron 主进程负责状态与副作用，renderer 只负责 UI 和动画
- 用户数据、应用内置资源、agent 配置文件分开管理

## 系统边界

```mermaid
flowchart LR
  Agent["Claude Code / Codex"] --> Hook["Agent 原生 hook"]
  Hook --> CLI["desktop-pet-hook<br/>Go CLI"]
  CLI --> HTTP["127.0.0.1:&lt;port&gt;<br/>POST /v1/events"]
  HTTP --> Main["Electron 主进程"]
  Main --> Queue["状态队列"]
  Queue --> Pet["宠物渲染窗口<br/>Canvas spritesheet"]
  Main --> Control["控制窗口"]
  Main --> Files["~/.mypet"]
  Main --> AgentConfig["~/.claude / ~/.codex"]
```

系统分为四个主要运行单元：

- **Go CLI**：agent hook 调用的轻量入口。
- **Electron 主进程**：本地服务、配置、hook 管理、状态调度和窗口生命周期中心。
- **控制窗口 renderer**：展示控制操作和健康检查。
- **宠物窗口 renderer**：透明置顶窗口，播放 spritesheet 动画。

## 进程职责

### Go CLI

`desktop-pet-hook` 是 hook 热路径上的唯一命令。

职责：

- 解析 `--agent`、`--event`、可选 `--duration`
- 读取 `~/.mypet/token`
- 读取 `~/.mypet/port`
- 向本地 HTTP 服务发送事件
- 设置短超时
- 静默失败并返回成功

不负责：

- 不管理 hook 文件
- 不维护状态队列
- 不渲染 UI
- 不输出调试信息干扰 agent

### Electron 主进程

主进程是应用的协调层。

职责：

- 创建 `~/.mypet`
- 生成和读取 token
- 选择端口并写入 `~/.mypet/port`
- 启动 HTTP 服务
- 校验请求、鉴权、限流
- 维护 event 到 state 的映射
- 管理状态队列
- 自动部署 CLI 到 `~/.mypet/bin`
- 自动安装或修复 Claude Code / Codex hooks
- 写日志和执行日志轮转
- 创建控制窗口和宠物窗口
- 通过 IPC 通知 renderer

不负责：

- 不直接绘制宠物帧
- 不把复杂 UI 状态放进 hook 配置
- 不强行覆盖用户已禁用的 Codex hooks

### 控制窗口

控制窗口是普通桌面窗口。

MVP 职责：

- 显示或隐藏宠物
- 执行健康检查
- 打开日志目录
- 显示非阻塞 hook warning

不负责：

- 不安装/卸载 hooks 按钮
- 不做实时日志面板
- 不做宠物样式切换

### 宠物窗口

宠物窗口是透明、无边框、置顶窗口。

职责：

- 加载内置 `kun` spritesheet
- 用 Canvas 按帧绘制动画
- 响应主进程广播的 state
- 固定 `192x208`
- 可拖动并保存位置

不负责：

- 不直接接收 HTTP 请求
- 不读写 hook 配置
- 不维护队列规则

## 数据流

一次正常事件流如下：

```mermaid
sequenceDiagram
  participant A as Agent
  participant C as desktop-pet-hook
  participant S as HTTP 服务
  participant M as Electron 主进程
  participant Q as 状态队列
  participant P as 宠物窗口

  A->>C: 执行 hook 命令
  C->>C: 读取 ~/.mypet/token 和 port
  C->>S: POST /v1/events
  S->>S: token 校验 / 限流 / schema 校验
  S->>M: event -> state
  M->>Q: enqueue(state)
  Q->>P: IPC pet:state
  P->>P: 播放对应动画
  C-->>A: 静默退出
```

如果桌面应用未运行：

- CLI 读取不到 port 或请求失败
- CLI 静默退出
- agent 不受影响
- 宠物不响应

## 事件模型

系统使用三层事件模型：

```text
agent 原生 hook event
  -> MyPet event
  -> Pet state
```

Claude Code adapter：

```ts
UserPromptSubmit -> user.prompt
PreToolUse       -> tool.before
PostToolUse      -> tool.after
Notification     -> session.waiting
Stop             -> session.end
```

Codex adapter：

```ts
UserPromptSubmit  -> user.prompt
PreToolUse        -> tool.before
PostToolUse       -> tool.after
PermissionRequest -> session.waiting
Stop              -> session.end
```

MyPet event 到宠物状态：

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

`session.error` 是内部协议支持的事件，不要求所有 agent adapter 都能触发。

## HTTP 边界

本地服务只监听：

```text
127.0.0.1:<port>
```

入口：

```text
POST /v1/events
```

鉴权：

```text
X-Mypet-Token: <token>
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

主进程在 HTTP 边界执行：

- token 校验
- 令牌桶限流
- Zod schema 校验
- event 到 state 映射
- 日志记录

## 状态队列

状态队列解决的问题是：连续事件过快时，宠物状态不会瞬间互相覆盖。

规则：

- 事件按到达顺序进入队列
- 每个状态至少展示 `250ms`
- 相同当前状态不重复入队，只刷新计时
- 如果传入 `duration`，到期后严格切回 `idle`
- 如果没有传 `duration`，状态保持到下一个事件
- `tool.before` 没有特殊超时

状态队列属于 Electron 主进程，不属于 renderer。renderer 只接收最终 state。

## 文件和配置归属

用户运行时数据：

```text
~/.mypet/
  token
  port
  config.json
  bin/desktop-pet-hook
  logs/app.log
```

应用内置资源：

```text
assets/pets/kun/pet.json
assets/pets/kun/spritesheet.webp
```

agent 配置：

```text
~/.claude/settings.json
~/.codex/hooks.json
~/.codex/config.toml
```

MyPet 只管理带有 `mypet-managed-hook` marker 的 hook 条目。用户已有 hook 必须保留。

## Hook 管理策略

应用启动时自动安装或修复 hooks。

合并策略：

```text
读取配置
  -> 找到目标 agent event
  -> 移除该 event 下旧的 MyPet marker 条目
  -> 保留所有用户条目
  -> 追加当前 MyPet hook 条目
  -> 原子写回
```

MyPet hook 是旁路通知，不参与允许或拒绝工具调用，也不依赖其他 hook 的执行顺序。

如果配置文件无法解析：

- 不覆盖文件
- 写日志
- 控制窗口显示非阻塞 warning

## 渲染设计

MVP 固定使用 `kun` spritesheet：

```text
atlas: 1536 x 1872
grid: 8 columns x 9 rows
frame: 192 x 208
window: 192 x 208
scale: 1
```

renderer 根据当前 state 从对应 row 取帧。状态切换时从第 0 帧重新播放。`idle.slow = 6` 表示该状态每帧时长乘以 6，让 idle 看起来像慢呼吸或眨眼。

## 失败模型

MyPet 的失败处理目标是“不影响 agent”。

- CLI 失败：静默返回成功。
- 本地服务未运行：CLI 静默失败。
- token 错误：HTTP 返回 `401` 并写日志。
- 请求非法：HTTP 返回 `400` 并写日志。
- 请求过多：HTTP 返回 `429`，不进入状态队列。
- hook 自动安装失败：应用继续运行，控制窗口显示 warning。
- Codex hooks 被用户禁用：健康检查提示，但不强行开启。

## 后续扩展

当前架构可以自然扩展：

- 多宠物：把 `assets/pets/kun` 扩展为可扫描宠物 manifest。
- 更多 agent：新增 agent adapter，不改 HTTP 协议和 renderer。
- raw curl fallback：替换 hook command builder，不改状态队列。
- 正式打包：把 Go CLI 作为应用资源随包发布。
- 点击穿透：只影响宠物窗口配置，不影响事件链路。

