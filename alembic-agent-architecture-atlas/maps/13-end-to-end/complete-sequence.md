---
schemaVersion: 1
diagramId: 13-complete-sequence
topic: "13"
title: 一个文件里的 42，怎样出现在第二轮对话里？
viewType: vertical-slice
truthKind: current-code
reviewDepth: L4
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/ai/AiProvider.ts
  - src/agent/profiles/presets/index.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/MessageAdapter.ts
  - src/agent/runtime/ToolExecutionPipeline.ts
  - src/agent/runtime/toolPipeline/accessGates.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/toolReceipt.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
  - src/agent/strategies/SingleStrategy.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/registry.ts
  - src/tools/runtime/router.ts
testPaths:
  - alembic-agent-architecture-atlas/test/pilot.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:e06eafa4d525544153c4a394f6d92e8ae09cafa3c737dcccf20557f49620254c
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 一个文件里的 42，怎样出现在第二轮对话里？

第一轮模型提出读取 `sample.ts`。管线和路由检查权限，文件处理器读出 `answer = 42`。只有第二轮请求带上这条工具消息，模型才收到 42。

这是临时文件和脚本模型组成的受控样板。六种情境各自执行。最终回复“已核对工具回执。”由脚本预先给出，查验时应看实际送入模型的消息。

## 先分清调用编号和回执

宿主先提供模型、工具目录和路由端口，服务收到请求后才调用构建器。构建器交回实例，服务再调用 `execute`。文件由 `code.read` 读取，不经终端。下方三张时序图依次详解读取成功的路径，箭头表示运行时交接。

| 短代号 | 在源码或样板中对应什么 | 如何核对 |
| --- | --- | --- |
| M1、M2 | 同一次运行的第一、第二次 `chatWithTools` | 直接检查第二次请求的消息参数。模型回复不证明输入内容。 |
| T1 | 文件请求的 `fc.id` 为 `pilot-read`，回传时作为 `toolCallId` | 在 M2 中找到同一个标识和文件内容。拒绝用例另用 `pilot-denied`，图中记作 T2。 |
| R1 | 适配器为这次分派生成的 `envelope.callId` | 核对工具状态和内容。它与 T1 分开分配，不能用来配对模型消息。 |
| 运行范围 | 服务结果的 `runId` 对应 Agent 实例，工具资源另有 `resourceScope.runId` | 同一请求中的两个标识用途不同。回收资源并不会抹去已确认的结果。 |

从[服务装配](../02-service-orchestration/call-flow.md#evidence-E-T02-C2-01)到[运行循环](../03-runtime-lifecycle/call-flow.md#evidence-E-T03-C2-02)，再看[模型调用点](../04-ai-protocols/call-flow.md#evidence-E-T04-C1-02)和[处理器实际读取](../05-tool-contracts/call-flow.md#evidence-E-ADMIT-07)。真实模型协议的检查有独立用例，本次脚本没有访问提供方网络。

## 01　模型提出读取

第一轮的关键是模型调用编号 `pilot-read`。模型提出动作和路径，运行时核对这次请求能否进入工具管道。到这里还没有读取文件。

```mermaid
sequenceDiagram
  accTitle: 01　模型提出读取
  accDescr: 第一轮的关键是调用编号 pilot-read。模型提出动作和路径，运行时核对这次请求能否进入工具管道。到这里还没有读取文件。
  participant svc as 服务入口
  participant runtime as 执行循环
  participant model as 脚本模型
  participant pipeline as 工具管道
  svc->>runtime: E-SLICE-01 交付问题
  runtime->>model: E-SLICE-02 发送第一轮消息
  model-->>runtime: E-SLICE-03 请求读取文件
  runtime->>pipeline: E-SLICE-04 检查读取提议
  pipeline->>pipeline: E-SLICE-05 执行准入规则
```

### 本图术语说明

| 参与者 | 本段职责 |
| --- | --- |
| 服务入口 | 校验输入，装配运行实例，最后交付整次结果。 |
| 执行循环 | 在模型回复与工具结果间推进，记录本轮实际发生的事。 |
| 脚本模型 | 预先写好两轮输出，不连接外部模型。 |
| 工具管道 | 先检查权限与参数，再执行并记录观察。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-SLICE-01 | `src/agent/service/AgentService.ts#AgentService.run` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 服务已经校验并编译任务，把问题交给一次新的运行。模型还没作答。 |
| E-SLICE-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/ai/AiProvider.ts#AiProvider.chatWithTools` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。脚本模型只模拟协议，未访问真实厂商。 | 第一轮请求带着工具说明发往脚本模型。此时还不知道文件内容。 |
| E-SLICE-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 模型提出名为 pilot-read 的读取调用。它只表达意图，文件还没有打开。 |
| E-SLICE-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 运行时把提议交给工具管道，带上这一轮的能力范围和取消信号。 |
| E-SLICE-05 | `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` → `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 中间件检查动作、参数和阶段限制。这里可以直接拒绝，不必进入路由。 |

如果模型提出未获授权的动作，调用会在此被拦截，宿主路由和上下文工厂都不会被调用。

## 02　从准入到读到文件

管道把获准的请求交给适配器。即使排队前有权限，轮到这个请求时也要再查。真正打开文件的是文件处理器。

```mermaid
sequenceDiagram
  accTitle: 02　从准入到读到文件
  accDescr: 管道把获准的请求交给适配器。即使排队前有权限，轮到这个请求时也要再查。真正打开文件的是文件处理器。
  participant pipeline as 工具管道
  participant adapter as 适配器
  participant router as 工具路由
  participant handler as 文件处理器
  pipeline->>adapter: E-SLICE-06 发出工具请求
  adapter->>adapter: E-SLICE-07 分配执行上下文
  adapter->>router: E-SLICE-08 排队后复查
  router->>handler: E-SLICE-09 调用代码读取
  handler->>handler: E-SLICE-10 读取 sample.ts
  handler-->>router: E-SLICE-11 返回实际内容
```

### 本图术语说明

| 参与者 | 本段职责 |
| --- | --- |
| 工具管道 | 先检查权限与参数，再执行并记录观察。 |
| 适配器 | 按请求分配执行上下文，统一返回格式。 |
| 工具路由 | 调度请求，在进入处理器前核对权限。 |
| 文件处理器 | 在临时项目中批量读取文件。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-SLICE-06 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 允许的请求带着本次调用身份跨过宿主注入的路由接口。 |
| E-SLICE-07 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 适配器核对请求，按需要创建本次操作的宿主上下文。 |
| E-SLICE-08 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/router.ts#ToolRouter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 路由取得执行位置后再次检查权限，排队期间的撤权也有效。 |
| E-SLICE-09 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/registry.ts#CODE_SPEC` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 注册表找到执行 code.read 的处理器。到这里才进入文件工具。 |
| E-SLICE-10 | `src/tools/runtime/handlers/code.ts#handleRead` → `src/tools/runtime/handlers/code.ts#readSingleFile` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 处理器逐项读取临时项目文件，个别文件失败时仍可能有其他内容。 |
| E-SLICE-11 | `src/tools/runtime/handlers/code.ts#handleBatchRead` → `src/tools/runtime/router.ts#ToolRouter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 处理器返回读取结果。检查成功项与失败项，不能把两者合成全部成功。 |

如果再要求同时读取缺失的 `missing.ts`，批读会保留已有文件内容并单列错误。工具状态为 `partial`。

## 03　把结果送回模型

工具先交回执行状态和内容。运行时按模型原始编号 `pilot-read` 配对工具消息，再把它送到模型。样板在第二轮输入中查找 `answer = 42`，并检查服务只记录了一次工具调用。

```mermaid
sequenceDiagram
  accTitle: 03　把结果送回模型
  accDescr: 工具先交回执行状态和内容。运行时按 pilot-read 配对工具消息，再把它送到模型。样板在第二轮输入中查找 answer = 42，并检查服务只记录了一次工具调用。
  participant svc as 服务入口
  participant runtime as 执行循环
  participant model as 脚本模型
  participant pipeline as 工具管道
  participant adapter as 适配器
  participant router as 工具路由
  router-->>adapter: E-SLICE-12 转交执行状态
  adapter-->>pipeline: E-SLICE-13 生成统一回执
  pipeline-->>runtime: E-SLICE-14 保存已确认结果
  runtime->>runtime: E-SLICE-15 按调用编号配对
  runtime->>model: E-SLICE-16 提交第二轮消息
  model-->>runtime: E-SLICE-17 返回预设答复
  runtime-->>svc: E-SLICE-18 交付运行结果
```

### 本图术语说明

| 参与者 | 本段职责 |
| --- | --- |
| 服务入口 | 校验输入，装配运行实例，最后交付整次结果。 |
| 执行循环 | 在模型回复与工具结果间推进，记录本轮实际发生的事。 |
| 脚本模型 | 预先写好两轮输出，不连接外部模型。 |
| 工具管道 | 先检查权限与参数，再执行并记录观察。 |
| 适配器 | 按请求分配执行上下文，统一返回格式。 |
| 工具路由 | 调度请求，在进入处理器前核对权限。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-SLICE-12 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 路由把执行状态和实际内容一起交回适配器，状态与显示文本分别保留。 |
| E-SLICE-13 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` → `src/agent/runtime/toolPipeline/runtimeBridge.ts#recordExecutedEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 适配器把结果装入统一回执，让调用方能同时检查状态、内容和诊断。 |
| E-SLICE-14 | `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` · `src/agent/runtime/toolReceipt.ts#createToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 管道交回已确认的结果。之后即使发生中断，运行时仍可保留这条记录。 |
| E-SLICE-15 | `src/agent/runtime/toolReceipt.ts#projectToolReceipt` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` · `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.appendToolResult` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 运行时按显示预算整理内容，以原调用编号追加一条工具消息。 |
| E-SLICE-16 | `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.toMessages` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 第二轮请求携带 pilot-read 对应的工具消息。这是文件内容真正送回模型的时点。 |
| E-SLICE-17 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processTextResponse` → `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 脚本模型返回预设文本。模型的回答不会改变文件工具的执行状态。 |
| E-SLICE-18 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` → `src/agent/service/AgentService.ts#inferRunStatus` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。样板核对调用次数、回执和第二轮内容。内部顺序见实现。 | 服务分别交付回复、运行状态、工具历史、用量与诊断。核对运行状态后仍需检查实际读到了什么。 |

工具读取成功、第二轮收到内容、模型给出正确解释是三个不同问题。这个测试直接验证前两个问题。

**查证时不要混用编号。** 路由回执中的 callId 是适配器另外生成的 UUID。下一轮工具消息的 toolCallId 仍然是 pilot-read。参见[同一条读取的编号对照](../00-core-objects.md)。

## 只改变一个条件，结论有什么不同？

| 条件 | 工具回执 | 运行结果 | 能确认的事实 |
| --- | --- | --- | --- |
| 只读现有文件 | success | success | 第二次请求含文件原文 |
| 多读一个缺失文件 | partial | success | 同时收到原文和缺失提示 |
| 提议未获准的 terminal | 只有拒绝结果，无路由信封 | success | 未创建执行上下文。第二轮按 T2 收到含 terminal 的拒绝消息，没有文件内容。 |
| 预检时已取消 | 无 | aborted | 未调用构建器、模型或路由。 |
| 第一条回执后取消 | success | aborted | 读到了文件，第二轮没有发出 |
| 第一轮模型等待超时 | 无 | timeout | 尚未调用工具 |

[查看六个样板的执行记录](../../evidence/pilot.json) · [核对回执和异常路径](receipt-and-recovery.md)

拒绝样板只开放 code。`src/agent/runtime/toolPipeline/accessGates.ts#allowlistGate` 在管线内挡住终端提议。测试同时核对分派次数为零及第二轮实际收到拒绝。

取消样板在工具记录写入运行历史后，由 `onToolCall` 请求中断。测试确认回执保留且只有一次模型调用，不推断处理器在读取途中被抢占。排队期间取消是[另一组路由测试](../05-tool-contracts/call-flow.md#evidence-E-ADMIT-04)。

## 下一步

[分清运行、轮次和调用编号](../00-core-objects.md) · [转到知识生产案例](knowledge-production.md)
