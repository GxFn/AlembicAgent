---
schemaVersion: 1
diagramId: 13-complete-sequence
topic: "13"
title: 一次请求到工具回执 · 完整时序
viewType: vertical-slice
truthKind: current-code
reviewDepth: L4
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/profiles/presets/index.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/MessageAdapter.ts
  - src/agent/runtime/ToolExecutionPipeline.ts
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
sourceFingerprint: sha256:ddd213d2a3ff2e94f60d8ece507394e52536616cee4df73996f93a308a2ce327
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 一次请求到工具回执 · 完整时序

假设你问“这个文件做什么”。第一轮只得到读取请求，第二轮才带着文件内容生成回答。沿下图找三个时点，工具被允许、文件已读到、内容已送回模型。这三件事各有独立记录。样板使用脚本模型和临时文件，服务、路由与读取处理器使用真实实现。

[样板说明](overview.md) · [分段调用依据](call-flow.md) · [六种状态与恢复](receipt-and-recovery.md)

```mermaid
sequenceDiagram
  accTitle: 一次请求从 Service 到回执的完整时序
  accDescr: 真正的服务装配、运行循环、工具执行、回执回程与下一轮模型输入；模型为受控脚本。
  participant svc as Service
  participant runtime as Runtime / Single
  participant model as 模型端口 fixture
  participant pipeline as 工具管线
  participant adapter as Adapter
  participant router as Router
  participant handler as code.read
  svc->>runtime: E-SLICE-01 调用 execute
  runtime->>model: E-SLICE-02 chatWithTools
  model-->>runtime: E-SLICE-03 functionCalls
  runtime->>pipeline: E-SLICE-04 execute
  pipeline->>pipeline: E-SLICE-05 执行中间件引擎
  pipeline->>adapter: E-SLICE-06 execute 请求
  adapter->>adapter: E-SLICE-07 executeCall
  adapter->>router: E-SLICE-08 调度并重检
  router->>handler: E-SLICE-09 按注册表调用
  handler->>handler: E-SLICE-10 批读临时文件
  handler-->>router: E-SLICE-11 ToolResult
  router-->>adapter: E-SLICE-12 结果与执行状态
  adapter-->>pipeline: E-SLICE-13 ToolResultEnvelope
  pipeline-->>runtime: E-SLICE-14 确认回执
  runtime->>runtime: E-SLICE-15 投影并追加工具消息
  runtime->>model: E-SLICE-16 携带工具回程再调用
  model-->>runtime: E-SLICE-17 最终文本
  runtime-->>svc: E-SLICE-18 AgentRunResult
```

### 本图术语说明

| 名称 | 本图含义 |
| --- | --- |
| Service | 校验、编译、真实 Builder 装配与结果投影。 |
| Runtime / Single | 运行边界与本样板的单策略循环；其他策略另见专题02。 |
| 模型端口 fixture | 脚本化 chatWithTools；模型文本可信度、真实网络与 SDK 未在此验证。 |
| 工具管线 | before 门／短路、executor、after 观察；回执只保留已确认事实。 |
| Adapter / Router | 合同信封、宿主上下文、准入、并发 slot 与 handler 调用。 |
| code.read | 真实文件读取实现；仅处理临时 fixture。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-SLICE-01 | `src/agent/service/AgentService.ts#AgentService.run` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 服务已经校验并编译任务，把问题交给一次新的运行。模型还没作答。 |
| E-SLICE-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 第一轮请求带着工具说明发往脚本模型。此时还不知道文件内容。 |
| E-SLICE-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 模型提出名为 pilot-read 的读取调用。它只表达意图，文件还没有打开。 |
| E-SLICE-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 运行时把提议交给工具管道，带上这一轮的能力范围和取消信号。 |
| E-SLICE-05 | `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` → `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 中间件检查动作、参数和阶段限制。这里可以直接拒绝，不必进入路由。 |
| E-SLICE-06 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 允许的请求带着本次调用身份跨过宿主注入的路由接口。 |
| E-SLICE-07 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 适配器核对请求，按需要创建本次操作的宿主上下文。 |
| E-SLICE-08 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/router.ts#ToolRouter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 路由取得执行位置后再次检查权限，排队期间的撤权也有效。 |
| E-SLICE-09 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/registry.ts#CODE_SPEC` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 注册表找到执行 code.read 的处理器。到这里才进入文件工具。 |
| E-SLICE-10 | `src/tools/runtime/handlers/code.ts#handleRead` → `src/tools/runtime/handlers/code.ts#readSingleFile` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 处理器逐项读取临时项目文件，个别文件失败时仍可能有其他内容。 |
| E-SLICE-11 | `src/tools/runtime/handlers/code.ts#handleBatchRead` → `src/tools/runtime/router.ts#ToolRouter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 处理器返回读取结果。检查成功项与失败项，不能把两者合成全部成功。 |
| E-SLICE-12 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 路由把执行状态和实际内容一起交回适配器，状态与显示文本分别保留。 |
| E-SLICE-13 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` → `src/agent/runtime/toolPipeline/runtimeBridge.ts#recordExecutedEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 适配器把结果装入统一回执，让调用方能同时检查状态、内容和诊断。 |
| E-SLICE-14 | `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline` → `src/agent/runtime/toolReceipt.ts#createToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 管道交回已确认的结果。之后即使发生中断，运行时仍可保留这条记录。 |
| E-SLICE-15 | `src/agent/runtime/toolReceipt.ts#projectToolReceipt` → `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.appendToolResult` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 运行时按显示预算整理内容，以原调用编号追加一条工具消息。 |
| E-SLICE-16 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.toMessages` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 第二轮请求携带 pilot-read 对应的工具消息。这是文件内容真正送回模型的时点。 |
| E-SLICE-17 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processTextResponse` → `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 脚本模型根据收到的观察返回文本。模型的回答不会改变文件工具的执行状态。 |
| E-SLICE-18 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` → `src/agent/service/AgentService.ts#inferRunStatus` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 服务分别交付回复、运行状态、工具历史、用量与诊断。核对运行状态后仍需检查实际读到了什么。 |

## 这条样板没有跨过的边界

真实 provider 的协议、重试和原生续接见专题04；知识创建与 Core 读回见专题08；Strict 封印与 G2 已知缺口见专题10。本样板没有注入 releaseScope，不能声称已验证真实宿主资源释放。

## 下一步

[看懂请求、回执和运行结果的关系](../00-core-objects.md) · [改看知识候选的生产过程](knowledge-production.md)
