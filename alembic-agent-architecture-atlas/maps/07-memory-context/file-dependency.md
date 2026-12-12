---
schemaVersion: 1
diagramId: 07-memory-context-imports
topic: "07"
title: 记忆、上下文与提示 · 直接依赖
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

# 记忆、上下文与提示 · 精选直接依赖

沿上下文工厂、协调器与存储的引入方向，核对哪些对象由运行时按次新建，哪些必须由宿主提供。

选取本专题入口的8条直接依赖；完整库存可在阅读器「文件与依赖」查看。以仓库全路径为节点身份，同名文件不会合并。同一对文件可能同时存在 type 和 value import，下表列出已读声明，不能把第一条 type import 的标记当作整条文件边的运行语义。Core／Node／第三方包只在完整探索器的外部边界出现。

## 导入 · ContextWindow、l4MemoryPackage

```mermaid
flowchart TB
  accTitle: 导入 · ContextWindow、l4MemoryPackage
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["ContextWindow.ts"]
  n1["l4MemoryPackage.ts"]
  n2["MemoryConsolidator.ts"]
  n3["MemoryStore.ts"]
  n4["MemoryCoordinator.ts"]
  n5["ActiveContext.ts"]
  n6["MemoryPrompt.ts"]
  n0 -->|"E-T07-D1-01 直接导入"| n1
  n2 -->|"E-T07-D1-02 直接导入"| n3
  n4 -->|"E-T07-D1-03 直接导入"| n5
  n4 -->|"E-T07-D1-04 直接导入"| n6
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| ContextWindow.ts | `src/agent/context/ContextWindow.ts`；文件直接依赖，箭头不表示执行先后。 |
| l4MemoryPackage.ts | `src/agent/context/l4MemoryPackage.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryConsolidator.ts | `src/agent/memory/MemoryConsolidator.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryStore.ts | `src/agent/memory/MemoryStore.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryCoordinator.ts | `src/agent/memory/MemoryCoordinator.ts`；文件直接依赖，箭头不表示执行先后。 |
| ActiveContext.ts | `src/agent/memory/ActiveContext.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryPrompt.ts | `src/agent/memory/MemoryPrompt.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T07-D1-01 | `src/agent/context/ContextWindow.ts` → `src/agent/context/l4MemoryPackage.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./l4MemoryPackage.js；第 35 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T07-D1-02 | `src/agent/memory/MemoryConsolidator.ts` → `src/agent/memory/MemoryStore.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryStore.js；第 17 行是 type import，第 18 行另有 MemoryStore 与容量常量的 value import；这条文件聚合边包含两种依赖，不是纯类型依赖。只证明导入关系，事务调用另看调用地图。 |
| E-T07-D1-03 | `src/agent/memory/MemoryCoordinator.ts` → `src/agent/memory/ActiveContext.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./ActiveContext.js；第 21 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T07-D1-04 | `src/agent/memory/MemoryCoordinator.ts` → `src/agent/memory/MemoryPrompt.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryPrompt.js；第 22 行，kind=import，typeOnly=false。只证明结构关系。 |

## 导入 · MemoryRetriever、MemoryConsolidator

```mermaid
flowchart TB
  accTitle: 导入 · MemoryRetriever、MemoryConsolidator
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["MemoryRetriever.ts"]
  n1["MemoryConsolidator.ts"]
  n2["MemoryStore.ts"]
  n3["PersistentMemory.ts"]
  n0 -->|"E-T07-D2-01 直接导入"| n1
  n0 -->|"E-T07-D2-02 直接导入"| n2
  n3 -->|"E-T07-D2-03 直接导入"| n1
  n3 -->|"E-T07-D2-04 直接导入"| n0
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| MemoryRetriever.ts | `src/agent/memory/MemoryRetriever.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryConsolidator.ts | `src/agent/memory/MemoryConsolidator.ts`；文件直接依赖，箭头不表示执行先后。 |
| MemoryStore.ts | `src/agent/memory/MemoryStore.ts`；文件直接依赖，箭头不表示执行先后。 |
| PersistentMemory.ts | `src/agent/memory/PersistentMemory.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T07-D2-01 | `src/agent/memory/MemoryRetriever.ts` → `src/agent/memory/MemoryConsolidator.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryConsolidator.js；第 18 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T07-D2-02 | `src/agent/memory/MemoryRetriever.ts` → `src/agent/memory/MemoryStore.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryStore.js；第 28 行是 type import，第 29 行另有 MemoryStore 与容量常量的 value import；文件聚合边同时含类型和运行时值依赖，不等于已执行数据库读取。 |
| E-T07-D2-03 | `src/agent/memory/PersistentMemory.ts` → `src/agent/memory/MemoryConsolidator.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryConsolidator.js；第 26–30 行是候选/配置/统计的 type import，第 31 行另导入 MemoryConsolidator 类值；文件聚合边同时含类型与运行时组装依赖。 |
| E-T07-D2-04 | `src/agent/memory/PersistentMemory.ts` → `src/agent/memory/MemoryRetriever.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./MemoryRetriever.js；第 34–41 行是检索合同的 type import，第 42 行另导入 MemoryRetriever 类值；文件聚合边同时含类型与运行时组装依赖。 |
