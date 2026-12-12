---
schemaVersion: 1
diagramId: 02-service-orchestration-imports
topic: "02"
title: 服务装配与编排 · 直接依赖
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
  - src/agent/profiles/presets/index.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
  - src/agent/strategies/PipelineStrategy.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:fd24aa5bb9135d3272bf58d406c065cb08fadd6b147624f13e68b9bb8d15ea36
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: AST
---

# 服务装配与编排 · 精选直接依赖

从编译器找到声明来源，再看工厂与 Builder 的引入方向。预设引用阶段构造函数，只有展开时才产生该次实例。

选取本专题入口的最多8条直接依赖；完整库存可在阅读器「文件与依赖」查看。以仓库全路径为节点身份，同名文件不会合并。Core／Node／第三方包只在完整探索器的外部边界出现。

## 导入 · AgentProfileCompiler、AgentProfileRegistry

```mermaid
flowchart TB
  accTitle: 导入 · AgentProfileCompiler、AgentProfileRegistry
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["AgentProfileCompiler.ts"]
  n1["AgentProfileRegistry.ts"]
  n2["AgentStageFactoryRegistry.ts"]
  n3["index.ts"]
  n0 -->|"E-T02-D1-01 直接导入"| n1
  n0 -->|"E-T02-D1-02 直接导入"| n2
  n2 -->|"E-T02-D1-04 直接导入"| n3
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| AgentProfileCompiler.ts | `src/agent/profiles/AgentProfileCompiler.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentProfileRegistry.ts | `src/agent/profiles/AgentProfileRegistry.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentStageFactoryRegistry.ts | `src/agent/profiles/AgentStageFactoryRegistry.ts`；文件直接依赖，箭头不表示执行先后。 |
| index.ts | `src/agent/profiles/presets/index.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T02-D1-01 | `src/agent/profiles/AgentProfileCompiler.ts` → `src/agent/profiles/AgentProfileRegistry.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./AgentProfileRegistry.js；第 13 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T02-D1-02 | `src/agent/profiles/AgentProfileCompiler.ts` → `src/agent/profiles/AgentStageFactoryRegistry.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./AgentStageFactoryRegistry.js；第 14 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T02-D1-04 | `src/agent/profiles/AgentStageFactoryRegistry.ts` → `src/agent/profiles/presets/index.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../profiles/presets/index.js；第 15 行，kind=import，typeOnly=false。只证明结构关系。 |

## 导入 · index、PipelineStrategy

```mermaid
flowchart TB
  accTitle: 导入 · index、PipelineStrategy
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["index.ts"]
  n1["PipelineStrategy.ts"]
  n2["AgentRuntimeBuilder.ts"]
  n3["AgentProfileCompiler.ts"]
  n4["AgentService.ts"]
  n5["AgentRunCoordinator.ts"]
  n0 -->|"E-T02-D2-01 直接导入"| n1
  n2 -->|"E-T02-D2-02 直接导入"| n3
  n2 -->|"E-T02-D2-03 直接导入"| n0
  n4 -->|"E-T02-D2-04 直接导入"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| index.ts | `src/agent/profiles/presets/index.ts`；文件直接依赖，箭头不表示执行先后。 |
| PipelineStrategy.ts | `src/agent/strategies/PipelineStrategy.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentRuntimeBuilder.ts | `src/agent/service/AgentRuntimeBuilder.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentProfileCompiler.ts | `src/agent/profiles/AgentProfileCompiler.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentService.ts | `src/agent/service/AgentService.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentRunCoordinator.ts | `src/agent/coordination/AgentRunCoordinator.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T02-D2-01 | `src/agent/profiles/presets/index.ts` → `src/agent/strategies/PipelineStrategy.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../../strategies/PipelineStrategy.js；第 14 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T02-D2-02 | `src/agent/service/AgentRuntimeBuilder.ts` → `src/agent/profiles/AgentProfileCompiler.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../profiles/AgentProfileCompiler.js；第 6 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T02-D2-03 | `src/agent/service/AgentRuntimeBuilder.ts` → `src/agent/profiles/presets/index.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../profiles/presets/index.js；第 10 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T02-D2-04 | `src/agent/service/AgentService.ts` → `src/agent/coordination/AgentRunCoordinator.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../coordination/AgentRunCoordinator.js；第 5 行，kind=import，typeOnly=false。只证明结构关系。 |



历史边 E-T02-D1-03 已撤回：Compiler不再导入PRESETS执行id-as-preset回退。工厂和Builder的preset依赖仍保留，各边ID不变。
