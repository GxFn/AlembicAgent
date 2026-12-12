---
schemaVersion: 1
diagramId: 03-runtime-lifecycle-imports
topic: "03"
title: 运行循环凭什么继续，什么时候必须停？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/AgentExecutionTimeoutError.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/AgentState.ts
  - src/agent/runtime/BudgetController.ts
  - src/agent/runtime/ExitController.ts
  - src/agent/runtime/LLMInputMeasurement.ts
  - src/agent/runtime/LoopContext.ts
  - src/agent/runtime/toolReceipt.ts
  - src/shared/operation.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:fa5f38d20ed06b874834650324b84521ad48e73721443a09d8acf1098c864703
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 运行循环凭什么继续，什么时候必须停？

从 `AgentRuntime.ts` 向外看，期限、预算和循环状态分开管理。输入测量发生在请求发出前，工具回执在执行后产生。图上的上下排列没有先后含义。

```mermaid
flowchart LR
  accTitle: 运行循环凭什么继续，什么时候必须停？
  accDescr: 如何区分尚未发出、已执行和已退出？
  n0["AgentRuntime.ts"]
  n1["operation.ts"]
  n2["AgentExecutionTimeoutError.ts"]
  n3["BudgetController.ts"]
  n4["ExitController.ts"]
  n5["LLMInputMeasurement.ts"]
  n6["LoopContext.ts"]
  n7["toolReceipt.ts"]
  n0 -->|"E-T03-D1-01 值导入"| n1
  n0 -->|"E-T03-D1-02 值导入"| n2
  n0 -->|"E-T03-D1-04 值导入"| n3
  n0 -->|"E-T03-D2-01 值导入"| n4
  n0 -->|"E-T03-D2-02 值导入"| n5
  n0 -->|"E-T03-D2-03 值导入"| n6
  n0 -->|"E-T03-D2-04 值导入"| n7
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| **AgentRuntime.ts** | `src/agent/runtime/AgentRuntime.ts`　执行策略和模型循环，向工具管道分派请求，保留历史。 |
| operation.ts | `src/shared/operation.ts`　处理操作完成、取消、超时及迟到结果之间的竞态。 |
| AgentExecutionTimeoutError.ts | `src/agent/runtime/AgentExecutionTimeoutError.ts`　识别运行时拥有的超时并绑定失败现场。 |
| BudgetController.ts | `src/agent/runtime/BudgetController.ts`　维护预算消耗和模型用量。 |
| ExitController.ts | `src/agent/runtime/ExitController.ts`　根据运行条件判断循环是否继续。 |
| LLMInputMeasurement.ts | `src/agent/runtime/LLMInputMeasurement.ts`　估算当前请求输入所占的上下文空间。 |
| LoopContext.ts | `src/agent/runtime/LoopContext.ts`　管理一轮循环涉及的状态、用量与工具历史。 |
| toolReceipt.ts | `src/agent/runtime/toolReceipt.ts`　校验工具信封，生成记录及模型可见结果。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T03-D1-01 | `src/agent/runtime/AgentRuntime.ts` → `src/shared/operation.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L46 值导入 · `runOperation`。组合取消信号与操作期限。 |
| E-T03-D1-02 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/AgentExecutionTimeoutError.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L63–68 值导入 · `bindRuntimeFailureSnapshot, createOwnedExecutionTimeoutError, isAgentExecutionTimeoutError, readOwnedExecutionTimeoutSnapshot`。区分本次操作拥有的超时并携带失败快照。 |
| E-T03-D1-04 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/BudgetController.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L85 值导入 · `BudgetController`。记录用量并检查预算。 |
| E-T03-D2-01 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/ExitController.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L87–91 值导入 · `createExitController, readPolicyTimeoutMs, resolveEffectiveTimeoutMs`。读取期限策略并创建退出控制器。 |
| E-T03-D2-02 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/LLMInputMeasurement.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L101 值导入 · `measureLlmInputAssembly`。对实际装配的消息与工具材料测量。 |
| E-T03-D2-03 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/LoopContext.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L103 值导入 · `LoopContext`。保存本轮所需的状态与观察。 |
| E-T03-D2-04 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/toolReceipt.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L138–142 值导入 · `createToolReceipt, projectToolReceipt, TOOL_ENVELOPE_SHAPE_REJECTED`。同一份工具记录可生成面向模型的受限投影。 |

## 如何区分尚未发出、已执行和已退出？

**先看运行的期限。** Runtime 用 `runOperation` 包住策略执行，把父信号和本地期限交给操作。策略即使忽略取消信号，调用方仍能按硬期限退出。只有本次操作拥有的超时才能据此分类，详见[迟到结果与硬超时](call-flow.md#evidence-E-T03-C1-01)。

**再看这一轮的输入。** 循环上下文保存本轮状态，退出控制器判断是否继续。发给模型前先测量装配结果，超限可以在本地结束。响应到达后的实际用量由预算控制器另行累计，见[用量与诊断的写入位置](call-flow.md#evidence-E-T03-C2-01)。

**最后查已有回执。** 每轮按顺序处理至多八个工具调用。已经确认的结果进入运行历史，下一次调用前仍会检查取消。清理失败记入诊断，不能据此撤销已有结果。运行历史本身也不足以证明知识落库。核对[逐个执行的断言](call-flow.md#evidence-E-T03-C2-02)和[作用域释放](call-flow.md#evidence-E-T03-C2-03)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)

历史边 E-T03-D1-03 已撤回：Runtime不再导入AgentState。独立AgentState类仍被公开barrel导出，不能把这条运行时依赖撤回解释为类已删除。
