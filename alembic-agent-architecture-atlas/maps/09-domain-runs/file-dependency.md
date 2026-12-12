---
schemaVersion: 1
diagramId: 09-domain-runs-imports
topic: "09"
title: 领域任务 · 直接依赖
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/evaluation/gateEvaluators.ts
  - src/agent/profiles/AgentStageFactoryRegistry.ts
  - src/agent/runs/evolution/EvolutionAgentRun.ts
  - src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts
  - src/agent/runs/plan/PlanAgentRun.ts
  - src/agent/runs/relation/RelationAgentRun.ts
  - src/agent/runs/scan/ScanAgentRun.ts
  - src/agent/runs/scan/ScanRunProjection.ts
  - src/agent/runs/systemTaskRunInput.ts
  - src/agent/runs/translation/TranslationAgentRun.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:7c2a038feac2636d56a1cdebaf0d5541459715a6d078c6cafe870f987e3c721d
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: AST
---

# 领域任务 · 精选直接依赖

沿各任务到服务和结果投影的依赖，区分共用的运行能力与每种任务独有的返回合同。

选取本专题入口的最多8条直接依赖；完整库存可在阅读器「文件与依赖」查看。以仓库全路径为节点身份，同名文件不会合并。Core／Node／第三方包只在完整探索器的外部边界出现。

## 导入 · EvolutionAgentRun、systemTaskRunInput

```mermaid
flowchart TB
  accTitle: 导入 · EvolutionAgentRun、systemTaskRunInput
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["EvolutionAgentRun.ts"]
  n1["systemTaskRunInput.ts"]
  n2["ScopedModuleMiningAgentRun.ts"]
  n3["PlanAgentRun.ts"]
  n4["RelationAgentRun.ts"]
  n0 -->|"E-T09-D1-01 直接导入"| n1
  n2 -->|"E-T09-D1-02 直接导入"| n1
  n3 -->|"E-T09-D1-03 直接导入"| n1
  n4 -->|"E-T09-D1-04 直接导入"| n1
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| EvolutionAgentRun.ts | `src/agent/runs/evolution/EvolutionAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |
| systemTaskRunInput.ts | `src/agent/runs/systemTaskRunInput.ts`；文件直接依赖，箭头不表示执行先后。 |
| ScopedModuleMiningAgentRun.ts | `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |
| PlanAgentRun.ts | `src/agent/runs/plan/PlanAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |
| RelationAgentRun.ts | `src/agent/runs/relation/RelationAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T09-D1-01 | `src/agent/runs/evolution/EvolutionAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 14 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D1-02 | `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 7 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D1-03 | `src/agent/runs/plan/PlanAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 18 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D1-04 | `src/agent/runs/relation/RelationAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 10 行，kind=import，typeOnly=false。只证明结构关系。 |

## 导入 · ScanAgentRun、systemTaskRunInput

```mermaid
flowchart TB
  accTitle: 导入 · ScanAgentRun、systemTaskRunInput
  accDescr: 这是文件直接导入，不是函数调用图；类型边不表示运行时执行。
  n0["ScanAgentRun.ts"]
  n1["systemTaskRunInput.ts"]
  n2["ScanRunProjection.ts"]
  n3["TranslationAgentRun.ts"]
  n4["AgentStageFactoryRegistry.ts"]
  n5["gateEvaluators.ts"]
  n0 -->|"E-T09-D2-01 直接导入"| n1
  n0 -->|"E-T09-D2-02 直接导入"| n2
  n3 -->|"E-T09-D2-03 直接导入"| n1
  n4 -->|"E-T09-D2-04 直接导入"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| ScanAgentRun.ts | `src/agent/runs/scan/ScanAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |
| systemTaskRunInput.ts | `src/agent/runs/systemTaskRunInput.ts`；文件直接依赖，箭头不表示执行先后。 |
| ScanRunProjection.ts | `src/agent/runs/scan/ScanRunProjection.ts`；文件直接依赖，箭头不表示执行先后。 |
| TranslationAgentRun.ts | `src/agent/runs/translation/TranslationAgentRun.ts`；文件直接依赖，箭头不表示执行先后。 |
| AgentStageFactoryRegistry.ts | `src/agent/profiles/AgentStageFactoryRegistry.ts`；文件直接依赖，箭头不表示执行先后。 |
| gateEvaluators.ts | `src/agent/evaluation/gateEvaluators.ts`；文件直接依赖，箭头不表示执行先后。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T09-D2-01 | `src/agent/runs/scan/ScanAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 6 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D2-02 | `src/agent/runs/scan/ScanAgentRun.ts` → `src/agent/runs/scan/ScanRunProjection.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ./ScanRunProjection.js；第 7 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D2-03 | `src/agent/runs/translation/TranslationAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../systemTaskRunInput.js；第 8 行，kind=import，typeOnly=false。只证明结构关系。 |
| E-T09-D2-04 | `src/agent/profiles/AgentStageFactoryRegistry.ts` → `src/agent/evaluation/gateEvaluators.ts` | 未覆盖：静态依赖由本图谱解析器反例测试支持；不把 import 当作行为覆盖。 | TypeScript AST 解析 ../evaluation/gateEvaluators.js；第 7 行，kind=import，typeOnly=false。只证明结构关系。 |
