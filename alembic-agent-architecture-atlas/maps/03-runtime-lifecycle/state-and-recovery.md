---
schemaVersion: 1
diagramId: 03-state-and-recovery
topic: "03"
title: 同一次运行既有答复又有超时记录，最终算什么？
viewType: state
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/AgentExecutionTimeoutError.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/service/AgentRunContracts.ts
  - src/agent/service/AgentService.ts
  - src/shared/operation.ts
testPaths:
  - test/agent-lifecycle.test.ts
  - alembic-agent-architecture-atlas/test/pilot.test.ts
  - test/agent-state-snapshot-copy.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:eec5470134745f52d0830e79ce6e4b60fd2815a6dee2070fbb5017f3d3cb78d5
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 同一次运行既有答复又有超时记录，最终算什么？

先分清服务有没有返回结果，再看返回结果的状态。阶段上一次尝试超时、模型后来给出文字、工具已经完成写入，这三件事可以同时发生。

## 先确定错误发生的位置

| 位置 | 调用者实际收到什么 |
| --- | --- |
| 输入校验、配置编译、构造实例、注入文件或组装消息失败 | `AgentService.run` 拒绝并交出异常。此时没有一份带 `status` 的服务结果。 |
| 已编译的请求需要协调器 | 先走拆分与合并路径。回调失败可以抛出带部分结果的异常，详见[父子任务](../02-service-orchestration/overview.md)。 |
| 独立运行的预检 | 取消或耗尽期限会返回零轮、无工具历史的 `aborted` 或 `timeout`。检查函数本身异常则向上抛出。 |
| 实例执行 | 正常返回值走状态优先级，抛出的异常走错误分类。两条路径读取的字段不同。 |

只有实际执行 `shouldAbort` 预检时，服务才把检查耗时从调用方显式给出的正数期限里扣掉。检查结束尚有余额，实例获得剩余时间。已用尽就不构造实例。没有该预检时原样转交期限。这项扣减不涵盖调用者在请求前花掉的时间。

- 编译失败会记录原因并拒绝，不构造运行结果。　`test/agent-lifecycle.test.ts#case:a%20throwing%20profile%20compile%20rejects%20run()%20and%20logs%20profile%20compile%20failed`
- 模拟时钟推进，验证显式期限只把剩余部分交给实例。　`test/agent-lifecycle.test.ts#case:an%20async%20shouldAbort%20preflight%20spends%20the%20runtime%20deadline%20instead%20of%20extending%20it`

## 服务返回值的五种状态

下图聚焦已完成编译的独立运行。运行中抛出的错误仍可能按名称或错误码归入中止、超时或阻断。

```mermaid
stateDiagram-v2
  accTitle: Service 请求状态与停止边界
  accDescr: 预检、执行与五类结果；取消和超时保留已确认回执，不推导回滚。
  state "独立运行的预检" as pre
  state "宿主捕获异常" as thrown
  state "执行中" as running
  state "success" as success
  state "aborted" as aborted
  state "timeout" as timeout
  state "blocked" as blocked
  state "error" as error
  pre --> aborted: E-STATE-01 预检取消
  pre --> timeout: E-STATE-08 预检用尽期限
  pre --> thrown: E-STATE-09 检查或装配抛错
  pre --> running: E-STATE-02 装配后执行
  running --> success: E-STATE-03 结果为成功
  running --> aborted: E-STATE-04 收到外部取消
  running --> timeout: E-STATE-05 自有期限到达
  running --> blocked: E-STATE-06 运行前策略拒绝
  running --> error: E-STATE-07 普通执行错误或无有效回复
```

### 本图术语说明

| 名称 | 范围 |
| --- | --- |
| 预检／执行中 | 解释请求路径的临时节点，不是持久化状态。 |
| success / blocked / aborted / timeout / error | `src/agent/service/AgentRunContracts.ts#AgentRunStatus`的五个公开结果；没有持久化含义。 |
| owner-bound | 快照由创建它的 Runtime 认领，外部 Error 不能冒领 partialResult。 |

| 编号 | 代码依据 | 测试依据 | 关系说明 |
| --- | --- | --- | --- |
| E-STATE-01 | `src/agent/service/AgentService.ts#AgentService.run` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-before%3A%20preflight%20cancellation%20skips%20builder%2C%20model%20and%20router`；断言已定位，实际执行见页面证据。 | 没有创建 Runtime。 |
| E-STATE-02 | `src/agent/service/AgentService.ts#AgentService.run` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。 | Builder/Runtime 均为真实实现；输入编译失败会 reject，不进入此状态。 |
| E-STATE-03 | `src/agent/service/AgentService.ts#inferRunStatus` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。 | success 是 Service 解释；不自动要求每个工具信封 success。 |
| E-STATE-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-after%3A%20confirmed%20receipt%20survives%20interruption%20before%20the%20next%20turn`；断言已定位，实际执行见页面证据。 | 已确认回执保留；不是撤销已发生操作。 |
| E-STATE-05 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:timeout%3A%20owned%20deadline%20returns%20a%20timeout%20without%20fabricating%20a%20receipt`；断言已定位，实际执行见页面证据。 | 使用运行 owner 绑定的快照；迟到结果不接纳。 |
| E-STATE-06 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` | `test/agent-lifecycle.test.ts#case:reports%20policy%20rejection%20as%20blocked%20without%20calling%20the%20provider`。运行策略拒绝时服务返回 blocked，模型调用次数为零。 | policy_rejected 使 Service blocked；工具 allowlist 拒绝不是同一层。 |
| E-STATE-07 | `src/agent/service/AgentService.ts#AgentService.run` | `test/agent-lifecycle.test.ts#case:a%20real%20post-execution%20failure%20preserves%20already%20confirmed%20tool%20receipts%20in%20the%20service%20result`。后置策略抛错后服务返回 error，已确认的工具结果仍存在，执行器仅调用一次。 | 进入执行等待后，服务按异常分类返回状态。配置编译和装配在这个异常处理范围之外。 |
| E-STATE-08 | `src/agent/service/AgentService.ts#AgentService.run` | `test/agent-lifecycle.test.ts#case:a%20preflight%20that%20exhausts%20the%20deadline%20before%20resolving%20takes%20the%20preflight%20timeout%20branch` | 预检主动结束时已耗尽期限。返回 timeout，运行时没有开工。 |
| E-STATE-09 | `src/agent/service/AgentService.ts#AgentService.prepareRuntime` | `test/agent-lifecycle.test.ts#case:a%20throwing%20runtimeBuilder.build%20still%20rejects%20run()%20and%20logs%20runtime%20build%20failed%20with%20trace` | 构建器抛出的错误交给调用者处理，本图不把异常当作第六种状态。 |

## 同时满足多个条件，按哪一项判定？

以下顺序仅适用于实例返回结果的路径。`inferRunStatus` 从上往下取第一个命中项。判定前，先检查是否所有历史超时都已恢复。

| 次序 | 最先命中的条件 | 服务状态 |
| --- | --- | --- |
| 1 | `phases._pipelineOutcome.outcome` 为 `aborted` | `aborted` |
| 2 | 仍有效的取消原因为 `stage_timeout`，或还有未恢复的超时历史 | `timeout` |
| 3 | 仍有效的取消原因为 `abort_signal` | `aborted` |
| 4 | warnings 中有 `policy_rejected` | `blocked` |
| 5 | 流水线结果为 `failed`、有其他取消原因，或 warnings 中有 `fallback_reply` | `error` |
| 6 | 以上均未命中 | `reply.trim()` 非空才为 `success`，否则为 `error` |

这解释了两个常见误判。第一，流水线明确报告主动中止时，即使有超时历史，仍然优先返回 `aborted`。第二，`abandoned` 没有独立的服务状态分支。有答复且没有其他失败条件时，服务可以返回 `success`。读取模块结果还要查看被放弃的单元。

实现见 `src/agent/service/AgentService.ts#inferRunStatus` 和 `src/agent/service/AgentRunContracts.ts#AgentRunResult`。

## 一次恢复必须覆盖整个超时列表

假设历史记录是 `[analyze, produce]`。这两个名字指向尝试记录，服务检查的是 `phases` 里对应名称的**最后一份阶段结果**。

```mermaid
flowchart TB
  accTitle: 服务如何处理历史超时
  accDescr: 先核对完成状态和每个最终回执，再决定保留还是整体迁移超时历史。
  history["有历史超时阶段"]
  last["读取各阶段最后回执"]
  keep["保留超时记录"]
  moved["迁入已恢复列表"]
  infer["按优先级判运行状态"]
  history -->|"E-REC-01 管线未完成"| keep
  history -->|"E-REC-02 管线已完成"| last
  last -->|"E-REC-03 缺失或仍超时"| keep
  last -->|"E-REC-04 全部有有效回复"| moved
  keep -->|"E-REC-05 仍按超时历史判断"| infer
  moved -->|"E-REC-06 只排除超时派生原因"| infer
```

### 本图术语说明

| 名称 | 判断条件 |
| --- | --- |
| 已完成 | 只认 `_pipelineOutcome.outcome === 'completed'`。 |
| 有效回复 | 对应回执的 `timedOut !== true` 且 `reply` 为去空白后非空的字符串。仅有候选或工具回执不满足这一条件。 |
| 迁入 | 以返回副本记录已恢复阶段。图中箭头表示判据，真正改写诊断副本发生在状态判定之后。 |


| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-REC-01 | `src/agent/service/AgentService.ts#resolveTimeoutRecovery` | `test/agent-lifecycle.test.ts#case:%E5%AF%B9%E7%85%A7%E4%B8%80%EF%BC%9A%E9%87%8D%E8%B7%91%E4%BB%8D%E8%B6%85%E6%97%B6%20%E2%86%92%20pipeline_timeout_terminal%20%E7%BB%88%E6%80%81%EF%BC%8C%E5%87%BA%E5%8F%A3%E4%B8%8D%E6%90%AC%E7%A7%BB%EF%BC%9AtimedOutStages%3D%5Banalyze%5D%E3%80%81cancelReason%3Dstage_timeout%E3%80%81%E6%97%A0%20recoveredTimedOutStages` | 最后一次尝试仍超时，流水线没有完成，保留历史。 |
| E-REC-02 | `src/agent/service/AgentService.ts#resolveTimeoutRecovery` | `test/agent-lifecycle.test.ts#case:%E9%97%A8%E5%8A%A8%E4%BD%9C%20%25s%20%E2%86%92%20analysis_retry%20%E9%87%8D%E8%B7%91%E6%88%90%E5%8A%9F%E4%B8%94%20produce%20%E6%8C%81%E4%B9%85%E5%8C%96%202%20%E6%9D%A1%E5%80%99%E9%80%89%EF%BC%9A%E5%87%BA%E5%8F%A3%20timedOutStages%3D%5B%5D%E3%80%81recoveredTimedOutStages%3D%5Banalyze%5D%E3%80%81cancelReason%20%E6%B8%85%E9%99%A4%EF%BC%8C%E5%AE%BF%E4%B8%BB%E7%AD%89%E4%BB%B7%E5%88%A4%E5%AE%9A%E6%97%A0%20runIssue` | 整段重跑后以覆盖后的阶段回执判断，最初的超时仍可追溯。 |
| E-REC-03 | `src/agent/service/AgentService.ts#resolveTimeoutRecovery` | `test/agent-lifecycle.test.ts#case:%24name%20%E2%86%92%20%E4%B8%8D%E6%90%AC%E7%A7%BB%EF%BC%9AtimedOutStages%20%E4%B8%8E%20cancelReason%20%E5%8E%9F%E6%A0%B7%E9%80%8F%E4%BC%A0%E3%80%81status%3Dtimeout` | 任一阶段没有有效输出，整张列表都保留，不只保留最后一个名字。 |
| E-REC-04 | `src/agent/service/AgentService.ts#AgentService.projectRecoveredTimeouts` | `test/agent-lifecycle.test.ts#case:%E5%85%A8%E9%83%A8%E6%81%A2%E5%A4%8D%E6%97%B6%E6%B8%85%E9%99%A4%E6%B4%BE%E7%94%9F%20cancelReason%3D%25s%EF%BC%8C%E4%B8%94%E5%8F%AA%E6%94%B9%E8%BF%94%E5%9B%9E%E5%89%AF%E6%9C%AC%E3%80%81%E4%B8%8D%E5%9B%9E%E5%86%99%20runtime%20%E7%9A%84%E8%AF%8A%E6%96%AD%E5%AF%B9%E8%B1%A1` | 清空返回副本的 timedOutStages，将原记录合并到 recoveredTimedOutStages 并去重，不回写输入。 |
| E-REC-05 | `src/agent/service/AgentService.ts#inferRunStatus` | `test/agent-lifecycle.test.ts#case:distinguishes%20stage-timeout%20propagation%20from%20explicit%20pipeline%20cancellation%3A%20%25s` | 管线显式中止优先，其余情形要同时查看超时历史。 |
| E-REC-06 | `src/agent/service/AgentService.ts#inferRunStatus` | `test/agent-lifecycle.test.ts#case:%E5%85%A8%E9%83%A8%E6%81%A2%E5%A4%8D%E4%BD%86%20cancelReason%20%E4%B8%8D%E6%98%AF%E8%B6%85%E6%97%B6%E6%B4%BE%E7%94%9F(stage_aborted)%20%E2%86%92%20%E6%90%AC%E7%A7%BB%E8%B6%85%E6%97%B6%E9%98%B6%E6%AE%B5%EF%BC%8CcancelReason%20%E5%8E%9F%E6%A0%B7%E4%BF%9D%E7%95%99` | 只忽略 stage_timeout 和 abort_signal，stage_aborted 等其他原因仍能导致 error。 |

## 情境对照 · 有两条超时记录，最后能算恢复吗？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 两段都有有效答复且管线完成 | 超时记录整体迁移 | 继续检查其他失败条件，历史超时不再直接决定状态。 | [E-REC-04](state-and-recovery.md#evidence-E-REC-04) |
| 生产阶段回复只有空格 | 仍有未恢复超时 | 即使分析阶段已经完成，也不会只清除一半历史。 | [E-REC-03](state-and-recovery.md#evidence-E-REC-03) |
| 流水线主动中止 | 服务返回 aborted | 显式中止优先于未恢复超时。 | [E-REC-05](state-and-recovery.md#evidence-E-REC-05) |

## 实例抛错时改查异常身份

`classifyRunError` 首先识别 `AgentExecutionTimeoutError` 或具有稳定码 `AGENT_EXECUTION_TIMEOUT` 的 Error。其次检查 `Error.name === 'AbortError'`。然后才用不区分大小写的文案匹配 `forbidden`、`blocked` 或 `denied`，剩余异常归为 `error`。

例如普通 Error 的消息含有 timeout 或 abort，不能据此认定是截止时间到了或用户取消。外层捕获到内层真实超时，状态可以是 `timeout`，但内层工具快照不能算成外层已完成的工作。异常分类与部分结果归属是两次独立判断。

代码入口为 `src/agent/service/AgentService.ts#classifyRunError`、`src/agent/runtime/AgentExecutionTimeoutError.ts#isAgentExecutionTimeoutError` 和 `src/agent/runtime/AgentExecutionTimeoutError.ts#readRuntimeFailureSnapshot`。

- 同样含停止字样的普通异常、取消异常与拒绝异常，逐项对照服务状态。　`test/agent-lifecycle.test.ts#case:classifies%20%24label%20thrown%20by%20the%20strategy%20as%20%24status`
- 真实硬超时保留稳定错误身份和本实例的快照。　`test/agent-lifecycle.test.ts#case:a%20real%20hard%20timeout%20keeps%20timeout%20status%20with%20a%20stable%20name%20and%20code%20and%20its%20own%20snapshot`
- 嵌套实例抛出的超时不会把子实例快照移交给外层。　`test/agent-lifecycle.test.ts#case:an%20outer%20runtime%20neither%20adopts%20nor%20rewrites%20a%20nested%20runtime%20timeout%20snapshot`
- 任意附加的 partialResult 不能伪造工具工作。　`test/agent-lifecycle.test.ts#case:untrusted%20error.partialResult%20fields%20do%20not%20fabricate%20confirmed%20work`
- 生产阶段先前已有已持久化回执，最后一次仍超时，服务仍报告 timeout。　`test/agent-lifecycle.test.ts#case:produce%20%E8%B6%85%E6%97%B6%E4%BD%86%E5%B7%B2%E6%8C%81%E4%B9%85%E5%8C%96%E6%8F%90%E4%BA%A4%20%2B%20rejection_gate%20pass%20%E2%86%92%20%E4%B8%8D%E9%87%8D%E8%B7%91%20produce%E3%80%81%E9%A6%96%E8%BD%AE%E5%9B%9E%E6%89%A7%E4%BF%9D%E7%95%99%E3%80%81status%3Dtimeout%E3%80%81timedOutStages%3D%5Bproduce%5D(%E5%AE%BF%E4%B8%BB%E5%8F%AF%E6%95%91%E5%9B%9E%E8%B7%AF%E5%BE%84%E4%B8%8D%E5%8F%98)`

<a id="scenario-cancel-timeout"></a>

## 停止之后先看什么

| 已知事实 | 可保留 | 恢复限制 |
| --- | --- | --- |
| 预检未开工 | 输入和拒绝/取消原因 | 无工具回执，是否再次发起由上层决定。 |
| 已确认工具完成 | toolCalls / usage / diagnostics | 成功、partial、失败回执按原事实保留。 |
| 外部写入在途 | 仅当前可确认的事实 | runOperation 只能停止等待，不杀死不合作宿主；需 Core/宿主读回，不盲重试。 |
| after 观察器失败 | 仅该 call/context 关联的已确认回执 | WeakMap 的失败快照不跨调用冒领；不重跑 after 或工具。 |
| 资源 scope 释放 | 发起缓存与读视图清理请求 | 可选宿主 releaseScope 不是事务回滚；抛错不替换确认结果，但await无独立期限。本样板未验证宿主实际清理或永久pending。 |

实现定位：`src/shared/operation.ts#runOperation`、`src/agent/runtime/toolPipeline/engine.ts#takeToolPipelineFailure`、`src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute`。


Runtime结果中的state由私有phase字段生成，只含本次phase；仍公开的独立AgentState不参与这条执行链，其action/history/事件失败不能套用到Runtime结果。Service的success/blocked/aborted/timeout/error仍由本页解释，二者不合并。策略未进入reactLoop时可返回phase=idle但有完成事件，完整文本Runtime才由executing进入completed。`test/agent-state-snapshot-copy.test.ts#case:returns%20only%20%7B%20phase%20%7D%20and%20a%20later%20abort()%20does%20not%20rewrite%20the%20returned%20snapshot`；断言已定位，实际执行见页面证据。真实文本 Runtime 返回 {phase:completed}；结束后 abort 不回写旧快照。 边界：真实 Runtime + fixture provider。
