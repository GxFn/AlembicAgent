---
schemaVersion: 1
diagramId: 11-observability-imports
topic: "11"
title: 事件、诊断与落盘证据如何共用脱敏规则？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/evidence/EvidenceLedgerStore.ts
  - src/agent/evidence/ProductionEvidenceLedgerAuthority.ts
  - src/agent/evidence/evidenceFileClass.ts
  - src/agent/runtime/AgentEventBus.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/DiagnosticsCollector.ts
  - src/agent/runtime/HookSystem.ts
  - src/agent/runtime/processEvents.ts
  - src/agent/utils/Redaction.ts
  - src/agent/utils/redaction/legacyFloor.ts
  - src/agent/utils/redaction/render.ts
  - src/agent/utils/redaction/sourcePolicy.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:7aac0f759cf9af438fc05602c5d641da04a74747429f6b78250accbaba968664
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 事件、诊断与落盘证据如何共用脱敏规则？

先找 `Redaction.ts` 的三个使用方，再沿 `sourcePolicy.ts` 查看来源分类、最低遮蔽要求和最终渲染。处理的是不同输出，不能由一条可见事件推断台账已经写入。

```mermaid
flowchart LR
  accTitle: 事件、诊断与落盘证据如何共用脱敏规则？
  accDescr: 一次失败留下的记录，哪份可以当作写入依据？
  n0["ProductionEvidenceLedgerAuthority.ts"]
  n1["Redaction.ts"]
  n2["EvidenceLedgerStore.ts"]
  n3["AgentRuntime.ts"]
  n4["AgentEventBus.ts"]
  n5["DiagnosticsCollector.ts"]
  n6["HookSystem.ts"]
  n7["processEvents.ts"]
  n8["sourcePolicy.ts"]
  n9["evidenceFileClass.ts"]
  n10["legacyFloor.ts"]
  n11["render.ts"]
  n0 -->|"E-T11-D1-01 值导入"| n1
  n0 -->|"E-T11-D1-02 混合导入"| n2
  n3 -->|"E-T11-D1-03 值导入"| n1
  n3 -->|"E-T11-D1-04 值导入"| n4
  n3 -->|"E-T11-D2-01 值导入"| n5
  n3 -->|"E-T11-D2-02 值导入"| n6
  n3 -->|"E-T11-D2-03 混合导入"| n7
  n6 -->|"E-T11-D2-04 值导入"| n1
  n1 -->|"E-T11-D3-01 混合导入"| n8
  n8 -->|"E-T11-D3-02 混合导入"| n9
  n8 -->|"E-T11-D3-03 混合导入"| n10
  n8 -->|"E-T11-D3-04 值导入"| n11
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| ProductionEvidenceLedgerAuthority.ts | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`　绑定台账身份及写入内容处理策略。 |
| **Redaction.ts** | `src/agent/utils/Redaction.ts`　为开发者文本和带来源材料提供统一脱敏入口。 |
| EvidenceLedgerStore.ts | `src/agent/evidence/EvidenceLedgerStore.ts`　管理证据条目的追加与读回。 |
| AgentRuntime.ts | `src/agent/runtime/AgentRuntime.ts`　发布运行事件，收集诊断并调用钩子。 |
| AgentEventBus.ts | `src/agent/runtime/AgentEventBus.ts`　提供运行事件名和订阅、发布机制。 |
| DiagnosticsCollector.ts | `src/agent/runtime/DiagnosticsCollector.ts`　汇总警告、用量、阻断和取消原因。 |
| HookSystem.ts | `src/agent/runtime/HookSystem.ts`　注册并触发钩子，隔离扩展点错误。 |
| processEvents.ts | `src/agent/runtime/processEvents.ts`　将运行材料投影为可观察的进程事件。 |
| sourcePolicy.ts | `src/agent/utils/redaction/sourcePolicy.ts`　结合来源分类和最低要求确定遮蔽范围。 |
| evidenceFileClass.ts | `src/agent/evidence/evidenceFileClass.ts`　识别证据文件来源类别。 |
| legacyFloor.ts | `src/agent/utils/redaction/legacyFloor.ts`　保留既有规则要求遮蔽的最低范围。 |
| render.ts | `src/agent/utils/redaction/render.ts`　按位置与标记渲染脱敏文本。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T11-D1-01 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` → `src/agent/utils/Redaction.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L10 值导入 · `redactDeveloperTextInContextWithReport`。默认内容配置注入带来源的脱敏函数。 |
| E-T11-D1-02 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` → `src/agent/evidence/EvidenceLedgerStore.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L11–17 混合导入 · `type EvidenceEntryDraft, type EvidenceLedgerContentProfile, EvidenceLedgerStore, type EvidenceRedactionContext, type EvidenceSourceDigestTable`。生产权限对象创建并约束台账存储。 |
| E-T11-D1-03 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/utils/Redaction.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L61 值导入 · `redactDeveloperText`。运行时清理开发者可见文本。 |
| E-T11-D1-04 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/AgentEventBus.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L62 值导入 · `AgentEventBus, AgentEvents`。运行时使用事件总线与事件名。 |
| E-T11-D2-01 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/DiagnosticsCollector.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L86 值导入 · `DiagnosticsCollector`。诊断汇总独立于事件投递。 |
| E-T11-D2-02 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/HookSystem.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L99 值导入 · `HookSystem, registerDefaultHooks`。构造钩子系统并注册默认钩子。 |
| E-T11-D2-03 | `src/agent/runtime/AgentRuntime.ts` → `src/agent/runtime/processEvents.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L121–130 混合导入 · `createAgentProcessEvent, isDeveloperVisibleReflectionNudge, type ProcessEventInput, projectLlmInputEvent, projectLlmOutput, projectSemanticNudgeEvent, projectToolEndEvent, projectToolStartEvent`。进程事件由专门的投影函数生成。 |
| E-T11-D2-04 | `src/agent/runtime/HookSystem.ts` → `src/agent/utils/Redaction.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L21 值导入 · `redactDeveloperText`。钩子错误文本也要脱敏。 |
| E-T11-D3-01 | `src/agent/utils/Redaction.ts` → `src/agent/utils/redaction/sourcePolicy.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L32–38 混合导入 · `applySourcePolicyFloor, applySourcePolicyFloorWithProvenance, type RedactionSourceContext, type SourcePolicyProvenanceResult, type SourcePolicyResult`。门面转入带来源或来源位置的策略。 |
| E-T11-D3-02 | `src/agent/utils/redaction/sourcePolicy.ts` → `src/agent/evidence/evidenceFileClass.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L50–53 混合导入 · `classifyEvidenceSource, type EvidenceSourceClass`。先识别证据所处的文件类别。 |
| E-T11-D3-03 | `src/agent/utils/redaction/sourcePolicy.ts` → `src/agent/utils/redaction/legacyFloor.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L54–62 混合导入 · `applyRedactionFloor, applyRedactionFloorWithProvenance, createFloorReplayShare, type FloorDetector, type FloorResult, type ProvenanceResult, type RedactionFloorOptions`。合并各版本必须保留的遮蔽范围。 |
| E-T11-D3-04 | `src/agent/utils/redaction/sourcePolicy.ts` → `src/agent/utils/redaction/render.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L63 值导入 · `markerCores`。依据标记和位置生成最终文本。 |

## 一次失败留下的记录，哪份可以当作写入依据？

**事件与观察。** Runtime 发布进程事件并记录诊断，钩子系统单独处理扩展点。模型开始和结束有指定的事件桥接，工具事件由 Runtime 自行发布。事件名相似不能重复计数，见[桥接范围断言](call-flow.md#evidence-E-T11-C1-02)。

**错误也要过脱敏。** 钩子异常写入本地诊断前先清理文本。来源策略再按来源和最低遮蔽要求合并隐藏位置。无法保持换行结构时返回保留换行的遮蔽结果。核对[钩子失败](call-flow.md#evidence-E-T11-C1-03)和[渲染降级](call-flow.md#evidence-E-T11-C2-04)。

**确认持久化。** 收到结束事件，只能证明观察链到达了该位置。取消或失败后要查台账已确认的条目及来源，不能从脱敏显示文本反推原文。生产台账默认内容配置的处理路径见[写入前的脱敏注入](call-flow.md#evidence-E-T11-C3-01)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
