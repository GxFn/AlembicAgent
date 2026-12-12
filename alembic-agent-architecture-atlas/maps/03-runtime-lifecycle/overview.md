---
schemaVersion: 1
diagramId: 03-runtime-lifecycle-overview
topic: "03"
title: 模型还想继续，什么时候必须停？
viewType: architecture
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/policies/BudgetPolicy.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/profiles/presets/index.ts
  - src/agent/runtime/AgentExecutionTimeoutError.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/AgentState.ts
  - src/agent/runtime/BudgetController.ts
  - src/agent/runtime/ExitController.ts
  - src/agent/runtime/LLMInputMeasurement.ts
  - src/agent/runtime/LoopContext.ts
  - src/agent/runtime/toolReceipt.ts
  - src/agent/strategies/SingleStrategy.ts
  - src/agent/strategies/pipeline/attempt.ts
  - src/shared/operation.ts
testPaths:
  - test/exit-controller.test.ts
  - test/budget-controller-l4-switch.test.ts
  - test/BudgetController.test.ts
  - test/agent-lifecycle.test.ts
  - test/agent-runtime-provider-contract-defect.test.ts
  - test/agent-runtime-provider-input-limit.test.ts
  - test/agent-state-snapshot-copy.test.ts
  - test/exit-controller-runtime-timeout.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:35d5ebb10a884e0bce698894892632a6c428c8441aadb22235cc4ed1bf95fc5d
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 模型还想继续，什么时候必须停？

一轮读取结束后，运行时先看任务能否继续，再看下一次请求装不装得下。前者决定是否退出，后者决定要不要压缩消息。

先读[项目总览](../00-project-overview.md)，也可以直接看[这一段的调用细节](call-flow.md)。

## 情境对照 · 继续压缩，还是结束运行？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 阶段输入压力升高 | 先整理输入 | 触发阶段压缩本身不会判定整次运行失败。 | [E-FULLP-03](full-policy-review.md#evidence-E-FULLP-03) |
| 耗尽迭代次数 | 结束循环 | 停止下一轮工具探索，允许收尾时可尝试总结。 | [E-T03-A-03](overview.md#evidence-E-T03-A-03) |

## 为什么输入预算不等于停止条件

阶段的输入量触发压缩。限制整个任务的轮数与期限另行检查。若运行级策略还设置了累计输入上限，只有当前阶段也声明相应预算，策略才会据此终止。否则会记录跳过原因。

## 一轮调用前的两次判断

以单循环策略为例。期限覆盖整个策略。轮次开始时检查能否继续，向模型发请求前才会整理和测量输入。

```mermaid
flowchart TB
  accTitle: 一轮调用前的两次判断
  accDescr: 以单循环策略为例。期限覆盖整个策略。轮次开始时检查能否继续，向模型发请求前才会整理和测量输入。
  n0["运行入口"]
  n1["有期限的操作"]
  n2["单循环策略"]
  n3["执行循环"]
  n4["退出判断"]
  n5["输入预算"]
  n0 -->|"E-T03-A-01 传入取消信号"| n1
  n2 -->|"E-T03-A-02 开始一轮"| n3
  n3 -->|"E-T03-A-03 还能继续吗"| n4
  n3 -->|"E-T03-A-04 需要压缩吗"| n5
  n1 -->|"E-T03-A-05 调用策略"| n2
```

### 本图术语说明

| 阅读位置 | 对应实现或端口 |
| --- | --- |
| 运行入口 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` |
| 有期限的操作 | `src/shared/operation.ts#runOperation` |
| 单循环策略 | `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` |
| 执行循环 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.reactLoop` |
| 退出判断 | `src/agent/runtime/ExitController.ts#ExitController.checkBeforeIteration` |
| 输入预算 | `src/agent/runtime/BudgetController.ts#BudgetController.checkBeforeLLMCall` |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T03-A-01 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` → `src/shared/operation.ts#runOperation` | `test/agent-lifecycle.test.ts#case:keeps%20a%20hard%20timeout%20authoritative%20when%20strategy%20resolves%20synchronously%20on%20abort`；真实Runtime边界、strategy.execute替身在收到abort时同步resolve成功文本；Service timeoutMs=10，fake timer推进10ms后断言status=timeout、timer数=0。证明终态先于cooperative迟到resolve。断言已定位，实际执行见页面证据。 | 把strategy.execute包进runOperation，传合成父/本地abortSignal及显式或policy期限；timeout生成owner-bound超时快照，error重抛，aborted返回已知snapshot。 |
| E-T03-A-02 | `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.reactLoop` | `test/agent-lifecycle.test.ts#case:permits%20the%20first%20model%20call%20when%20the%20iteration%20budget%20is%20one`；harness使用真实Runtime+SingleStrategy，Builder为返回该runtime的替身，provider chat为vi.fn返回done；maxIterations=1，断言Service status=success、reply=done且provider只调用一次。断言已定位，实际执行见页面证据。 | 传message.content/history、metadata.context，再用opts覆盖；reactLoop复用本Runtime活动scope，独立调用时自建scope。 |
| E-T03-A-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.shouldExit` → `src/agent/runtime/ExitController.ts#ExitController.checkBeforeIteration` | `test/exit-controller-runtime-timeout.test.ts#case:%E7%AD%96%E7%95%A5%E8%B6%85%E6%97%B6%2050ms%E3%80%81%E9%98%B6%E6%AE%B5%20600s%EF%BC%9A%E9%80%80%E5%87%BA%E5%8E%9F%E5%9B%A0%E4%B8%BA%20stage_timeout%EF%BC%8CtimedOutStages%20%E9%9D%9E%E7%A9%BA%EF%BC%8C%E4%B8%8D%E5%86%8D%E5%8F%91%E5%BC%BA%E5%88%B6%E6%91%98%E8%A6%81`；真实Runtime，policy timeout=50ms、stage=600000ms、provider工具轮有延迟；断言cancelReason=stage_timeout、timedOutStages非空、forced_summary_suppressed、无policy_stop且timedOut=true。断言已定位，实际执行见页面证据。 | 传当前LoopContext与run累计tokenUsage；检查顺序abort→有效超时→tracker→无tracker轮数→policy，首次token超限且tracker未终结可给一次SUMMARIZE机会。 |
| E-T03-A-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.prepareIteration` → `src/agent/runtime/BudgetController.ts#BudgetController.checkBeforeLLMCall` | `test/BudgetController.test.ts#case:measures%20a%20micro-stage%20budget%20against%20in-stage%20input%2C%20not%20the%20run-level%20cumulative%20input`；run累计input=300000的新微阶段，对比est/12000而非(300000+est)/12000；断言action=normal、ratio<0.75、工具quota=6000/15、run累计不变。此测试直接调用BudgetController，无provider。断言已定位，实际执行见页面证据。 | 每轮先runCompactionCycle再checkBeforeLLMCall；预检只返回normal/compress，session压力触发压缩，不直接决定终态。 |
| E-T03-A-05 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` → `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` | `test/agent-lifecycle.test.ts#case:permits%20the%20first%20model%20call%20when%20the%20iteration%20budget%20is%20one`；harness使用真实Runtime+SingleStrategy，Builder为返回该runtime的替身，provider chat为vi.fn返回done；maxIterations=1，断言Service status=success、reply=done且provider只调用一次。断言已定位，实际执行见页面证据。 | runOperation中调用this.strategy.execute。此边只适用于preset解析为Single或显式注入Single；Pipeline走PipelineStrategy；跨模块／维度协调由Service进入Coordinator并创建独立child Runtime，当前没有FanOutStrategy。 装配：`src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` 绑定 strategy=preset.strategyInstance；`src/agent/profiles/presets/index.ts#resolveStrategy` 将 single 解析为 SingleStrategy。 |

## 情境对照 · 同样没拿到最终回答，区别在哪里？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 发出取消信号 | aborted | 保留已确认的回执，停止继续派发。 | [E-STATE-04](state-and-recovery.md#evidence-E-STATE-04) |
| 先到运行期限 | timeout | 期限先固定结果，再取消子操作。 | [E-STATE-05](state-and-recovery.md#evidence-E-STATE-05) |
| 工具返回后观察失败 | 保留回执并报错 | 观察失败不会导致工具重放。 | [E-V4R-26](runtime-failure-deep-review.md#evidence-E-V4R-26) |

## 用一组数字区分压缩和停机

假设某阶段输入限额为 10,000。开始阶段时，整次运行已累计使用 12,000。当前累计为 19,000，下一次请求预计使用 2,000。下表只讨论阶段预算控制器，假定本轮已经通过策略检查。

| 变量 | 算式 | 实际用途 |
| --- | --- | --- |
| 阶段已用 | 19,000 − 12,000 = 7,000 | 窗口接收 70% 的已用压力。 |
| 预计总量 | 7,000 + 2,000 = 9,000 | 投影压力为 90%，进入额外压缩判断。 |
| 运行累计 | 19,000 | 运行级策略另按自己的限额检查。不能把它当成当前阶段已用量。 |

预测压力不超过 75% 时，这次预检不额外压缩。**恰好 90% 不进入激进分支**。若估算增至 2,001，结果为 90.01%，才进入激进分支。窗口是否存在、是否启用模型摘要、是否在冷却期仍会影响结果。压缩请求也可能没有删掉任何消息。

模型摘要压缩通常称为 L4。只有在 L4 真正失败后，才检查这条路径的硬停条件。取当前使用比例与最近一次预检预测比例的较大者。达到 130% 时一次失败即可请求停止，达到 100% 且连续失败至少两次也会请求停止。不能把单纯达到 100% 写成必然停机。

运行级 `BudgetPolicy` 另看轮数、已用时间以及按条件生效的累计输入限制。没有声明阶段输入预算的循环会屏蔽对应的会话输入拒绝，仍要评估其他策略。核对 `src/agent/runtime/BudgetController.ts#BudgetController.checkBeforeLLMCall`、`src/agent/runtime/BudgetController.ts#BudgetController.isL4HardStop` 和 `src/agent/policies/BudgetPolicy.ts#BudgetPolicy.validateDuring`。

- 默认配置下，即使有预算压力也不会自动开启 L4。　`test/BudgetController.test.ts#case:keeps%20L4%20compaction%20disabled%20by%20default%20under%20pressure`
- 激进路径记录的是窗口实际达到的压缩层级。　`test/budget-controller-l4-switch.test.ts#case:writes%20the%20level%20compactIfNeeded%20actually%20reached%20on%20the%20aggressive%20path`
- 失控压力下，L4 失败会请求硬停。　`test/BudgetController.test.ts#case:hard-stops%20L4%20compaction%20when%20failure%20happens%20under%20runaway%20budget%20pressure`
- 没有声明阶段限额时跳过会话输入拒绝，但后续策略继续判断。　`test/exit-controller.test.ts#case:%E9%98%B6%E6%AE%B5%E6%9C%AA%E5%A3%B0%E6%98%8E%20maxSessionInputTokens%EF%BC%9A%E7%AD%96%E7%95%A5%E5%B1%82%20input%20%E4%BC%9A%E8%AF%9D%E6%8B%92%E7%BB%9D%E8%A2%AB%E5%B1%8F%E8%94%BD%E3%80%81%E5%86%99%E4%B8%80%E6%AC%A1%E8%AF%8A%E6%96%AD%EF%BC%8C%E5%B9%B6%E7%BB%A7%E7%BB%AD%E8%AF%84%E4%BC%B0%E5%90%8E%E7%BB%AD%E7%AD%96%E7%95%A5`
- 已声明阶段限额时，同一运行级策略拒绝可以触发退出。　`test/exit-controller.test.ts#case:%E9%98%B6%E6%AE%B5%E5%A3%B0%E6%98%8E%E4%BA%86%20maxSessionInputTokens%EF%BC%9A%E7%AD%96%E7%95%A5%E5%B1%82%20input%20%E4%BC%9A%E8%AF%9D%E6%8B%92%E7%BB%9D%E7%85%A7%E5%B8%B8%E9%80%80%E5%87%BA%EF%BC%88token_budget_exhausted%EF%BC%89`

## 中断或失败时，先查什么？

开始前取消不会调用模型。运行中先收到取消信号就返回 aborted，先到期限则返回 timeout。两种情况都不会额外请求一轮总结，也不会清空之前的回执。

[查阅具体调用](call-flow.md) · [查看文件依赖](file-dependency.md)

## 输入、输出与副作用

| 维度 | 当前实现 |
| --- | --- |
| 输入 | AgentMessage、策略opts、父AbortSignal、timeout/budget、provider响应与工具调用；LoopContext持有messages、tracker、budgetController、diagnostics、evidenceLedger、resourceScope |
| 输出 | reply、toolCalls、tokenUsage、phases、diagnostics、state观察快照；取消/超时错误携带owner-bound已知事实；Service投影为status |
| 副作用 | 每轮model调用、工具副作用、消息历史、token账、证据/trace/events；run/view scope清理只释放本地/宿主资源；不逆向撤销Core/文件/进程已经发生的效果 |

## 从这些文件开始

| 文件 | 阅读目的 |
| --- | --- |
| `src/agent/runtime/AgentRuntime.ts` | 唯一 ReAct 执行内核 |
| `src/agent/runtime/LoopContext.ts` | 单 loop 可变状态与 read-view identity |
| `src/agent/runtime/ExitController.ts` | 退出优先级及预算/空响应判断 |
| `src/agent/runtime/BudgetController.ts` | 运行用量、阶段增量、压缩压力与工具配额 |
| `src/agent/runtime/AgentState.ts` | 仍公开的独立状态机；当前Runtime不持有或订阅它 |
| `src/agent/runtime/AgentExecutionTimeoutError.ts` | 运行超时错误与 owner 绑定的失败快照 |
| `src/shared/operation.ts` | 单次异步操作deadline/取消终态 |
| `src/agent/strategies/pipeline/attempt.ts` | 阶段准备和 reactLoop 共享截止时间；记录实际工具开始/完成，保留部分回执并标注 requiresReadback，关闭迟到观察入口。 |
| `src/agent/runtime/toolReceipt.ts` | 回执身份保存与模型显示配额 |
| `src/agent/runtime/LLMInputMeasurement.ts` | 完整请求的本地 token/重复块估算 |

## 失败、取消与恢复的实现细节

- 开工前取消：Service可在preflight直接返回aborted/timeout，Runtime strategy不开始；shouldAbort异步检查受同一显式期限约束，消耗时间从Runtime剩余期限扣除。
- 在途取消与硬超时：runOperation先settle终态再abort内层。已回执工具和usage保留；Runtime忽略迟到strategy/provider成功。硬超时使用owner-bound快照，外层不能冒领内层结果。 依据 `test/agent-lifecycle.test.ts#case:keeps%20confirmed%20tool%20receipts%20when%20cancellation%20interrupts%20a%20later%20model%20request`（仅定位与阅读）。
- 后处理失败：pipeline after失败通过按Error/context/call隔离的WeakMap保留已执行回执；Runtime取出一次入history并停止，不重跑after/工具。
- 输入/预算失败：过大provider输入在调用前拒绝；本地装配异常不计provider两次错误重试。L4默认关闭，启用后失败可触发冷却及高压力hardStop。`src/agent/runtime/BudgetController.ts#BudgetController.executeL4IfPending` 的try还包含usage回写、loop回调与日志：后置回调异常可能被归入L4失败，此前窗口修改或已计用量不会回滚；不能据failed/removed=0推断模型未调用或压缩从未发生。 依据 `test/agent-runtime-provider-input-limit.test.ts#case:rejects%20oversized%20input%20for%20ollama%3Allama3%20(8k%20window)%20before%20calling%20the%20provider`（仅定位与阅读）。
- 不同状态不能合并：Runtime私有phase的结果快照、Pipeline outcome、Service status、工具envelope status、Core lifecycle/readiness各有独立语义；Service只在completed且最终阶段非空/非timedOut时搬移已恢复超时诊断。

## 已知边界与未验证范围

- ExitController.checkAfterAiError/checkAfterTextResponse/checkToolChoiceViolation在当前Runtime未接线；不可画为真实每轮调用。
- replyFn回写已退役；当前结果只通过AgentResult.reply交回宿主。finally的可选releaseScope仍无独立期限，永久pending的风险保留。
- runOperation不能杀死不合作外部代码，只能停止等待并忽略迟到结果。
- stage maxSessionInputTokens是压缩压力；maxSessionTokens已从阶段与policy字段删除，没有累计input+output总量停止门。policy保留的运行累计input限制与阶段压缩口径、迭代／期限停止分别说明。
- 本次测试未运行，文件读取是当前源码事实而非当前进程行为证明。




[继续阅读：Runtime、缓存与后处理失败闭环](runtime-failure-deep-review.md)；[15文件当前全文记录](full-source-review.md)另列连续区间、断言与未验证边界。历史v4执行事实继续保留，当前全文阅读不借用其通过结论。

## 当前运行时失败分类

Provider 未覆写 chatWithTools 是集成缺陷：PROVIDER_CONTRACT_VIOLATION 在未取消时单次终止为runtime_defect，记provider_contract_violation与degraded，不重试也不发强制摘要；取消竞态优先于缺陷分类。普通上游错误仍保留2-strike。`test/agent-runtime-provider-contract-defect.test.ts#case:terminates%20a%20%25s%20run%20once%2C%20without%20the%202000ms%20retry%2C%20as%20runtime_defect`；断言已定位，实际执行见页面证据。user/system 参数化：chatWithTools 一次、无等待/强制摘要、aiErrorCount=0，runtime_defect+provider_contract_violation+degraded。 边界：测试直接 reactLoop，ChatOnlyProvider 派生基类；需分别记录两个展开 case，不代表 Service status。 `test/agent-runtime-provider-contract-defect.test.ts#case:keeps%20abort%20precedence%20when%20the%20contract%20violation%20races%20a%20cancelled%20run`；断言已定位，实际执行见页面证据。provider 拒绝同时取消只归 abort_signal，无 provider_contract_violation。 边界：真实 reactLoop，受控 provider 拒绝与 signal。

Runtime不再调用消息replyFn，返回reply由宿主投递。state只含phase；它与Service status、Pipeline outcome、工具status各自独立。`test/agent-state-snapshot-copy.test.ts#case:returns%20only%20%7B%20phase%20%7D%20and%20a%20later%20abort()%20does%20not%20rewrite%20the%20returned%20snapshot`；断言已定位，实际执行见页面证据。真实文本 Runtime 返回 {phase:completed}；结束后 abort 不回写旧快照。 边界：真实 Runtime + fixture provider。


[策略、预算与诊断全文审阅](full-policy-review.md)说明软预算、退出判定、同步回调副作用和诊断副本的不同职责。

## 接着读

[换一个模型，哪些行为应该保持一致？](../04-ai-protocols/overview.md)
