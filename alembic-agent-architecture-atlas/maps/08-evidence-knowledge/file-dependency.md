---
schemaVersion: 1
diagramId: 08-evidence-knowledge-imports
topic: "08"
title: 读到代码、记入证据和创建知识差在哪里？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/evidence/EvidenceCapture.ts
  - src/agent/evidence/EvidenceLedgerStore.ts
  - src/agent/evidence/ProductionEvidenceLedgerAuthority.ts
  - src/agent/runtime/toolPipeline/observations.ts
  - src/tools/runtime/handlers/evidence.ts
  - src/tools/runtime/handlers/knowledge/authoring.ts
  - src/tools/runtime/handlers/knowledge/submission.ts
  - src/tools/runtime/handlers/knowledge/submissionResult.ts
  - src/tools/runtime/handlers/recipeProductionAdapter.ts
  - src/tools/runtime/handlers/submitEvidenceExpansion.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:d6367c102b0856aa244fc264f434e5eec4abe0ba870c3426d7cf08a903801b6a
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 读到代码、记入证据和创建知识差在哪里？

从 `submission.ts` 分别看提交前的准备和提交后的结果分类，再回到 `observations.ts`。前者消费已有证据，后者观察工具返回。台账条目和知识条目各有自己的确认点。

```mermaid
flowchart LR
  accTitle: 读到代码、记入证据和创建知识差在哪里？
  accDescr: 失败后该重采证据，还是核对写入回执？
  n0["EvidenceCapture.ts"]
  n1["evidence.ts"]
  n2["ProductionEvidenceLedgerAuthority.ts"]
  n3["EvidenceLedgerStore.ts"]
  n4["observations.ts"]
  n5["authoring.ts"]
  n6["recipeProductionAdapter.ts"]
  n7["submitEvidenceExpansion.ts"]
  n8["submission.ts"]
  n9["submissionResult.ts"]
  n0 -->|"E-T08-D1-01 值导入"| n1
  n2 -->|"E-T08-D1-02 混合导入"| n3
  n4 -->|"E-T08-D1-03 值导入"| n0
  n5 -->|"E-T08-D1-04 值导入"| n6
  n5 -->|"E-T08-D2-01 值导入"| n7
  n8 -->|"E-T08-D2-02 值导入"| n5
  n8 -->|"E-T08-D2-03 混合导入"| n9
  n6 -->|"E-T08-D2-04 值导入"| n1
  n0 -->|"E-T08-CTX-01 类型导入"| n3
  n7 -->|"E-T08-CTX-02 值导入"| n1
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| EvidenceCapture.ts | `src/agent/evidence/EvidenceCapture.ts`　从合格信封生成证据条目，保留部分成功的标注。 |
| evidence.ts | `src/tools/runtime/handlers/evidence.ts`　提供脱敏标记汇总及证据引用失败分类。 |
| ProductionEvidenceLedgerAuthority.ts | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`　绑定生产台账身份和读写权限。 |
| EvidenceLedgerStore.ts | `src/agent/evidence/EvidenceLedgerStore.ts`　追加证据，读取已确认条目并检查来源新鲜度。 |
| observations.ts | `src/agent/runtime/toolPipeline/observations.ts`　在管道执行后按顺序采集证据、更新跟踪和记录观察。 |
| authoring.ts | `src/tools/runtime/handlers/knowledge/authoring.ts`　展开并验证引用，准备提交材料或给出拒绝原因。 |
| recipeProductionAdapter.ts | `src/tools/runtime/handlers/recipeProductionAdapter.ts`　将知识材料转换为生产输入。 |
| submitEvidenceExpansion.ts | `src/tools/runtime/handlers/submitEvidenceExpansion.ts`　解析提交所带的证据引用，报告缺失与失效。 |
| **submission.ts** | `src/tools/runtime/handlers/knowledge/submission.ts`　检查取消，调用宿主知识网关并按回执分支。 |
| submissionResult.ts | `src/tools/runtime/handlers/knowledge/submissionResult.ts`　分类创建、整合提案、重复、拒绝和阻断等去向。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T08-D1-01 | `src/agent/evidence/EvidenceCapture.ts` → `src/tools/runtime/handlers/evidence.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L23 值导入 · `summarizeRedactionMarkers`。采集时汇总脱敏标记。 |
| E-T08-D1-02 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` → `src/agent/evidence/EvidenceLedgerStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L11–17 混合导入 · `type EvidenceEntryDraft, type EvidenceLedgerContentProfile, EvidenceLedgerStore, type EvidenceRedactionContext, type EvidenceSourceDigestTable`。生产权限对象创建并约束证据存储。 |
| E-T08-D1-03 | `src/agent/runtime/toolPipeline/observations.ts` → `src/agent/evidence/EvidenceCapture.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L8–12 值导入 · `appendEvidenceAnnotation, captureEvidenceFromEnvelope, EvidenceCaptureError`。观察器在采集后追加已确认标注。 |
| E-T08-D1-04 | `src/tools/runtime/handlers/knowledge/authoring.ts` → `src/tools/runtime/handlers/recipeProductionAdapter.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L13 值导入 · `prepareRecipeProductionItem`。提交准备调用生产材料转换。 |
| E-T08-D2-01 | `src/tools/runtime/handlers/knowledge/authoring.ts` → `src/tools/runtime/handlers/submitEvidenceExpansion.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L14–22 值导入 · `buildEvidenceCandidatesHint, buildViolationRepairTemplates, expandEvidenceRefsForSubmit, inferEvidenceRefsFromSources, isStyleRepairable, repairStyleViolations, sanitizeSubmissionEvidence`。展开证据引用并提供可修复的反馈。 |
| E-T08-D2-02 | `src/tools/runtime/handlers/knowledge/submission.ts` → `src/tools/runtime/handlers/knowledge/authoring.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L6 值导入 · `prepareSubmission, recordRejectAndDirective`。准备失败时返回拒因。 |
| E-T08-D2-03 | `src/tools/runtime/handlers/knowledge/submission.ts` → `src/tools/runtime/handlers/knowledge/submissionResult.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L10–20 混合导入 · `classifyProductionOutcome, completeCreatedSubmission, consolidationBlockedResult, duplicateBlockedResult, gatewayRejectedResult, mergedIntoProposalResult, pendingSemanticReviewOf, type SubmissionTrace, unrecognizedOutcomeResult`。识别网关去向并分别构造回执。 |
| E-T08-D2-04 | `src/tools/runtime/handlers/recipeProductionAdapter.ts` → `src/tools/runtime/handlers/evidence.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L9 值导入 · `summarizeRedactionMarkers`。生产材料保留脱敏标记摘要。 |
| E-T08-CTX-01 | `src/agent/evidence/EvidenceCapture.ts` → `src/agent/evidence/EvidenceLedgerStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L26 类型导入 · `type EvidenceEntryDraft, type EvidenceLedgerStore`。采集器消费传入的台账，只有类型依赖。 |
| E-T08-CTX-02 | `src/tools/runtime/handlers/submitEvidenceExpansion.ts` → `src/tools/runtime/handlers/evidence.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L22 值导入 · `classifyUnresolvedEvidenceRef`。引用未解析时复用证据错误分类。 |

## 失败后该重采证据，还是核对写入回执？

**先看采集。** 默认观察链有台账且信封成功时，才尝试采集合格的工具结果。批量追加中途失败会保留已确认的标注，并在诊断中记录已写数量。验证[后一个条目失败时的保留行为](call-flow.md#evidence-E-T08-C1-01)。证据编号只说明已有依据。

**再看提交。** `prepareSubmission` 展开引用并核对来源。文件片段已变化时要重新采集，缺少区间不能当作逐字验证。准备完成后还有一次取消检查，随后才调用注入网关的 `createOrStage`。对照[来源失效](call-flow.md#evidence-E-T08-C2-01)与[真正的提交边界](call-flow.md#evidence-E-T08-C2-03)。

**最后读去向。** `created` 指向新建项，`merged` 指向整合提案，`duplicates`、`rejected` 和 `blocked` 都不能计作新建。创建后仍要看就绪状态和待评审标记。写入后取消不能当作未写，先按[已有回执恢复](failure-and-receipts.md)，再核对[创建后续处理的断言](call-flow.md#evidence-E-T08-C2-04)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
