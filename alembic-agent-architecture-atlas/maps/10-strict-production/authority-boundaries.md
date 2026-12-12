---
schemaVersion: 1
diagramId: 10-authority-boundaries
topic: "10"
title: 严格生产：权威在哪里停止
viewType: recovery
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/strategies/PipelineStrategy.ts
  - src/agent/evaluation/IndependentValueReviewer.ts
  - src/agent/production/StrictProductionPrompts.ts
  - src/agent/production/StrictProductionStages.ts
  - src/agent/production/strict/analysisLoop.ts
  - src/evaluation.ts
  - src/production.ts
testPaths:
  - test/pipeline-strategy-strict-timeout-terminal.test.ts
  - test/contract-surface.test.ts
  - test/independent-value-reviewer-core-g2-contract.test.ts
  - test/strict-iterative-analysis.test.ts
  - test/strict-production-prompts-output-contract.test.ts
  - test/strict-production-stages-port-signal.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:371167389d7dc227d110c088e6af598e63e846aea4512080b372946432a08ea6
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 严格生产：权威在哪里停止

从模型提出一条新发现开始读。分析门需要证明这次状态变化得到授权，生产端需要绑定真实来源，评审返回还要按合同校验。每一层只接受上一层确认过的事实。

[职责与已知缺口](overview.md) · [真实调用](call-flow.md)

公开入口当前分工：`src/evaluation.ts` 只导出独立 reviewer 与 frozen evidence projection；`src/production.ts` 保留 durable review factory/error 与相关类型。重复出口撤回不代表 durable 能力删除。`test/contract-surface.test.ts#case:withdraws%20FanOutStrategy%20from%20%60.%60%20and%20%60.%2Fagent%60%20and%20the%20durable%20runtime%20from%20%60.%2Fevaluation%60`定位名集与保留入口；断言已定位，实际执行见页面证据。

Strict pipeline、旧 IndependentValueReviewer 与 durable review 是不同路径。下图选取最关键的门调用；外部宿主返回值必须经过本仓验证，不能从静态注入端口推导生产已接通。

## 宿主回了 pass，为什么后续阶段仍可能不执行？

先分开两个问题。第一，宿主提交的状态变化是否合法。第二，产生这些材料的阶段是否已经超时。检查通过不代表原始阶段一定完整结束。

### 第一关按实际差集查授权

假设核验前只有义务 A，核验后出现 B 和 C，返回值却只声明了 B。只读返回值会漏掉 C。`invokeStrictAnalysisGate` 先读取前后两份状态，对真实新增集合逐个调用 `assertExecutionAllowed`，随后还要检查返回声明是否完整描述了变化。即使 C 已有预授权，声明遗漏仍然不能通过。

1. 调用前校验严格生产端口、当前状态和取消信号。等待宿主返回后再次检查信号和结果的类型、版本。
2. 以事实查询义务编号的实际差集核对授权。已有最终日程时不能继续申请 `analysis_retry`。
3. 校验完整状态转换及预算。只有通过后才把最终日程的摘要交给 `seal`。失败与取消不能被描述为已经封存。

核对 `src/agent/production/StrictProductionStages.ts#invokeStrictAnalysisGate`、`src/agent/production/StrictProductionStages.ts#getAppendedAnalysisObligationIds` 和 `src/agent/production/strict/analysisLoop.ts#validateStrictAnalysisEpochTransitionV1`。

- 已预授权、存在于实际差集、却未在重试裁决里列明的额外义务会被拒绝。　`test/strict-iterative-analysis.test.ts#case:rejects%20a%20pre-authorized%20shadow%20obligation%20omitted%20from%20the%20typed%20retry%20outcome`
- 即使是带类型的重试，超出明确的轮次上限也会失败。　`test/strict-iterative-analysis.test.ts#case:fails%20closed%20when%20a%20typed%20retry%20would%20exceed%20the%20explicit%20epoch%20bound`

### 两种超时沿不同路径收尾

| 阶段最终回执 | 门返回 | 管线行为 |
| --- | --- | --- |
| 分析阶段超时 | G1 pass | 不启动生产，不追加通过的返回记录，按最终超时停止。 |
| 分析阶段超时 | G1 degrade | 走严格门明确拒绝的路径，不改写成普通分析超时的终止诊断。 |
| 生产阶段超时 | G2 pass | G2 的通过记录可以保留，生产不自动重跑。管线仍报告 failed 与 timedOut，原有产物事实另读。 |

区别在 `src/agent/strategies/PipelineStrategy.ts#PipelineStrategy.timedOutGateSource`。从阶段配置识别为生产任务时，不应用分析来源的超时拦截。**保留门的通过记录不等于消除生产超时**。

- 受控运行时验证分析超时后 G1 通过也不运行生产。　`test/pipeline-strategy-strict-timeout-terminal.test.ts#case:%E4%B8%A5%E6%A0%BC%20analyst%20%E8%B6%85%E6%97%B6%20%2B%20G1%20pass%20%E2%86%92%20%E7%BB%88%E6%AD%A2%EF%BC%9A%E4%B8%8D%E8%B7%91%20strict%20producer%E3%80%81%E4%B8%8D%E8%BF%BD%E5%8A%A0%20pass%20typed%20return%E3%80%81%E5%86%99%20pipeline_timeout_terminal`
- 对照 G1 降级路径的返回记录与诊断。　`test/pipeline-strategy-strict-timeout-terminal.test.ts#case:%E4%B8%A5%E6%A0%BC%20analyst%20%E8%B6%85%E6%97%B6%20%2B%20G1%20degrade%20%E2%86%92%20%E4%BB%8D%E6%98%AF%E6%97%A2%E6%9C%89%20fail-closed%EF%BC%9Atyped%20failed%20return%EF%BC%8C%E4%B8%8D%E5%86%99%20pipeline_timeout_terminal`
- 核对生产阶段只运行一次，G2 通过和管线失败同时成立。　`test/pipeline-strategy-strict-timeout-terminal.test.ts#case:%E4%B8%A5%E6%A0%BC%20producer%20%E8%B6%85%E6%97%B6%20%2B%20G2%20pass%20%E2%86%92%20%E8%A7%84%E5%88%99%E4%B8%8D%E8%A6%86%E7%9B%96%20producer%EF%BC%9AG2%20%E8%BF%BD%E5%8A%A0%20pass%20typed%20return%E3%80%81%E4%B8%8D%E9%87%8D%E8%B7%91%20produce%E3%80%81%E9%A6%96%E8%BD%AE%E5%9B%9E%E6%89%A7%E4%BF%9D%E7%95%99%E3%80%81%E4%B8%8D%E5%86%99%20pipeline_timeout_terminal`

### 第二关还有哪些边界没有被证明？

`test/independent-value-reviewer-core-g2-contract.test.ts` 用测试内的宿主映射重建返回形状。其中五个预期失败组合分成两组。三个组合涉及修复字段与最终判断不一致，另两个涉及重复结论在映射中丢失。它们保留目标行为与现状的差距，不能作为生产宿主已经兼容的证据。

同样，生产者的模型摘要和评审者的提供方加模型名不是同一种身份坐标。两个不同字符串不足以证明实际使用了不同模型。该边界与下方独立的持久化评审路径分别核对。

## 严格门与权威端口

```mermaid
flowchart TB
  accTitle: 严格门与权威端口
  accDescr: 图边仅表示当前调用关系；封印、身份坐标和裁决不一致必须在下表明确停止。
  n0["production/StrictProductionStages.ts · buildStrictProductionPipelineStagesV1"]
  n1["StrictProductionPrompts.ts · buildStrictAnalystPrompt"]
  n2["production/StrictProductionStages.ts · invokeStrictAnalysisGate"]
  n3["宿主端口 · validateAnalystResult"]
  n4["strict/analysisLoop.ts · validateStrictAnalysisEpochTransitionV1"]
  n5["strict/analysisLoop.ts · seal"]
  n0 -->|"E-STRICT-BOUNDARY-01 渲染 Analyst 提案合同"| n1
  n2 -->|"E-STRICT-BOUNDARY-02 交给宿主核验 Analyst"| n3
  n2 -->|"E-STRICT-BOUNDARY-03 验证 G1 typed transition"| n4
  n2 -->|"E-STRICT-BOUNDARY-04 通过后封存真实 schedule"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| production/StrictProductionStages.ts · buildStrictProductionPipelineStagesV1 | `src/agent/production/StrictProductionStages.ts#buildStrictProductionPipelineStagesV1`；声明或调用端口；动态实现的绑定条件见下表。 |
| StrictProductionPrompts.ts · buildStrictAnalystPrompt | `src/agent/production/StrictProductionPrompts.ts#buildStrictAnalystPrompt`；声明或调用端口；动态实现的绑定条件见下表。 |
| production/StrictProductionStages.ts · invokeStrictAnalysisGate | `src/agent/production/StrictProductionStages.ts#invokeStrictAnalysisGate`；声明或调用端口；动态实现的绑定条件见下表。 |
| 宿主端口 · validateAnalystResult | `src/agent/production/StrictProductionStages.ts#StrictProductionRuntimePortV1.validateAnalystResult`；声明或调用端口；动态实现的绑定条件见下表。 |
| strict/analysisLoop.ts · validateStrictAnalysisEpochTransitionV1 | `src/agent/production/strict/analysisLoop.ts#validateStrictAnalysisEpochTransitionV1`；声明或调用端口；动态实现的绑定条件见下表。 |
| strict/analysisLoop.ts · seal | `src/agent/production/strict/analysisLoop.ts#StrictAnalysisExpansionPortV1.seal`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-STRICT-BOUNDARY-01 | `src/agent/production/StrictProductionStages.ts#buildStrictProductionPipelineStagesV1` → `src/agent/production/StrictProductionPrompts.ts#buildStrictAnalystPrompt` | `test/strict-production-prompts-output-contract.test.ts#case:renders%20every%20key%20the%20host%20Analyst%20envelope%20parser%20and%20the%20Agent%20epoch%20input%20require`；测试核对模型可见 shape 的必需键；不证明真实模型会遵守或宿主已经注入 sealed review。 | builder 返回的 analyze.promptBuilder 在运行时读取 epoch 与 limits 并调用 prompt builder；capabilities/additionalTools 为空、toolChoiceOverride=none。 |
| E-STRICT-BOUNDARY-02 | `src/agent/production/StrictProductionStages.ts#invokeStrictAnalysisGate` → `src/agent/production/StrictProductionStages.ts#StrictProductionRuntimePortV1.validateAnalystResult` | `test/strict-production-stages-port-signal.test.ts#case:forwards%20the%20G1%20strategy%20abortSignal%20to%20validateAnalystResult%20as%20options.signal`；断言端口调用有 3 个参数、options.signal 与原 signal 相同。 | 实际 await 注入端口，并把 observed epoch 和可选 signal 传入；事实查询执行/审查的外部实现不在此函数。 |
| E-STRICT-BOUNDARY-03 | `src/agent/production/StrictProductionStages.ts#invokeStrictAnalysisGate` → `src/agent/production/strict/analysisLoop.ts#validateStrictAnalysisEpochTransitionV1` | `test/strict-iterative-analysis.test.ts#case:fails%20closed%20when%20a%20retry%20does%20not%20advance%20the%20append-only%20epoch%20state`；该用例把不前进的 retry 导向失败关闭；另有 epoch/obligation cap 与 shadow obligation 用例。 | 宿主返回后读取 after；从真实 before/after 差集授权新增 obligation，再校验 typed outcome、epoch 上界、append-only 与 terminal 集守恒。 |
| E-STRICT-BOUNDARY-04 | `src/agent/production/StrictProductionStages.ts#invokeStrictAnalysisGate` → `src/agent/production/strict/analysisLoop.ts#StrictAnalysisExpansionPortV1.seal` | `test/strict-iterative-analysis.test.ts#case:checks%20an%20expected%20schedule%20hash%20before%20committing%20seal%20and%20caches%20the%20sealed%20schedule`；错误 hash 抛 STRICT_ANALYSIS_FIXPOINT_SCHEDULE_MISMATCH 且 finalSchedule 仍 null；正确封存后复用同一结果。 | 只有完整 transition 验过且 action=pass 时才用 finalExpandedScheduleHash 调用 seal；失败不能提前封口。 |

## 必须停止的条件

| 位置 | 已实现核验 | 当前仍需宿主／跨仓处理 |
| --- | --- | --- |
| Analyst → G1 | epoch/append-only transitions/fixpoint/schedule 合同校验 | 模型 JSON 不拥有 host-sealed 权威；缺字段必须 fail-closed。 |
| Producer 零处置 | 建集时要求 dispositionReview | 本仓注释登记的宿主审查顺序在 G2 后；需宿主窗口确认，不能靠模型伪造提前过门。 |
| IndependentValueReviewer | 对可比 identity 做全等核验 | producer/modelHash 与 provider/model 坐标不可比只告警；不能证明独立模型身份。 |
| G2 verdict | Agent 与 Core 各有推导 | 5 个 it.fails 组合仍是目标，不是已满足合同。 |
| DurableSemanticReviewRuntime | ledger read facet、load receipt、authority、attestation 绑定 | 独立路径的严格绑定不自动修复旧 reviewer/宿主接线。 |

依据：`src/agent/production/StrictProductionPrompts.ts`、`src/agent/evaluation/IndependentValueReviewer.ts`、`test/independent-value-reviewer-core-g2-contract.test.ts`。断言已定位，实际执行见页面证据；没有真实 LLM 或跨仓验收结论。
