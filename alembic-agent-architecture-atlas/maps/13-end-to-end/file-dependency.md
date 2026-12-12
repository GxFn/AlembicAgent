---
schemaVersion: 1
diagramId: 13-end-to-end-imports
topic: "13"
title: 一次工具请求跨过了哪些注入边界？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/ToolExecutionPipeline.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/toolReceipt.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/router.ts
  - src/agent/runtime/toolPipeline/accessGates.ts
  - src/agent/runtime/toolPipeline/observations.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:4ec38442931962bee075000f037912962e2acf8c4163037aa7a7ebd697eba693
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 一次工具请求跨过了哪些注入边界？

从 `AgentRuntime.ts` 找到默认管道，再看管道如何分别取得执行引擎、准入检查和宿主桥接。图中的适配器和路由器自成一组。桥接调用注入的端口，与适配器之间没有直接导入。

```mermaid
flowchart LR
  accTitle: 一次工具请求跨过了哪些注入边界？
  accDescr: 沿着「一个文件里的 42」如何追到可信回执？
  n0["AgentRuntime.ts"]
  n1["ToolExecutionPipeline.ts"]
  n2["engine.ts"]
  n3["toolReceipt.ts"]
  n4["runtimeBridge.ts"]
  n5["AgentRuntimeBuilder.ts"]
  n6["ToolRouterAdapter.ts"]
  n7["router.ts"]
  n8["AgentService.ts"]
  n9["accessGates.ts"]
  n10["observations.ts"]
  n0 -->|"E-T13-D1-01 值导入"| n1
  n0 -->|"E-T13-D1-02 值导入"| n2
  n0 -->|"E-T13-D1-03 值导入"| n3
  n1 -->|"E-T13-D1-04 值导入"| n2
  n1 -->|"E-T13-D2-01 值导入"| n4
  n5 -->|"E-T13-D2-02 值导入"| n0
  n6 -->|"E-T13-D2-03 值导入"| n7
  n8 -->|"E-T13-D2-04 类型导入"| n5
  n1 -->|"E-T13-CTX-01 值导入"| n9
  n1 -->|"E-T13-CTX-02 值导入"| n10
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| **AgentRuntime.ts** | `src/agent/runtime/AgentRuntime.ts`　驱动模型和工具循环，保存工具回执并投影给下一轮。 |
| ToolExecutionPipeline.ts | `src/agent/runtime/ToolExecutionPipeline.ts`　按固定顺序装配控制门、去重和执行后观察。 |
| engine.ts | `src/agent/runtime/toolPipeline/engine.ts`　运行中间件，区分拒绝、短路和实际执行。 |
| toolReceipt.ts | `src/agent/runtime/toolReceipt.ts`　验证工具信封，构造历史记录及模型可见内容。 |
| runtimeBridge.ts | `src/agent/runtime/toolPipeline/runtimeBridge.ts`　将模型调用转换为宿主请求，区分装配失败和路由失败。 |
| AgentRuntimeBuilder.ts | `src/agent/service/AgentRuntimeBuilder.ts`　创建 Runtime 并注入策略、模型与路由端口。 |
| ToolRouterAdapter.ts | `src/tools/runtime/adapter/ToolRouterAdapter.ts`　将宿主请求转换为路由器可以执行的调用。 |
| router.ts | `src/tools/runtime/router.ts`　复查权限、控制调度并调用具体动作的处理器。 |
| AgentService.ts | `src/agent/service/AgentService.ts`　处理输入、预检和运行结果投影。 |
| accessGates.ts | `src/agent/runtime/toolPipeline/accessGates.ts`　检查工具动作、参数大小与运行时策略。 |
| observations.ts | `src/agent/runtime/toolPipeline/observations.ts`　采集证据、更新跟踪并记录本次观察。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T13-D1-01 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/ToolExecutionPipeline.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L132 值导入 · `createToolPipeline`。运行时构造默认管道。 |
| E-T13-D1-02 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/toolPipeline/engine.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L137 值导入 · `takeToolPipelineFailure`。观察阶段失败时取回与本次调用匹配的失败现场。 |
| E-T13-D1-03 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/toolReceipt.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L138–142 值导入 · `createToolReceipt, projectToolReceipt, TOOL_ENVELOPE_SHAPE_REJECTED`。保存结果与投影给模型是两个动作。 |
| E-T13-D1-04 | `src/agent/runtime/ToolExecutionPipeline.ts` → `src/agent/runtime/toolPipeline/engine.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L16 值导入 · `executeToolPipeline`。引擎按传入的中间件和执行器运行。 |
| E-T13-D2-01 | `src/agent/runtime/ToolExecutionPipeline.ts` → `src/agent/runtime/toolPipeline/runtimeBridge.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L24 值导入 · `executeRuntimeToolCall`。将桥接函数作为执行器传入。 |
| E-T13-D2-02 | `src/agent/service/AgentRuntimeBuilder.ts` → `src/agent/runtime/AgentRuntime.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L11 值导入 · `AgentRuntime`。构建器显式创建 Runtime。 |
| E-T13-D2-03 | `src/tools/runtime/adapter/ToolRouterAdapter.ts` → `src/tools/runtime/router.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L28 值导入 · `ToolRouter`。样板适配器使用具体路由器。 |
| E-T13-D2-04 | `src/agent/service/AgentService.ts` → `src/agent/service/AgentRuntimeBuilder.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L27 类型导入 · `type AgentRuntimeBuilder`。类型声明只约束注入的构建器。 |
| E-T13-CTX-01 | `src/agent/runtime/ToolExecutionPipeline.ts` → `src/agent/runtime/toolPipeline/accessGates.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L9–13 值导入 · `allowlistGate, runtimeSafetyGate, toolArgumentBoundsGate`。装配允许动作、参数上限和运行时安全检查。 |
| E-T13-CTX-02 | `src/agent/runtime/ToolExecutionPipeline.ts` → `src/agent/runtime/toolPipeline/observations.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L17 值导入 · `evidenceCapture, traceRecord, trackerSignal`。注册证据、跟踪和轨迹观察，顺序由默认链决定。 |

## 沿着「一个文件里的 42」如何追到可信回执？

**装配与调用。** `AgentService` 接收构建器实例。`build` 绑定模型和工具路由，创建 Runtime。Service 调用 `execute`，运行策略进入循环。Runtime 在最后一次取消检查后发出 `chatWithTools`。第一轮的读取建议只是模型输出，见[完整时序](complete-sequence.md)和[模型调用点](../04-ai-protocols/call-flow.md#evidence-E-T04-C1-02)。

**进管道后仍可能没有执行。** Runtime 先跑工具前置钩子。默认管道先查允许动作、参数大小、运行时策略和阶段限制，再判断重复请求。引擎遇到拒绝或直接给出结果的中间件都会跳过执行器。只有中间件声明命中，才应把短路记为缓存命中。

**谁真正读取。** `runtimeBridge.ts` 在组装请求后再查取消，随后调用注入的 `toolRouter.execute`。样板使用适配器转给路由器，路由器拿到调度位置后重新检查授权，最后才调用 `action.handler`。从[桥接与取消](call-flow.md#evidence-E-T13-C2-03)追到[读取临时文件的断言](../05-tool-contracts/call-flow.md#evidence-E-ADMIT-07)。

**怎样读第二轮。** 观察链先尝试采集证据，再更新跟踪与轨迹。Runtime 保存工具记录，按预算投影给模型。第二轮答出 42、Service 返回成功、知识条目已经创建分别需要独立证据。对照[部分读取和回执后取消](receipt-and-recovery.md)与[知识生产去向](knowledge-production.md)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
