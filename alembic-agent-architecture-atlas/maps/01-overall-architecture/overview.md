---
schemaVersion: 1
diagramId: 01-overall-architecture-overview
topic: "01"
title: 问一个文件的内容，宿主和 Agent 各做什么？
viewType: architecture
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/ToolExecutionPipeline.ts
  - src/agent/runtime/AgentInterfaceContract.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/AgentRuntimeBoundary.ts
  - src/agent/runtime/AgentRuntimeResponsibility.ts
  - src/agent/runtime/AgentState.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
  - src/agent/service/index.ts
  - src/ai/AiProvider.ts
  - src/index.ts
  - src/tools/kernel/request.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/handlers/knowledge/submission.ts
testPaths:
  - test/agent-lifecycle.test.ts
  - test/agent-runtime-tool-registry-port.test.ts
  - test/contract-surface.test.ts
  - test/mining-e2e-pipeline.test.ts
  - test/tool-system.test.ts
contractPaths:
  - config/layer-contract.json
  - package.json
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:9523f5d77ed68a3c75138ba9019b6eec307ce7820b427d8b4ca3efcfb4f8094b
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 问一个文件的内容，宿主和 Agent 各做什么？

你在编辑器里问“这个文件导出了什么”。宿主知道项目在哪，模型能建议读取，Agent 负责把建议变成一次获准的操作，再把实际结果送回模型。

先读[项目总览](../00-project-overview.md)，也可以直接看[这一段的调用细节](call-flow.md)。

## 情境对照 · 只有工具目录，运行能开始吗？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 仅提供旧目录 | 构造时拒绝 | 缺少执行路由，模型还没收到请求。 | [E-FULLF-08](../02-service-orchestration/full-profile-review.md#evidence-E-FULLF-08) |
| 显式注入路由 | 可以装配 | Builder 交接路由和能力，实际执行时仍要逐次准入。 | [E-FULLF-06](../02-service-orchestration/full-profile-review.md#evidence-E-FULLF-06) |

## 为什么要把目录和路由分开

目录负责列出本轮能看见的工具。路由还要核对请求、分配宿主资源，并在执行后交回结果。接入新的宿主时，模型看到的工具名可以相同，文件根目录和执行权限却可能完全不同。

## 一条问题经过哪几个边界

把箭头读成委托。第一条发生在装配时，后面的箭头在实际运行中按需发生。

```mermaid
flowchart TB
  accTitle: 一条问题经过哪几个边界
  accDescr: 把箭头读成委托。第一条发生在装配时，后面的箭头在实际运行中按需发生。
  n0["服务入口"]
  n1["装配器"]
  n2["运行时"]
  n3["模型"]
  n4["工具管道"]
  n5["路由适配器"]
  n6["宿主上下文"]
  n0 -->|"E-T01-A-01 创建实例"| n1
  n2 -->|"E-T01-A-02 提交问题"| n3
  n4 -->|"E-T01-A-03 发出获准请求"| n5
  n5 -->|"E-T01-A-04 取得项目资源"| n6
  n1 -->|"E-T01-A-05 注入端口"| n2
  n2 -->|"E-T01-A-06 核对调用"| n4
```

### 本图术语说明

| 阅读位置 | 对应实现或端口 |
| --- | --- |
| 服务入口 | `src/agent/service/AgentService.ts#AgentService.prepareRuntime` |
| 装配器 | `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` |
| 运行时 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` |
| 模型 | `src/ai/AiProvider.ts#AiProvider.chatWithTools` |
| 工具管道 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` |
| 路由适配器 | `src/tools/kernel/request.ts#ToolRouterContract.execute` |
| 宿主上下文 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolContextFactoryContract.create` |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T01-A-01 | `src/agent/service/AgentService.ts#AgentService.prepareRuntime` → `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` | `test/agent-lifecycle.test.ts#case:service%20compilation%20preserves%20explicit%20preset%20params%20at%20the%20real%20builder%20seam`；传 chat preset params={maxIterations:2,maxTokens:333}，Service使用真实Builder构建，再spy替换runtime.execute；断言真实runtime政策预算保留2/333。只覆盖编译/装配接缝，不覆盖该例中的模型或工具执行。断言已定位，实际执行见页面证据。 | Service的#prepareRuntime调用注入builder.build(compiledProfile, options)；默认Builder在本仓持有装配责任，不把host UI/daemon引入runtime。 装配：AgentService构造器注入AgentRuntimeBuilderLike；默认实现类由宿主选择。 |
| E-T01-A-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/ai/AiProvider.ts#AiProvider.chatWithTools` | `test/agent-lifecycle.test.ts#case:permits%20the%20first%20model%20call%20when%20the%20iteration%20budget%20is%20one`；harness使用真实Runtime+SingleStrategy，Builder为返回该runtime的替身，provider chat为vi.fn返回done；maxIterations=1，断言Service status=success、reply=done且provider只调用一次。断言已定位，实际执行见页面证据。 | 真正provider调用点传统一messages/tools/toolChoice/systemPrompt/temperature/maxTokens和abortSignal；Runtime不在此实现网络transport。 装配：aiProvider由Builder传入；测试为部分形状mock，不因此认定所有宿主都使用AiProvider类。 |
| E-T01-A-03 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/kernel/request.ts#ToolRouterContract.execute` | `test/agent-lifecycle.test.ts#case:keeps%20confirmed%20tool%20receipts%20when%20cancellation%20interrupts%20a%20later%20model%20request`；第一次模型返回meta.tools调用，router spy返回observed:true成功信封；第二次模型挂起后runtime.abort，断言Service status=aborted仍保留meta回执/envelope.ok=true，router仅调用一次。真实Runtime/Single/Pipeline，Builder与Router为替身；不证明外部写入已回滚。断言已定位，实际执行见页面证据。 | buildRuntimeToolCallRequest把surface=runtime、allowedTools、scope、共享集合/记忆/证据端口投影为request；发起前检查abort后调用context.runtime.toolRouter.execute。 装配：合同执行端口；真实ToolRouterAdapter由Builder的toolRouter显式传入，或由Runtime从container.get("toolRouter")取得；toolRegistry只保留manifest查询，旧getRouter回退已删除。 |
| E-T01-A-04 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolContextFactoryContract.create` | `test/mining-e2e-pipeline.test.ts#case:%E5%81%A5%E5%BA%B7%E6%A8%A1%E5%9D%97%EF%BC%9Aanalyze(%E7%9C%9F%E5%8F%B0%E8%B4%A6)%E2%86%92note_finding(ledger-id)%E2%86%92%E8%B4%A8%E9%87%8F%E9%97%A8%E2%86%92produce%E2%86%92submit%20%E5%85%A8%E9%93%BE%E4%BA%A7%E5%87%BA%201%20%E6%9D%A1%20rule`；源码断言：脚本化 provider + 临时 fixture 仓，真实 Service/Compiler/Builder/Coordinator/PipelineStrategy/Runtime/Adapter/Router/handler，内存 fake gateway。created 长度为1，evidenceRefs≥3，child outcome=completed，lifecycle=pending且ready=false；不证明真实 provider 或 Core durable 写入。断言已定位，实际执行见页面证据。 | 解析与availability准入通过后才contextFactory.create(request)；宿主在这里注入Core服务、projectRoot、sandbox等，Adapter随后合并request.runtime与abortSignal。 装配：DI动态调用，to定位到本仓interface；实际宿主实现未在本子任务核对。 |
| E-T01-A-05 | `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.constructor` | `test/mining-e2e-pipeline.test.ts#case:%E5%81%A5%E5%BA%B7%E6%A8%A1%E5%9D%97%EF%BC%9Aanalyze(%E7%9C%9F%E5%8F%B0%E8%B4%A6)%E2%86%92note_finding(ledger-id)%E2%86%92%E8%B4%A8%E9%87%8F%E9%97%A8%E2%86%92produce%E2%86%92submit%20%E5%85%A8%E9%93%BE%E4%BA%A7%E5%87%BA%201%20%E6%9D%A1%20rule`；源码断言：脚本化 provider + 临时 fixture 仓，真实 Service/Compiler/Builder/Coordinator/PipelineStrategy/Runtime/Adapter/Router/handler，内存 fake gateway。created 长度为1，evidenceRefs≥3，child outcome=completed，lifecycle=pending且ready=false；不证明真实 provider 或 Core durable 写入。断言已定位，实际执行见页面证据。 | new AgentRuntime接收provider、显式toolRouter或Runtime容器中的toolRouter服务、capabilities、preset.strategyInstance、PolicyEngine、root路径与观察回调。 |
| E-T01-A-06 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` | `test/agent-lifecycle.test.ts#case:honors%20an%20asynchronous%20tool%20blocking%20hook%20before%20the%20router`；脚本provider首轮meta.tools后文本done，真实Runtime/Single，异步before hook返回false；断言router.execute零调用且blockedTools含meta。它证明hook阻断，不证明全部权限门或外部沙箱。断言已定位，实际执行见页面证据。 | 异步hook允许后调用pipeline.execute；默认门顺序allowlist→argumentBounds→runtimeSafety→evolution→recordRepair→analystVerify→producerSubmit→duplicateGuard，after证据→tracker→trace→submit登记。 |

## 中断或失败时，先查什么？

目录缺少可用路由时，运行时在构造阶段就会报错。若路由已接入但具体服务缺失，要看该动作的可用性和处理器回执。

[查阅具体调用](call-flow.md) · [查看文件依赖](file-dependency.md)

## 输入、输出与副作用

| 维度 | 当前实现 |
| --- | --- |
| 输入 | AgentRunInput、宿主provider/router/contextFactory、Core公开服务端口；package exports/imports、layer-contract是结构约束输入，不能当调用证据 |
| 输出 | AgentRunResult与ToolResultEnvelope；静态边界/责任/接口manifest供读者与宿主查阅 |
| 副作用 | 模型网络与实际进程执行由注入端口触发；知识写入由Core port承担；Agent侧会分配运行/读取scope、记录诊断与证据；静态manifest自检不执行工具 |

## 从这些文件开始

| 文件 | 阅读目的 |
| --- | --- |
| `package.json` | ESM/Node>=26.13.1、15exports、#alias、dev Core本地链接、验证/发布/eval脚本 |
| `src/index.ts` | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 |
| `src/agent/service/index.ts` | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 |
| `src/agent/runtime/AgentRuntimeBoundary.ts` | Agent/Core/Host 所有权与不支持路由 |
| `src/agent/runtime/AgentRuntimeResponsibility.ts` | 职责 seam、词汇表和配置旗标声明 |
| `src/agent/runtime/AgentInterfaceContract.ts` | 冻结的分支/普通输出/失败分类 manifest |
| `src/tools/kernel/request.ts` | 外部 ToolCallRequest/ToolRouterContract |
| `src/tools/runtime/adapter/ToolRouterAdapter.ts` | ToolRouterContract 实现、context factory、稳定信封与 trust 派生 |
| `src/tools/runtime/handlers/knowledge/submission.ts` | 完整提交编排到 Core createOrStage 单入口 |
| `config/layer-contract.json` | agent→ai/tools/shared；tools/ai→shared的runtime DAG及文件级边界 |

## 失败、取消与恢复的实现细节

- 支持线路：supportsAgentRuntimeRoute仅认可alembic-api-ai；plugin-host-agent-route等返回false。 依据 `test/contract-surface.test.ts#case:exposes%20the%20internal%20runtime%20boundary%20without%20owning%20Plugin%20host-agent%20routes`（仅定位与阅读）。
- 宿主未接线：Adapter可用性不通过时先给准入失败，不创建上下文；contextFactory.create/getAvailability抛错分别归tool_host_context_failed，不冒充handler失败。
- Core写入口取消：handleSubmit在prepareSubmission让出后再次检查取消；createOrStage一旦开始不能推出回滚，完成回执附取消后写入诊断。
- 兼容界面：冻结area id tool-v2只是标识；工具合同唯一位于kernel，不能恢复V1/V2双系统。 依据 `test/tool-system.test.ts#case:removes%20the%20V1%20core-contract%20shims%20and%20the%20runtime%20bridge%20from%20source`（仅定位与阅读）。

## 已知边界与未验证范围

- 未读取外部宿主具体DI及Plugin线路实现，因此不宣称某个HTTP、MCP、daemon入口已贯通。
- @alembic/core依赖声明为file:../AlembicCore；本子任务未固定Core当前commit。
- boundary与failure-taxonomy fixture不是运行时执行证明；ordinary failureTaxonomy默认生产调用点未显式附带。

## 接入与消费边界

[15个公开入口与宿主接线](public-api-and-hosts.md)解释精确包路径、资源注入和责任归属；[Agent的Core消费边界](core-consumption.md)按Agent源码索引外部facade，不复制Core内部架构。

## 当前装配与退役责任

目录、执行器和运行状态分别有明确所有者：`RuntimeConfig.toolRegistry` 只提供 manifest 查询；`capabilityCatalog` 才提供模型 schema 与有效动作集；`toolRouter` 必须显式传入或在宿主容器注册。只有旧 `getRouter` 的目录不能构造 Runtime，错误会给迁移方式且不调用它。依据 `src/agent/runtime/AgentRuntime.ts#AgentRuntime.constructor`、`src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build`，断言见 `test/agent-runtime-tool-registry-port.test.ts#case:rejects%20a%20registry%20that%20only%20offers%20getRouter%20and%20never%20consults%20it`。

`AgentState` 仍是公开类，Runtime 内部则持有私有 phase 并在结果中返回独立状态快照；不能把公开类的可订阅状态机画为Runtime必经节点。参见 `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` 与 `src/agent/runtime/AgentState.ts#AgentState`。`FanOutStrategy` 运行时类已退役，任务扇出仍由 Coordinator 的计划执行，领域能力没有因此删除。Durable review 继续从 production 门面提供，evaluation只聚合独立reviewer与冻结证据投影。

## 接着读

[同一个入口怎样处理对话和并行任务？](../02-service-orchestration/overview.md)
