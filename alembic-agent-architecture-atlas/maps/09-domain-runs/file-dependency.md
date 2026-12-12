---
schemaVersion: 1
diagramId: 09-domain-runs-imports
topic: "09"
title: 六类任务共用输入，为什么不能共用成功判据？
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
generatedBy: mixed
---

# 六类任务共用输入，为什么不能共用成功判据？

沿指向 `systemTaskRunInput.ts` 的箭头找六个任务入口。扫描还直接依赖结果投影，演进门由阶段工厂装配。共用的是请求结构，各任务仍要独立解释返回值。

```mermaid
flowchart LR
  accTitle: 六类任务共用输入，为什么不能共用成功判据？
  accDescr: 在哪里判断任务真正完成？
  n0["EvolutionAgentRun.ts"]
  n1["systemTaskRunInput.ts"]
  n2["ScopedModuleMiningAgentRun.ts"]
  n3["PlanAgentRun.ts"]
  n4["RelationAgentRun.ts"]
  n5["ScanAgentRun.ts"]
  n6["ScanRunProjection.ts"]
  n7["TranslationAgentRun.ts"]
  n8["AgentStageFactoryRegistry.ts"]
  n9["gateEvaluators.ts"]
  n0 -->|"E-T09-D1-01 混合导入"| n1
  n2 -->|"E-T09-D1-02 混合导入"| n1
  n3 -->|"E-T09-D1-03 混合导入"| n1
  n4 -->|"E-T09-D1-04 混合导入"| n1
  n5 -->|"E-T09-D2-01 混合导入"| n1
  n5 -->|"E-T09-D2-02 混合导入"| n6
  n7 -->|"E-T09-D2-03 混合导入"| n1
  n8 -->|"E-T09-D2-04 值导入"| n9
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| EvolutionAgentRun.ts | `src/agent/runs/evolution/EvolutionAgentRun.ts`　发起演进审计，检查已完成与遗漏的条目。 |
| **systemTaskRunInput.ts** | `src/agent/runs/systemTaskRunInput.ts`　合并系统任务输入、执行选项和可选控制信号。 |
| ScopedModuleMiningAgentRun.ts | `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`　按模块范围、文件归属和预算发起挖掘。 |
| PlanAgentRun.ts | `src/agent/runs/plan/PlanAgentRun.ts`　运行计划选择并校验允许的选择项。 |
| RelationAgentRun.ts | `src/agent/runs/relation/RelationAgentRun.ts`　发起关系发现并解析阶段输出。 |
| ScanAgentRun.ts | `src/agent/runs/scan/ScanAgentRun.ts`　准备扫描上下文，执行后调用结果投影。 |
| ScanRunProjection.ts | `src/agent/runs/scan/ScanRunProjection.ts`　从已有工具回执中提取可确认的扫描成果。 |
| TranslationAgentRun.ts | `src/agent/runs/translation/TranslationAgentRun.ts`　解析译文并在缺字段时保留原文。 |
| AgentStageFactoryRegistry.ts | `src/agent/profiles/AgentStageFactoryRegistry.ts`　装配阶段配置，包括演进判定阶段。 |
| gateEvaluators.ts | `src/agent/evaluation/gateEvaluators.ts`　定义演进等阶段的判定规则。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T09-D1-01 | `src/agent/runs/evolution/EvolutionAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L14 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。演进审计带入待核对的任务范围。 |
| E-T09-D1-02 | `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L7 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。模块挖掘按计算后的范围和预算构造请求。 |
| E-T09-D1-03 | `src/agent/runs/plan/PlanAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L18 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。计划选择显式限制工具。 |
| E-T09-D1-04 | `src/agent/runs/relation/RelationAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L10 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。关系任务传入批次与信号。 |
| E-T09-D2-01 | `src/agent/runs/scan/ScanAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L6 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。扫描任务提供范围和上下文。 |
| E-T09-D2-02 | `src/agent/runs/scan/ScanAgentRun.ts` → `src/agent/runs/scan/ScanRunProjection.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L7 混合导入 · `projectScanRunResult, type ScanKnowledgeProjection`。对 Service 返回值再做业务投影。 |
| E-T09-D2-03 | `src/agent/runs/translation/TranslationAgentRun.ts` → `src/agent/runs/systemTaskRunInput.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L8 混合导入 · `buildSystemTaskRunInput, type SystemTaskRunSignals`。翻译任务构造结构化输出请求。 |
| E-T09-D2-04 | `src/agent/profiles/AgentStageFactoryRegistry.ts` → `src/agent/evaluation/gateEvaluators.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L7 值导入 · `EVOLUTION_GATE_STAGE`。阶段工厂引用演进门定义。 |

## 在哪里判断任务真正完成？

**组装输入。** 各入口选择配置、消息和上下文。`buildSystemTaskRunInput` 合并已有执行选项和已提供的取消信号、检查函数、超时值。未传信号时保留原来的请求形状。请求最终由服务执行。可查[严格计划每次尝试如何传递信号](call-flow.md#evidence-E-T09-C1-02)。

**按任务检查。** 扫描从工具回执提取已确认的提交，演进按预期标识检查遗漏，翻译可以逐字段保留原文。即使 Service 报告成功，这三种业务结果也不能用同一个计数表示。对照[扫描投影](call-flow.md#evidence-E-T09-C1-04)、[遗漏项](call-flow.md#evidence-E-T09-C2-01)与[部分译文](call-flow.md#evidence-E-T09-C2-03)。

**阶段与入口分开。** 工厂引用演进门，说明装配阶段可以选择它。图中没有从六个任务入口直接连向该门，判断它是否参与一次运行还需查该次配置和阶段结果。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
