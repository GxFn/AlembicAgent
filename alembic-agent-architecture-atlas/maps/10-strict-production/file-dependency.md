---
schemaVersion: 1
diagramId: 10-strict-production-imports
topic: "10"
title: 严格生产的入口、阶段和评审由谁负责？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/evaluation/DurableSemanticReviewRuntime.ts
  - src/agent/evaluation/IndependentValueReviewer.ts
  - src/agent/evidence/ProductionEvidenceLedgerAuthority.ts
  - src/agent/production/StrictProductionPipeline.ts
  - src/agent/production/StrictProductionPrompts.ts
  - src/agent/production/StrictProductionStages.ts
  - src/agent/production/strict/analysisLoop.ts
  - src/agent/production/strict/analyst.ts
  - src/agent/production/strict/expressions.ts
  - src/agent/production/strict/lineage.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:67383dce866500e3dea84bac96726dfed7176167de242ec20d6fd14c9efcf6af
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 严格生产的入口、阶段和评审由谁负责？

从 `StrictProductionPipeline.ts` 的四条再导出读起。它把分析、候选、表达和来源关系汇到一个入口。再看阶段装配与两条评审路径，判断每一层分别能证明什么。

```mermaid
flowchart LR
  accTitle: 严格生产的入口、阶段和评审由谁负责？
  accDescr: 有了候选和模型评分，为什么还不能确认通过？
  n0["DurableSemanticReviewRuntime.ts"]
  n1["ProductionEvidenceLedgerAuthority.ts"]
  n2["IndependentValueReviewer.ts"]
  n3["lineage.ts"]
  n4["StrictProductionPipeline.ts"]
  n5["analysisLoop.ts"]
  n6["analyst.ts"]
  n7["expressions.ts"]
  n8["StrictProductionStages.ts"]
  n9["StrictProductionPrompts.ts"]
  n0 -->|"E-T10-D1-01 混合导入"| n1
  n2 -->|"E-T10-D1-02 混合导入"| n3
  n4 -->|"E-T10-D1-03 再导出"| n5
  n4 -->|"E-T10-D1-04 再导出"| n6
  n4 -->|"E-T10-D2-01 再导出"| n7
  n4 -->|"E-T10-D2-02 再导出"| n3
  n8 -->|"E-T10-D2-03 混合导入"| n4
  n8 -->|"E-T10-D2-04 值导入"| n9
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| DurableSemanticReviewRuntime.ts | `src/agent/evaluation/DurableSemanticReviewRuntime.ts`　绑定评审执行所需的台账、见证和模型端口。 |
| ProductionEvidenceLedgerAuthority.ts | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`　约束生产台账身份和读写端口。 |
| IndependentValueReviewer.ts | `src/agent/evaluation/IndependentValueReviewer.ts`　检查评审结构、评分、裁决及引用。 |
| lineage.ts | `src/agent/production/strict/lineage.ts`　核对生产来源、父节点与因果修复链。 |
| **StrictProductionPipeline.ts** | `src/agent/production/StrictProductionPipeline.ts`　集中再导出严格生产的各层能力。 |
| analysisLoop.ts | `src/agent/production/strict/analysisLoop.ts`　建立分析快照，校验轮次之间的变化。 |
| analyst.ts | `src/agent/production/strict/analyst.ts`　验证分析轮次，计算可交付生产的候选。 |
| expressions.ts | `src/agent/production/strict/expressions.ts`　创建生产表达集和表达集回执。 |
| StrictProductionStages.ts | `src/agent/production/StrictProductionStages.ts`　装配分析、扩展与生产各阶段。 |
| StrictProductionPrompts.ts | `src/agent/production/StrictProductionPrompts.ts`　根据当前阶段、输入和限制构造提示。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T10-D1-01 | `src/agent/evaluation/DurableSemanticReviewRuntime.ts` → `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L24–27 混合导入 · `type ProductionEvidenceLedgerReadFacetV1, resolveProductionEvidenceLedgerReadBinding`。从生产台账解析真实的读取绑定。 |
| E-T10-D1-02 | `src/agent/evaluation/IndependentValueReviewer.ts` → `src/agent/production/strict/lineage.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L5–8 混合导入 · `canonicalizeStrictEvidenceProjection, type StrictEvidenceProjectionErrorCodesV1`。按规范化投影核对证据引用。 |
| E-T10-D1-03 | `src/agent/production/StrictProductionPipeline.ts` → `src/agent/production/strict/analysisLoop.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L2–18 混合再导出 · `createStrictAnalysisContextProjectionV1, createStrictAnalysisEpochSnapshotV1, createStrictAnalysisExpansionPortV1, createStrictAnalysisGateOutcomeV1, type StrictAnalysisContextInputV1, type StrictAnalysisContextProjectionV1, type StrictAnalysisEpochSnapshotInputV1, type StrictAnalysisEpochSnapshotV1, type StrictAnalysisEpochTransitionV1, type StrictAnalysisExpansionPortInputV1, StrictAnalysisExpansionPortV1, type StrictAnalysisGateOutcomeInputV1, type StrictAnalysisGateOutcomeV1, type StrictAnalysisLoopLimitsV1, validateStrictAnalysisEpochTransitionV1`。汇出分析上下文、快照和转移校验。 |
| E-T10-D1-04 | `src/agent/production/StrictProductionPipeline.ts` → `src/agent/production/strict/analyst.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L19–29 混合再导出 · `type CreateStrictAnalysisFixpointInputV1, createStrictAnalysisFixpointV1, type ProducerEligibleHypothesisV1, type StrictAnalystEpochInputV1, type StrictAnalystEpochV1, type StrictFalsificationInputV1, type StrictHypothesisDispositionV1, type StrictInductionInputV1, validateStrictAnalystEpochV1`。汇出分析轮次校验和稳定候选集合。 |
| E-T10-D2-01 | `src/agent/production/StrictProductionPipeline.ts` → `src/agent/production/strict/expressions.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L30–41 混合再导出 · `type CreateStrictHypothesisExpressionSetReceiptInputV1, type CreateStrictProducerExpressionSetInputV1, createStrictHypothesisExpressionSetReceiptV1, createStrictProducerExpressionSetV1, type FullAuthoredProjectionV1, type StrictExpressionTerminalResolutionV1, type StrictProducerExpressionSetV1, type StrictProducerProposalInputV1, type StrictProducerProposalV1, type StrictProducerZeroDispositionV1`。汇出表达集及对应回执。 |
| E-T10-D2-02 | `src/agent/production/StrictProductionPipeline.ts` → `src/agent/production/strict/lineage.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L43–51 混合再导出 · `type CausalRepairNodeV1, type CreateCausalRepairNodeInputV1, type CreateStrictProducerLineageReceiptInputV1, createCausalRepairNodeV1, createStrictProducerLineageReceiptV1, type StrictProducerEvidenceProjectionV1, type StrictProducerLineageReceiptV1`。汇出父子来源与修复记录。 |
| E-T10-D2-03 | `src/agent/production/StrictProductionStages.ts` → `src/agent/production/StrictProductionPipeline.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L4–11 混合导入 · `createStrictAnalysisEpochSnapshotV1, type StrictAnalysisEpochSnapshotV1, type StrictAnalysisExpansionPortV1, type StrictAnalysisGateOutcomeV1, type StrictAnalysisLoopLimitsV1, validateStrictAnalysisEpochTransitionV1`。阶段装配从统一入口取得快照能力。 |
| E-T10-D2-04 | `src/agent/production/StrictProductionStages.ts` → `src/agent/production/StrictProductionPrompts.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L12 值导入 · `buildStrictAnalystPrompt, buildStrictProducerPrompt`。按阶段选择分析或生产提示。 |

## 有了候选和模型评分，为什么还不能确认通过？

**先找执行点。** 阶段装配按当前轮次和限制构造提示，再调用注入的事实扩展端口并传递信号。端口返回后还需比较前后快照，确认新增义务来自真实变化。见[信号传递](call-flow.md#evidence-E-T10-C1-02)与[前后快照校验](call-flow.md#evidence-E-T10-C1-03)。

**再核引用。** 生产侧校验提案和父节点关系，独立评审按规范化的证据投影检查引用。即便模型给出高分，引用无效或评分与裁决矛盾也可能被拒绝。对照[评审输出断言](call-flow.md#evidence-E-T10-C2-02)。

**最后看可复核的记录。** 持久评审运行时从生产权限对象取得只读绑定。结构相似的替身不能证明台账身份。检查[读取权限的来源](call-flow.md#evidence-E-T10-C2-03)，再区分评审回执和[知识写入回执](../08-evidence-knowledge/failure-and-receipts.md)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
