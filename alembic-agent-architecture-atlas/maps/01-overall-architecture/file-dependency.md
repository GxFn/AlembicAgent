---
schemaVersion: 1
diagramId: 01-overall-architecture-imports
topic: "01"
title: 从包入口能看出谁负责执行吗？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/coordination/AgentRunCoordinator.ts
  - src/agent/profiles/AgentProfileCompiler.ts
  - src/agent/profiles/AgentProfileRegistry.ts
  - src/agent/profiles/AgentStageFactoryRegistry.ts
  - src/agent/runs/index.ts
  - src/agent/runtime/AgentInterfaceContract.ts
  - src/agent/runtime/AgentRuntimeBoundary.ts
  - src/agent/runtime/AgentRuntimeResponsibility.ts
  - src/agent/service/index.ts
  - src/tools/kernel/index.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:6343db90c0f1beb85e0f554046f3c8d2222f04ae9ebec0f6d61f80e24e369de7
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 从包入口能看出谁负责执行吗？

先看 `service/index.ts` 向外提供了哪些能力，再看 `AgentInterfaceContract.ts` 用什么约束返回值。两组边分别解释模块出口与接口约束。两组之间没有直接导入的地方保留空隙。

```mermaid
flowchart LR
  accTitle: 从包入口能看出谁负责执行吗？
  accDescr: 从导出走到真实请求，还缺哪几步？
  n0["AgentRuntimeBoundary.ts"]
  n1["AgentRuntimeResponsibility.ts"]
  n2["AgentInterfaceContract.ts"]
  n3["kernel/index.ts"]
  n4["service/index.ts"]
  n5["AgentRunCoordinator.ts"]
  n6["AgentProfileCompiler.ts"]
  n7["AgentProfileRegistry.ts"]
  n8["AgentStageFactoryRegistry.ts"]
  n9["runs/index.ts"]
  n0 -->|"E-T01-D1-01 混合导入"| n1
  n2 -->|"E-T01-D1-02 类型导入"| n0
  n2 -->|"E-T01-D1-03 混合导入"| n3
  n4 -->|"E-T01-D1-04 再导出"| n5
  n4 -->|"E-T01-D2-01 再导出"| n6
  n4 -->|"E-T01-D2-02 再导出"| n7
  n4 -->|"E-T01-D2-03 再导出"| n8
  n4 -->|"E-T01-D2-04 再导出"| n9
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| AgentRuntimeBoundary.ts | `src/agent/runtime/AgentRuntimeBoundary.ts`　描述运行时各区域、公开子路径及宿主责任。 |
| AgentRuntimeResponsibility.ts | `src/agent/runtime/AgentRuntimeResponsibility.ts`　保存 Agent 承担的职责清单和相应类型。 |
| AgentInterfaceContract.ts | `src/agent/runtime/AgentInterfaceContract.ts`　定义接口分支、输出限制和失败分类，校验契约清单。 |
| kernel/index.ts | `src/tools/kernel/index.ts`　集中导出唯一的工具内核契约。 |
| **service/index.ts** | `src/agent/service/index.ts`　对外提供服务、装配器、任务与配置入口。 |
| AgentRunCoordinator.ts | `src/agent/coordination/AgentRunCoordinator.ts`　协调需要拆成多个子运行的请求。 |
| AgentProfileCompiler.ts | `src/agent/profiles/AgentProfileCompiler.ts`　将请求引用的配置编译为运行参数和阶段。 |
| AgentProfileRegistry.ts | `src/agent/profiles/AgentProfileRegistry.ts`　按标识查找已登记的配置。 |
| AgentStageFactoryRegistry.ts | `src/agent/profiles/AgentStageFactoryRegistry.ts`　按名称解析流水线阶段工厂。 |
| runs/index.ts | `src/agent/runs/index.ts`　汇集扫描、挖掘、计划等任务与结果投影。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T01-D1-01 | `src/agent/runtime/AgentRuntimeBoundary.ts` → `src/agent/runtime/AgentRuntimeResponsibility.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L1 类型导入 · `type AgentRuntimeResponsibilityManifest` / L2 值导入 · `ALEMBIC_AGENT_RUNTIME_RESPONSIBILITY`。职责清单同时提供结构类型和实际清单对象。 |
| E-T01-D1-02 | `src/agent/runtime/AgentInterfaceContract.ts` → `src/agent/runtime/AgentRuntimeBoundary.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L14 类型导入 · `type AgentRuntimeBoundaryArea`。区域名只用于类型约束。 |
| E-T01-D1-03 | `src/agent/runtime/AgentInterfaceContract.ts` → `src/tools/kernel/index.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L8–13 混合导入 · `TOOL_RESULT_FORBIDDEN_ORDINARY_OUTPUT_FIELDS, type ToolResultDiagnosticSummary, type ToolResultFailureTaxonomy, type ToolResultStatus`。校验用字段清单是值，诊断与状态是类型。 |
| E-T01-D1-04 | `src/agent/service/index.ts` → `src/agent/coordination/AgentRunCoordinator.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L1 值再导出 · `AgentRunCoordinator`。将协调器暴露给装配方。 |
| E-T01-D2-01 | `src/agent/service/index.ts` → `src/agent/profiles/AgentProfileCompiler.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L2 值再导出 · `AgentProfileCompiler`。导出编译器，编译发生在请求准备阶段。 |
| E-T01-D2-02 | `src/agent/service/index.ts` → `src/agent/profiles/AgentProfileRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L3 值再导出 · `AgentProfileRegistry`。配置定义与编译操作分属两个文件。 |
| E-T01-D2-03 | `src/agent/service/index.ts` → `src/agent/profiles/AgentStageFactoryRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L4 值再导出 · `AgentStageFactoryRegistry`。阶段工厂由注册表提供。 |
| E-T01-D2-04 | `src/agent/service/index.ts` → `src/agent/runs/index.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L5–16 值再导出 · `projectEvolutionAuditResult, projectRelationDiscoveryResult, projectScanRunResult, runEvolutionAudit, runModuleMining, runPlanAgent, runRelationDiscovery, runScanAgentTask, runTranslationJson, toScanFileCache`。任务函数与结果投影从 runs 入口再次导出。 |

## 从导出走到真实请求，还缺哪几步？

**宿主选择入口。** 服务入口把运行协调器、配置编译器和领域任务集中导出。使用方可以从同一入口取到它们。要确定一次请求选中了哪条路径，需继续看 [Service 如何取得运行时](call-flow.md#evidence-E-T01-C1-01)。

**契约约束返回内容。** 边界清单划分 Agent 和宿主的责任。接口清单同时读取工具内核的禁止输出字段和结果类型。类型不会在运行中拦截请求，真正的检查见[契约校验断言](call-flow.md#evidence-E-T01-C2-02)。

**确认实际效果。** 宿主可以在分派前取消请求，工具也能在准入时拒绝。即使模型有回答，仍需区分[宿主收到请求](call-flow.md#evidence-E-T01-C1-03)、处理器返回结果与[知识网关确认写入](../08-evidence-knowledge/call-flow.md#evidence-E-T08-C2-03)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
