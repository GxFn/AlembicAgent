---
schemaVersion: 1
diagramId: 00-core-objects
topic: "00"
title: 一个问题怎样变成可核对的结果
viewType: guide
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构图谱维护者
sourcePaths:
  - src/agent/service/AgentService.ts
  - src/agent/runtime/MessageAdapter.ts
  - src/agent/runtime/LoopContext.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/coordination/AgentRunCoordinator.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/toolReceipt.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/router.ts
testPaths:
  - test/tool-resource-scope.test.ts
  - test/agent-runtime-internal-cleanup.test.ts
  - alembic-agent-architecture-atlas/test/pilot.test.ts
contractPaths:
  - package.json
refreshTriggers:
  - tsconfig.json
sourceFingerprint: sha256:acd4d4285723085ab032668c3d29b3c6f01ebcd628e5825c0e9d70e0d73df72d
testEvidence: anchored
generatedBy: mixed
---

# 一个问题怎样变成可核对的结果

接着看刚才的文件问答。你只问了一个问题，模型却收到了两次请求。原因是一次 **run** 表示整项任务，一次 **round** 只表示其中一次循环。一个回合还能提出多个工具调用。

## 跟着调用编号走

| 对象 | 谁创建或维护 | 回答的问题 |
| --- | --- | --- |
| AgentRunInput | 宿主或领域入口 | 要解决什么问题，采用哪种配置，什么时候停止 |
| CompiledAgentProfile | 配置编译器 | 使用哪些能力、阶段、策略与预算 |
| ToolCallRequest | 工具管道 | 要调用什么动作，本次授权与读取范围是什么 |
| ToolResultEnvelope | 路由适配器 | 哪次调用收到了什么，执行到哪一步 |
| AgentRunResult | 服务 | 整次任务怎样结束，哪些结果已经确认 |

## 一个文件读取为什么有四种编号？

[文件问答样板](13-end-to-end/complete-sequence.md)只执行了一次读取。模型提出的 `pilot-read` 出现在下一轮工具消息里。打开服务返回的 `toolCalls[0].envelope`，却会看到另一个 `callId`。这两个编号都正确，配对范围不同。

| 要回答的问题 | 从哪里取值 | 在什么范围内有效 |
| --- | --- | --- |
| 这份回答来自哪个运行实例？ | `AgentRunResult.runId` | 单实例路径优先取 `runtime.id`。预检结束而未构建实例时生成新 UUID。内置父合并结果使用配置名加 `:parent`，可跨请求重复。 |
| 该清理哪次工具资源？ | `request.runtime.resourceScope.runId` | 每次进入资源运行边界都生成新 UUID。同一运行的多个循环共享这个值，各有独立的 `viewId`。 |
| 模型应把这条观察配给哪项请求？ | `functionCalls[i].id` → `message.toolCallId` | 这一轮模型消息及其工具回复。样板中二者都是 `pilot-read`。 |
| 哪次路由调用返回了这个执行状态？ | `ToolResultEnvelope.callId` | 自带路由适配器进入单次调用时另建 UUID。它甚至可以出现在处理器尚未开始的拒绝回执里。 |

`request.runtime.agentId` 才是这条内置链路传给工具侧的运行实例标识。不要把资源范围的 UUID 与服务结果的 `runId` 直接相等连接。`createToolReceipt` 也没有把模型的调用编号另存到工具历史顶层，因此仅凭服务返回的这条历史，不能反推出原始模型消息编号。

```mermaid
flowchart TB
  accTitle: 一次读取的身份和配对边界
  accDescr: 左侧追踪模型消息，右侧追踪独立路由回执，资源范围沿本次请求交给宿主。
  r["执行循环"]
  a["工具请求"]
  v["资源范围与读取视图"]
  m["模型工具消息"]
  t["路由适配器"]
  e["工具历史中的回执"]
  r -->|"E-ID-01 传递实例身份"| a
  v -->|"E-ID-02 携带独立资源编号"| a
  a -->|"E-ID-03 调用执行端口"| t
  t -->|"E-ID-04 另建回执编号"| e
  r -->|"E-ID-05 沿用模型调用编号"| m
```

### 本图术语说明

| 对象 | 边界 |
| --- | --- |
| 工具请求 | 宿主执行端口接收的请求，项目上下文由宿主提供。 |
| 读取视图 | 同一次循环里对文件可见性的跟踪。`revision` 发生变化时，需要重新确认模型看到过什么。 |
| 历史与消息 | 历史供本次运行核对事实，消息携带按配额整理的文本。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-ID-01 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#buildRuntimeToolCallRequest` · `src/agent/service/AgentService.ts#AgentService.run` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 检查实际传给路由的 agentId 与单实例服务结果的 runId 相同。 |
| E-ID-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.withToolResourceRun` · `src/agent/runtime/LoopContext.ts#LoopContext.resourceScope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 检查资源 runId 存在且不同于实例 id，同时取得独立 viewId 和非负 revision。 |
| E-ID-03 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 样板观察到一次真实路由调用。这里只说明选择了该端口。 |
| E-ID-04 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` · `src/agent/runtime/toolReceipt.ts#createToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 回执编号不同于 pilot-read，工具历史顶层没有 callId。 |
| E-ID-05 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.appendToolResult` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 第二次请求里的 toolCallId 等于 pilot-read，且内容包含读取到的代码。 |

## 情境对照 · 只看到一个编号，能确认什么？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 拿到路由回执编号 | 确认有路由回执 | 调用尚未通过准入也可能有编号，是否进入处理器仍要核对状态和诊断。 | [E-ID-04](00-core-objects.md#evidence-E-ID-04) |
| 拿到下一轮工具消息 | 可以核对模型收到的观察 | 对照 toolCallId 和消息正文，不能用另一份回执的 UUID 代替。 | [E-ID-05](00-core-objects.md#evidence-E-ID-05) |

## 哪些编号能跨阶段使用？

在一次 `execute` 中，两个阶段可以共用资源运行编号，但两个 `reactLoop` 各自建立读取视图。两次直接调用 `reactLoop` 则各自进入新的资源运行边界。循环结束先释放对应视图，运行结束再释放整次资源。这里的释放指调用可选的宿主接口。

同一实例内新建的证据存储还可以共享原文摘要表。另建一个同名实例不会因此共享这张表。默认的证据任务名也有独立随机部分。显式指定 `jobId` 时按调用者配置处理。

- 同一次执行，两次循环，核对三个释放请求及先后顺序。　`test/tool-resource-scope.test.ts#case:shares%20the%20run%20across%20stages%2C%20assigns%20distinct%20views%2C%20then%20releases%20both%20views%20and%20the%20run`
- 复用同一实例直接进入两次循环，资源编号不同。　`test/tool-resource-scope.test.ts#case:uses%20a%20new%20run%20when%20the%20same%20runtime%20is%20called%20directly%20again`
- 文件读取结果因模型历史配额被裁剪，下一次读取不能沿用旧视图。　`test/tool-resource-scope.test.ts#case:invalidates%20the%20next%20read%20view%20when%20the%20model%20history%20quota%20truncates%20a%20read%20result`
- 宿主传相同实例名时，默认台账仍彼此隔离。　`test/agent-runtime-internal-cleanup.test.ts#case:gives%20each%20runtime%20its%20own%20fallback%20ledger%20even%20when%20the%20host%20passes%20the%20same%20stable%20id`

服务与父结果的取值分别见 `src/agent/service/AgentService.ts#AgentService.run` 和 `src/agent/coordination/AgentRunCoordinator.ts#defaultMerge`。视图失效条件见 `src/agent/runtime/toolReceipt.ts#projectToolReceipt`，摘要共享的具体范围见[证据回读](08-evidence-knowledge/call-flow.md)。

## 从返回值到下一轮

```mermaid
flowchart TB
  accTitle: 一个问题怎样变成可核对的结果
  accDescr: 选取四处决定结果的交接，每条箭头提供独立的查证入口。
  n0["文件处理器"]
  n1["路由"]
  n2["适配器"]
  n3["工具管道"]
  n4["执行循环"]
  n0 -->|"E-GCS-01 返回读取结果"| n1
  n1 -->|"E-GCS-02 交接状态"| n2
  n2 -->|"E-GCS-03 封装回执"| n3
  n3 -->|"E-GCS-04 交付观察"| n4
```

### 本图术语说明

| 角色 | 查看实现 |
| --- | --- |
| 文件处理器 | `src/tools/runtime/handlers/code.ts#handleBatchRead` |
| 路由 | `src/tools/runtime/router.ts#ToolRouter.execute` |
| 适配器 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` |
| 工具管道 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#recordExecutedEnvelope` |
| 执行循环 | `src/agent/runtime/toolReceipt.ts#createToolReceipt` |

| 编号 | 代码依据 | 测试依据 | 如何判断 |
| --- | --- | --- | --- |
| E-GCS-01 | `src/tools/runtime/handlers/code.ts#handleBatchRead` → `src/tools/runtime/router.ts#ToolRouter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 这里知道读到了什么。 |
| E-GCS-02 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 包括失败项与中断状态。 |
| E-GCS-03 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` → `src/agent/runtime/toolPipeline/runtimeBridge.ts#recordExecutedEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 一次调用对应一份执行回执。 |
| E-GCS-04 | `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline` → `src/agent/runtime/toolReceipt.ts#createToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 模型看到的是随后写入消息的投影。 |

## 哪些事实需要分开查

- **运行成功**。模型完成了回答。逐项确认哪些文件实际读到，特别是批读返回的失败项。
- **知识已创建**。切到扫描任务后，需要提交工具返回有效的 created 身份和 pending 或 staging 生命周期。生成的文本不计入已创建数量。
- **可继续使用**。还要看 readiness 和后续业务裁决。候选创建、就绪与发布分别有自己的依据。

[上一步 · 文件问答](13-end-to-end/complete-sequence.md) · [下一步 · 设计原则](00-design-principles.md)
