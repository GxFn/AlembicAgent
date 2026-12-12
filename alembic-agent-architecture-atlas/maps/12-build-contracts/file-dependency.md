---
schemaVersion: 1
diagramId: 12-build-contracts-imports
topic: "12"
title: 外部消费者从哪些公开入口接入严格生产？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - scripts/fixtures/strict-public-connected-probe.mjs
  - src/evaluation.ts
  - src/production.ts
  - src/runs.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:f150b1fe45aea242b8af76d24d72c10c9c2e3b3ef2735cda8d9bbdb2f6ae82ae
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 外部消费者从哪些公开入口接入严格生产？

从探针脚本向右看。三条边都通过公开模块名解析，分别取得评审、生产和任务能力。点选连线可比较原始包名和本次采样解析到的仓库文件。

```mermaid
flowchart LR
  accTitle: 外部消费者从哪些公开入口接入严格生产？
  accDescr: 本地能解析，离发布验收还差什么？
  n0["strict-public-connected-probe.mjs"]
  n1["evaluation.ts"]
  n2["production.ts"]
  n3["runs.ts"]
  n0 -->|"E-T12-D1-01 值导入"| n1
  n0 -->|"E-T12-D1-02 值导入"| n2
  n0 -->|"E-T12-D1-03 值导入"| n3
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| **strict-public-connected-probe.mjs** | `scripts/fixtures/strict-public-connected-probe.mjs`　模拟公开包的消费者，组合严格计划、生产与评审能力。 |
| evaluation.ts | `src/evaluation.ts`　汇出评审器和证据投影。 |
| production.ts | `src/production.ts`　汇出严格生产、持久评审与台账工厂。 |
| runs.ts | `src/runs.ts`　汇出领域任务入口。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T12-D1-01 | `scripts/fixtures/strict-public-connected-probe.mjs` → `src/evaluation.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L7–11 值导入 · `createFrozenEvidenceProjection, IndependentValueReviewer, InvestigatedEmptyReviewer`。公开评审入口提供冻结投影和评审器。 |
| E-T12-D1-02 | `scripts/fixtures/strict-public-connected-probe.mjs` → `src/production.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L12–26 值导入 · `createDurableSemanticReviewRuntime, createProductionEvidenceLedgerAuthority, createStrictAnalysisContextProjectionV1, createStrictAnalysisEpochSnapshotV1, createStrictAnalysisExpansionPortV1, createStrictAnalysisFixpointV1, createStrictAnalysisGateOutcomeV1, createStrictHypothesisExpressionSetReceiptV1, createStrictProducerExpressionSetV1, createStrictProducerLineageReceiptV1, DurableSemanticReviewRuntimeError, validateStrictAnalysisEpochTransitionV1, validateStrictAnalystEpochV1`。公开生产入口提供台账与评审运行时工厂。 |
| E-T12-D1-03 | `scripts/fixtures/strict-public-connected-probe.mjs` → `src/runs.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L27 值导入 · `runStrictPlanAgent`。公开任务入口提供严格计划运行函数。 |

## 本地能解析，离发布验收还差什么？

**检查装配。** 脚本从三个入口取得工厂、评审器和任务函数，再组合真实执行器与受控输入。静态解析只说明源码能找到声明，运行过程见[探针如何取得执行回执](call-flow.md#evidence-E-T12-C2-01)。

**检查中断位置。** 包入口缺失可能在加载时就失败。执行阶段仍需验证来源身份、评审请求和返回见证。查看[持久评审的独立测试](call-flow.md#evidence-E-T12-C2-03)时，注意区分测试断言和消费探针自身的检查。

**限定结论。** 暂存包能导入、进程重开后能读回记录、发布到注册表是三个独立结果。本次复核没有执行产品打包、外部消费探针或发布。有关新进程验证的要求见[探针的读回检查](call-flow.md#evidence-E-T12-C2-02)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
