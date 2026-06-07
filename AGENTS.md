# AGENTS.md

## 项目

MyPet：Electron 桌面宠物 + Go hook CLI。

技术栈：

- Electron + TypeScript + Vite
- Vitest + Zod
- Go CLI：`desktop-pet-hook`
- Canvas spritesheet 渲染

权威文档：

- 设计：`docs/superpowers/specs/2026-06-06-desktop-pet-mvp-design.md`
- 计划：`docs/superpowers/plans/2026-06-06-desktop-pet-mvp.md`
- 架构：`docs/ARCHITECTURE.md`

## 本地启动

实现完成后：

```bash
npm install
npm run build:cli
npm run dev
```

注意：`npm run dev` 会启动应用，并可能写入：

```text
~/.mypet
~/.claude/settings.json
~/.codex/hooks.json
```

## 验证

改代码后至少跑：

```bash
npm test
npm run typecheck
npm run build:cli
```

改 Go CLI 后还要在 `cli/` 下跑：

```bash
go test ./...
```

改 UI/窗口/渲染后，还要手动启动：

```bash
npm run dev
```

## 目录边界

- `src/shared`：纯协议、类型、状态映射、动画配置。不能读写文件。
- `src/main`：Electron 主进程。负责 HTTP、hooks、CLI、日志、窗口、状态队列。
- `src/renderer/control`：控制窗口 UI。不能直接碰文件系统。
- `src/renderer/pet`：宠物 canvas 渲染。不能直接碰 hooks/HTTP。
- `src/preload`：只暴露最小 IPC API。
- `cli`：Go CLI。只读 token/port，发 HTTP，静默退出。
- `assets/pets`：内置宠物资源。
- `~/.mypet`：用户运行时数据，不进仓库。

## 代码风格

- TypeScript 严格类型。
- 小文件、单职责。
- 共享协议先改 `src/shared`。
- renderer 不做业务副作用。
- 主进程负责所有系统副作用。
- CLI 不能输出噪音，不能影响 agent。

## 开发前必做

1. 对齐需求：
需求文档：docs/superpowers/specs/2026-06-06-desktop-pet-mvp-design.md
2. 明确要实现的具体task任务：
计划文档：docs/superpowers/plans/2026-06-06-desktop-pet-mvp.md

## 不要乱跑

未经用户确认不要跑：

```bash
npm run dev
```

因为它会自动安装/修复全局 hooks。

永远不要乱跑：

```bash
rm -rf
git reset --hard
git checkout -- .
```

不要手动覆盖：

```text
~/.claude/settings.json
~/.codex/hooks.json
~/.codex/config.toml
```

必须通过 hook merge 逻辑修改。

## 小心业务逻辑

- hook 合并只能改带 `mypet-managed-hook` 的条目。
- 保留用户已有 hooks。
- Codex hooks 被禁用时只提示，不强行打开。
- HTTP 只监听 `127.0.0.1`。
- 鉴权 header 是 `X-Mypet-Token`。
- 限流：10 req/s，桶容量 20。
- 状态最短展示 250ms。
- 无 `duration` 时状态保持到下个事件。
- `tool.before` 不加特殊超时。
- spritesheet 固定：`1536x1872`，`8x9`，单帧 `192x208`。

## 提交前

提交前必须满足：

- `npm test` 通过
- `npm run typecheck` 通过
- `npm run build:cli` 通过
- 若改 `cli/`：`go test ./...` 通过
- 若改 hooks：验证不会删除用户非 MyPet hook
- 若改渲染：手动确认宠物窗口能显示动画


## 务必遵守以下四个原则

1. 编码前先思考

不要假设。不要掩盖困惑。要明确说明取舍。

在实现之前：

明确说出你的假设。如果不确定，就提问。
如果存在多种理解，列出来，不要默默选择其中一种。
如果有更简单的方案，要说出来。必要时提出反对意见。
如果有不清楚的地方，就停下来。说清楚哪里让你困惑，然后提问。

2. 简单优先

用最少的代码解决问题。不要做推测性的扩展。

不要实现需求之外的功能。
不要为只使用一次的代码抽象封装。
不要添加未被要求的“灵活性”或“可配置性”。
不要为不可能发生的场景写错误处理。
如果你写了 200 行代码，而本可以用 50 行完成，就重写。
问自己：“资深工程师会不会觉得这太复杂了？”如果会，那就简化。

3. 精准修改

只改必须改的地方。只清理你自己造成的问题。

编辑已有代码时：

不要顺手“优化”旁边的代码、注释或格式。
不要重构没有坏掉的东西。
遵循现有代码风格，即使你个人会用另一种写法。
如果发现无关的废弃代码，可以提出来，但不要删除。

当你的改动产生了无用代码时：

删除因为你的改动而变得无用的 import、变量、函数。
不要删除原本就存在的废弃代码，除非用户要求。

检验标准：每一行被修改的代码，都应该能直接对应到用户的请求。

4. 目标驱动执行

定义成功标准。循环执行，直到验证通过。

把任务转化成可验证的目标：

“添加校验” → “先为非法输入写测试，再让测试通过”
“修复 bug” → “先写一个能复现 bug 的测试，再让测试通过”
“重构 X” → “确保重构前后测试都通过”

对于多步骤任务，先写一个简短计划：

1. [步骤] → 验证：[检查方式]
2. [步骤] → 验证：[检查方式]
3. [步骤] → 验证：[检查方式]