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
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/toolReceipt.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/router.ts
testPaths:
  - alembic-agent-architecture-atlas/test/pilot.test.ts
contractPaths:
  - package.json
refreshTriggers:
  - tsconfig.json
sourceFingerprint: sha256:41c91004995f31d1416dfdb5e36519317dbb8011ff1115bba9861bc688289a24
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

样板中的调用编号是 **pilot-read**。模型提出读取后，回执消息中的 toolCallId 指回同一个调用。正文可以因预算缩短，原始状态仍在工具历史里。运行编号 runId 管整次任务，读取视图 viewId 在每个循环内独立，revision 变化会使旧的可见内容基线失效。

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
