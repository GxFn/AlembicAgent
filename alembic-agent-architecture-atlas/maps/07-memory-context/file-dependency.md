---
schemaVersion: 1
diagramId: 07-memory-context-imports
topic: "07"
title: 本轮提示、历史摘要和长期记忆在哪里分开？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/context/ContextWindow.ts
  - src/agent/context/l4MemoryPackage.ts
  - src/agent/memory/ActiveContext.ts
  - src/agent/memory/MemoryConsolidator.ts
  - src/agent/memory/MemoryCoordinator.ts
  - src/agent/memory/MemoryPrompt.ts
  - src/agent/memory/MemoryRetriever.ts
  - src/agent/memory/MemoryStore.ts
  - src/agent/memory/PersistentMemory.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:316087325363c57a5ea3ccde014a16ab3d3ffb81c5862b0e6a0d4e44403117f2
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 本轮提示、历史摘要和长期记忆在哪里分开？

从 `PersistentMemory.ts` 看共用的存储，再分别找到 `MemoryCoordinator.ts` 和 `ContextWindow.ts`。向模型补入的提示、压缩后的对话和写入数据库的记忆，具有不同的有效期。

```mermaid
flowchart LR
  accTitle: 本轮提示、历史摘要和长期记忆在哪里分开？
  accDescr: 怎样证明信息在下一轮仍然可用？
  n0["ContextWindow.ts"]
  n1["l4MemoryPackage.ts"]
  n2["MemoryConsolidator.ts"]
  n3["MemoryStore.ts"]
  n4["MemoryCoordinator.ts"]
  n5["ActiveContext.ts"]
  n6["MemoryPrompt.ts"]
  n7["MemoryRetriever.ts"]
  n8["PersistentMemory.ts"]
  n0 -->|"E-T07-D1-01 混合导入"| n1
  n2 -->|"E-T07-D1-02 混合导入"| n3
  n4 -->|"E-T07-D1-03 值导入"| n5
  n4 -->|"E-T07-D1-04 混合导入"| n6
  n7 -->|"E-T07-D2-01 值导入"| n2
  n7 -->|"E-T07-D2-02 混合导入"| n3
  n8 -->|"E-T07-D2-03 混合导入"| n2
  n8 -->|"E-T07-D2-04 混合导入"| n7
  n8 -->|"E-T07-CTX-01 混合导入"| n3
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| ContextWindow.ts | `src/agent/context/ContextWindow.ts`　管理对话历史并控制压缩结果何时替换旧内容。 |
| l4MemoryPackage.ts | `src/agent/context/l4MemoryPackage.ts`　组织深度压缩所需的记忆包与摘要表示。 |
| MemoryConsolidator.ts | `src/agent/memory/MemoryConsolidator.ts`　合并候选记忆并处理冲突。 |
| MemoryStore.ts | `src/agent/memory/MemoryStore.ts`　操作宿主提供的数据库并核对语义记忆表。 |
| MemoryCoordinator.ts | `src/agent/memory/MemoryCoordinator.ts`　按作用域协调活跃上下文和提示预算。 |
| ActiveContext.ts | `src/agent/memory/ActiveContext.ts`　保存活跃任务的工作上下文。 |
| MemoryPrompt.ts | `src/agent/memory/MemoryPrompt.ts`　分配记忆预算并组织提示材料。 |
| MemoryRetriever.ts | `src/agent/memory/MemoryRetriever.ts`　按查询取回并筛选记忆。 |
| **PersistentMemory.ts** | `src/agent/memory/PersistentMemory.ts`　统一提供记忆读写、固化和检索入口。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T07-D1-01 | `src/agent/context/ContextWindow.ts` → `src/agent/context/l4MemoryPackage.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L35–43 混合导入 · `buildL4MemoryPackage, formatL4MemorySummary, L4_DISTILL_FAILED_STATE_KEY, type L4MemoryPackage, type L4MemoryPackageInput, renderL4MemoryPackage, validateL4Summary`。摘要包提供格式化与失败状态。 |
| E-T07-D1-02 | `src/agent/memory/MemoryConsolidator.ts` → `src/agent/memory/MemoryStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L17 类型导入 · `type DeserializedMemory, type MemoryRow, type MemoryUpdates` / L18 值导入 · `MEMORY_STORE_MAX_MEMORIES, MemoryStore`。固化过程使用存储对象及条目类型。 |
| E-T07-D1-03 | `src/agent/memory/MemoryCoordinator.ts` → `src/agent/memory/ActiveContext.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L21 值导入 · `ActiveContext`。保存当前活跃上下文。 |
| E-T07-D1-04 | `src/agent/memory/MemoryCoordinator.ts` → `src/agent/memory/MemoryPrompt.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L22–30 混合导入 · `allocateMemoryBudget, DEFAULT_MEMORY_BUDGET, type MemoryBudgetAllocation, type MemoryMode, type MemoryPromptPort, projectMemorySection, readPersistentMemorySection`。按提示预算组织有限的工作记忆。 |
| E-T07-D2-01 | `src/agent/memory/MemoryRetriever.ts` → `src/agent/memory/MemoryConsolidator.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L18 值导入 · `hasKoreanNegation`。检索路径只复用韩语否定判断，不能据此认定触发固化。 |
| E-T07-D2-02 | `src/agent/memory/MemoryRetriever.ts` → `src/agent/memory/MemoryStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L28 类型导入 · `type DeserializedMemory, type MemoryRow` / L29 值导入 · `MEMORY_STORE_MAX_MEMORIES, MemoryStore`。检索使用存储和条目上限。 |
| E-T07-D2-03 | `src/agent/memory/PersistentMemory.ts` → `src/agent/memory/MemoryConsolidator.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L26–30 类型导入 · `type CandidateMemory, type ConsolidateOptions, type ConsolidateStats` / L31 值导入 · `MemoryConsolidator`。门面将候选记忆交给固化器。 |
| E-T07-D2-04 | `src/agent/memory/PersistentMemory.ts` → `src/agent/memory/MemoryRetriever.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L34–41 类型导入 · `type AppendEntry, type EmbeddingFn, type LoadOptions, type PromptSectionOptions, type RetrieveOptions, type ScoredMemory` / L42 值导入 · `MemoryRetriever`。门面将查询委托给检索器。 |
| E-T07-CTX-01 | `src/agent/memory/PersistentMemory.ts` → `src/agent/memory/MemoryStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L43–48 类型导入 · `type DeserializedMemory, type MemoryInput, type MemoryUpdates, type SqliteDatabase` / L49 值导入 · `MemoryStore`。共用存储实例承接读写。 |

## 怎样证明信息在下一轮仍然可用？

**本轮注入。** 上下文工厂建立作用域，协调器选择活跃上下文并计算提示预算。系统任务在请求模型前按阶段和作用域取动态提示。当前请求里出现某条信息，无法推断它已经进入长期存储。可查[没有匹配记忆时的提示](call-flow.md#evidence-E-T07-C1-02)。

**替换历史。** 上下文窗口整理出 L4 摘要后，还会检查取消信号、原历史和修订号，确认关键材料仍在才替换历史。若模型响应迟到或信息不完整，应检查[历史是否保持原样](call-flow.md#evidence-E-T07-C3-01)。

**持久化与检索。** `PersistentMemory` 将固化和检索交给两个对象，两者共享存储。查询命中与写入成功要分开验证。对照[替换写入失败时保留旧记忆](call-flow.md#evidence-E-T07-C2-03)及[数据库形状漂移时提前失败](call-flow.md#evidence-E-T07-C2-04)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
