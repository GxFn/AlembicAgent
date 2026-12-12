---
schemaVersion: 1
diagramId: 05-tool-contracts-overview
topic: "05"
title: 工具出现在列表里，为什么调用还会被拒绝？
viewType: architecture
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/tools/runtime/parameters.ts
  - src/ai/providers/OpenAiProvider.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/tools/catalog/CapabilityCatalog.ts
  - src/tools/catalog/UnifiedToolCatalog.ts
  - src/tools/catalog/schemaQuery.ts
  - src/tools/kernel/registry.ts
  - src/tools/kernel/request.ts
  - src/tools/kernel/result.ts
  - src/tools/kernel/toolSchema.ts
  - src/tools/kernel/toolSelection.ts
  - src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/handlers/knowledge/queries.ts
  - src/tools/runtime/registry.ts
  - src/tools/runtime/router.ts
  - src/tools/runtime/selection.ts
  - src/tools/runtime/toolsets/CapabilityRegistry.ts
  - src/tools/runtime/toolsets/index.ts
testPaths:
  - test/openai-sdk.test.ts
  - test/mining-e2e-pipeline.test.ts
  - alembic-agent-architecture-atlas/test/pilot.test.ts
  - test/capability-registry-system-interaction.test.ts
  - test/code-outline-port.test.ts
  - test/tool-availability.test.ts
  - test/tool-runtime-legacy-host-compat.test.ts
  - test/tool-schema-projection.test.ts
  - test/tool-system.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:0468e8656cf1ff31e261c4293c679d24a74a56c86d4d31ee52438c57b2d6b8ff
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 工具出现在列表里，为什么调用还会被拒绝？

模型刚拿到文件读取说明，宿主随后撤销了权限。模型仍然可以提出读取，但处理器不能继续开工。工具说明记录的是查询那一刻的范围。

先读[项目总览](../00-project-overview.md)，也可以直接看[这一段的调用细节](call-flow.md)。

## 情境对照 · 工具选择为空，权限有多大？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 没有额外限制 | 保留已注册范围 | 仍然要按能力和宿主可用性筛选。 | [E-T05-C1-02](call-flow.md#evidence-E-T05-C1-02) |
| 明确给出空集合 | 不展示工具 | 显式空集合表达禁用，不能回退到全量动作。 | [E-T05-C1-03](call-flow.md#evidence-E-T05-C1-03) |

## 为什么执行前要再查一次

目录按能力和宿主状态生成说明。适配器在分配上下文前检查请求，路由在取得执行位置后再次检查。这样即使权限在排队时发生变化，旧说明也不能替代当前授权。

## 从展示到执行

顺着模型这一列读。先收到允许的动作说明，再提出具体请求。通过参数校验也只是取得进入调度的资格。

```mermaid
flowchart TB
  accTitle: 从展示到执行
  accDescr: 顺着模型这一列读。先收到允许的动作说明，再提出具体请求。通过参数校验也只是取得进入调度的资格。
  n0["本轮查询"]
  n1["能力目录"]
  n2["注册表视图"]
  n3["工具说明"]
  n4["路由适配器"]
  n5["准入判断"]
  n6["模型"]
  n7["工具管道"]
  n8["参数验证"]
  n0 -->|"E-T05-A-01 查可用动作"| n1
  n1 -->|"E-T05-A-02 按权限筛选"| n2
  n1 -->|"E-T05-A-03 生成参数约束"| n3
  n4 -->|"E-T05-A-04 检查当前权限"| n5
  n3 -->|"E-T05-A-05 随消息发出"| n6
  n6 -->|"E-T05-A-06 提议调用"| n7
  n7 -->|"E-T05-A-07 发送请求"| n4
  n5 -->|"E-T05-A-08 核对动作参数"| n8
```

### 本图术语说明

| 阅读位置 | 对应实现或端口 |
| --- | --- |
| 本轮查询 | `src/tools/catalog/schemaQuery.ts#queryToolSchemas` |
| 能力目录 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` |
| 注册表视图 | `src/tools/runtime/selection.ts#createToolRegistryView` |
| 工具说明 | `src/tools/runtime/registry.ts#projectRegistrySchemas` |
| 路由适配器 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` |
| 准入判断 | `src/tools/runtime/router.ts#ToolRouter.explain` |
| 模型 | `src/ai/providers/OpenAiProvider.ts#chatWithTools` |
| 工具管道 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` |
| 参数验证 | `src/tools/runtime/parameters.ts#validateToolParameters` |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T05-A-01 | `src/tools/catalog/schemaQuery.ts#queryToolSchemas` → `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` | `test/tool-schema-projection.test.ts#case:uses%20querySchemas%20directly%20and%20enforces%20its%20effective%20actions%20before%20calling%20an%20external%20host`；断言 querySchemas 调用一次、旧 mixed 方法零调用；仅 code.read 到达宿主，graph 与未开放 action 进入 blockedTools。 | 现代端口分支实际调用 catalog.querySchemas(portQuery)，随后仍按调用前 selection 快照收窄；此边指向默认 runtime catalog 实现，旧宿主另走兼容探测。 |
| E-T05-A-02 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` → `src/tools/runtime/selection.ts#createToolRegistryView` | `test/tool-schema-projection.test.ts#case:returns%20one%20effective%20action%20set%20and%20narrows%20available%20management%20branches`；断言 graph 被移除，knowledge.manage 只广告 update，原 registry 仍含 publish，allowedTools 冻结。 | 传入 TOOL_REGISTRY、query.selection 与规范 availability，返回只包含有效动作/operation 的视图。 |
| E-T05-A-03 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` → `src/tools/runtime/registry.ts#projectRegistrySchemas` | `test/tool-schema-projection.test.ts#case:projects%20action-level%20allowlists%20into%20provider-visible%20schemas`；knowledge schema 的 action 仅 submit，必需字段与 reasoning/content 保留；meta 仅 review。 | 对受限 view 生成 provider schema；单 action 展开参数，多 action 使用 envelope；同一结果携带 allowedTools。 |
| E-T05-A-04 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/router.ts#ToolRouter.explain` | `test/tool-availability.test.ts#case:explains%20the%20same%20capability%20rejection%20as%20execute%20without%20allocating%20a%20context`；同一禁止的 graph.overview 在 explain/execute 中一致拒绝；create 与 getOverview 均零调用。 | parse 与 availability 后调用 explain；不允许时返回 admission failure，不调用 contextFactory.create。 |
| E-T05-A-05 | `src/agent/runtime/AgentRuntime.ts#callLLM` → `src/ai/providers/OpenAiProvider.ts#chatWithTools` | `test/openai-sdk.test.ts#case:runs%20a%20native%20SDK%20tool%20round%20through%20the%20actual%20AgentRuntime%20exactly%20once`；已读真实 AgentRuntime + OpenAiProvider fixture：断言宿主 execute 只调用一次、两次 HTTP body，第二轮包含第一次 Responses reasoning 的 item_reference。断言已定位，实际执行见页面证据。 | Runtime 在最终取消检查后，向注入 Provider 的 chatWithTools 传递已装配 messages、schemas、effectiveToolChoice、systemPrompt、预算参数与 abortSignal；内置 OpenAI Provider 进入门面 Gateway 路径。 |
| E-T05-A-06 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 模型提出名为 pilot-read 的读取调用。它只表达意图，文件还没有打开。 |
| E-T05-A-07 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` | `test/mining-e2e-pipeline.test.ts#case:%E5%81%A5%E5%BA%B7%E6%A8%A1%E5%9D%97%EF%BC%9Aanalyze(%E7%9C%9F%E5%8F%B0%E8%B4%A6)%E2%86%92note_finding(ledger-id)%E2%86%92%E8%B4%A8%E9%87%8F%E9%97%A8%E2%86%92produce%E2%86%92submit%20%E5%85%A8%E9%93%BE%E4%BA%A7%E5%87%BA%201%20%E6%9D%A1%20rule`；源码断言：脚本化 provider + 临时 fixture 仓，真实 Service/Compiler/Builder/Coordinator/PipelineStrategy/Runtime/Adapter/Router/handler，内存 fake gateway。created 长度为1，evidenceRefs≥3，child outcome=completed，lifecycle=pending且ready=false；不证明真实 provider 或 Core durable 写入。断言已定位，实际执行见页面证据。 | request完成后最终检查取消，await runtime.toolRouter.execute；得到Envelope先redactModelBoundEnvelope，再recordExecutedEnvelope和structuredContent/ordinary投影。 装配：真实装配示例test/mining-e2e-pipeline.test.ts:392-423；Single生命周期测试使用router spy。 |
| E-T05-A-08 | `src/tools/runtime/router.ts#ToolRouter.explain` → `src/tools/runtime/parameters.ts#validateToolParameters` | `test/tool-availability.test.ts#case:keeps%20safe-integer%20admission%20for%20the%20review%20queue%20limit%20before%20host%20allocation`；超过 MAX_SAFE_INTEGER 的 review-queue limit 返回 TOOL_CALL_INVALID/writeState=not-started，宿主 context 和 reader 零调用。 | Ajv 参数校验在 capability、stage、availability 判断之前执行；schema 编译失败与模型参数不匹配使用不同准入阶段/状态。 |

## 情境对照 · 模型已拿到工具说明，权限还能变吗？

| 条件 | 结果 | 解释 | 依据 |
| --- | --- | --- | --- |
| 请求到达前已撤权 | 拒绝分配上下文 | 适配器先用当前授权检查动作。 | [E-T05-C1-04](call-flow.md#evidence-E-T05-C1-04) |
| 排队期间撤权 | 处理器不会开工 | 获得执行机会后重新检查，不沿用入队时的许可。 | [E-FULLT-01](../06-tool-execution/full-source-review.md#evidence-E-FULLT-01) |

## 中断或失败时，先查什么？

未通过动作或参数检查时，处理器还没有开始。执行之后才出现故障，则要查看返回的写入状态。需要核实时，先向宿主读取结果，不能把未知当成未写入。

[查阅具体调用](call-flow.md) · [查看文件依赖](file-dependency.md)

## 输入、输出与副作用

| 维度 | 当前实现 |
| --- | --- |
| 输入 | ToolCallRequest：toolId、args、actor/source、runtime、abortSignal、可选 parentCallId；ToolSchemaQuery.selection 与宿主同步 availability 快照 |
| 输出 | ToolSchemaQueryResult：schemas、allowedTools、作用域内 unavailable 原因；ToolDecision 与 ToolResultEnvelope：success/partial/error/blocked/aborted/timeout/needs-confirmation |
| 副作用 | 目录查询不执行 handler。允许调用才分配 host context；router 在并发许可内调 handler。；Adapter 为回执生成 callId/时间、诊断、cache 与来源 trust；D23 内容清理在下游普通输出/历史边界执行。 |

## 从这些文件开始

| 文件 | 阅读目的 |
| --- | --- |
| `src/tools/kernel/request.ts` | ToolCallRequest 与 ToolRouterContract；execute 是最小必需路由面 |
| `src/tools/kernel/result.ts` | 七类结果状态、规范信封、JSON 安全化和普通输出投影 |
| `src/tools/kernel/registry.ts` | ToolSpec、ToolAction、ToolContext 和宿主注入端口 |
| `src/tools/kernel/toolSchema.ts` | schema 查询端口与 action allowlist |
| `src/tools/kernel/toolSelection.ts` | 选择快照、归一化、交集与参数权限 |
| `src/tools/catalog/schemaQuery.ts` | 现代 querySchemas 与旧目录兼容的唯一消费入口 |
| `src/tools/runtime/registry.ts` | code/terminal/knowledge/graph/memory/evidence/meta 的单源动作注册 |
| `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts` | 按真实宿主接线投影 schema 与有效动作 |
| `src/tools/runtime/adapter/ToolRouterAdapter.ts` | 把 runtime router 适配到统一请求/回执合同 |
| `src/tools/runtime/router.ts` | 参数/能力/阶段/availability 准入、并发调度与 handler 调用 |

## 失败、取消与恢复的实现细节

- 未知工具、参数错误、能力或阶段拒绝：返回准入错误，拒绝发生在实际副作用前；模型/调用方根据 reason 修正参数或权限。
- 排队期间取消或撤权：取消可移除等待项；取得 slot 后重读宿主 availability，不能沿用入队时许可。
- 宿主 context/availability 或 handler 抛错：按阶段产生诊断和错误信封；slot 在 finally 释放。
- 非 JSON/circular/getter/toJSON 返回值：规范化成带内标记与警告，不调用自定义 getter/toJSON，也不抹掉 handler 已确认状态。

## 已知边界与未验证范围

- CapabilityManifest 中的 timeout/abort/approval/role 声明不能自动证明相应强制执行；实际约束要沿 router、policy 与 host 调用链判断。
- UnifiedToolCatalog的handler/router/lazy与ToolDefinition层已删除，当前仅manifest存储及继承投影。kernel旧handler/routing文件也已删除；执行继续经ToolRouterContract→Adapter→Router→ActionHandler，不恢复V1 shim/v2标签。
- Router maxOutputTokens 直接约束字符串；结构化输出还依赖具体 handler/host 端口预算。
- 本专题没有运行测试；以用例源码作为证据定位。

## 三个名字相近的对象如何区分

| 对象 | 读取事实与产出 | 不承诺的能力 |
| --- | --- | --- |
| UnifiedToolCatalog / CapabilityCatalog | register/getManifest/list与通用flat schema；mixed/full给完整schema，explicit lightweight才简化；JS旧构造参数忽略并warn。 | 不持router、不存handler、不保lazy展开状态，不按modelOverrides改schema。 |
| RuntimeCapabilityCatalog | 从TOOL_REGISTRY、阶段selection及宿主availability产生同一组schemas/allowedTools。 | 可见并不免除执行时重检；不能由manifest审批字段直接授予工具权限。 |
| ToolRouter / ToolRouterAdapter | 参数、能力、阶段、availability准入，slot后重检，再调用真实ActionHandler并规范回执。 | 不通过已退役getSchemas投影模型schema，不从catalog寻找执行器。 |

依据 `src/tools/catalog/UnifiedToolCatalog.ts#UnifiedToolCatalog`、`src/tools/catalog/CapabilityCatalog.ts#CapabilityCatalog.projectSchema`、`src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas`、`src/tools/runtime/router.ts#ToolRouter.execute`；`test/tool-system.test.ts#case:keeps%20the%20host%20manifest%20store%3A%20empty%20construction%2C%20register%2C%20getManifest%2C%20list%20and%20unregister`、`test/tool-system.test.ts#case:projects%20full%20schemas%20for%20runtime%20mixed%20queries%20without%20instance-level%20lazy%20state`、`test/tool-system.test.ts#case:drops%20the%20router%2C%20definition%2Fhandler%20and%20lazy%20members%20from%20the%20prototype%20chain`、`test/tool-system.test.ts#case:ignores%20a%20legacy%20ToolDefinition%20array%20passed%20by%20JS%20callers%20and%20reports%20it`均已定位断言，实际执行见页面证据。

System类和system_interaction已退役；CapabilityRegistry私有按名表不允许调用register覆盖能力。ScanAnalyze只撤掉公开类再导出，scan_analyze能力仍可按名解析，不能视为扫描功能删除。依据 `src/tools/runtime/toolsets/CapabilityRegistry.ts#CapabilityRegistry`、`src/tools/runtime/toolsets/index.ts`；`test/capability-registry-system-interaction.test.ts#case:deletes%20the%20System%20class%20file%20while%20scan_analyze%20stays%20registered%20%28W2a-03%29`、`test/capability-registry-system-interaction.test.ts#case:keeps%20the%20name%20table%20module-private%20and%20create%2Fnames%20independent%20of%20this%20%28W2a-03%29`、`test/capability-registry-system-interaction.test.ts#case:a%20compiled%20override%20profile%20cannot%20resolve%20system_interaction%20into%20a%20runtime`。

## 端口收窄与失败责任

- graph.query每种type只有一条宿主方法：class/protocol/hierarchy/callers/callees/impact/search。缺方法返回不可用，空值是无结果，不再读旧备用图端口；overrides/extensions旧参数由schema拒绝。依据 `src/tools/kernel/registry.ts#GRAPH_QUERY_HOST_READERS` 与 `test/tool-runtime-legacy-host-compat.test.ts#case:derives%20availability%20and%20handler%20reads%20for%20%24port.%24method%20from%20the%20same%20table`、`test/tool-runtime-legacy-host-compat.test.ts#case:returns%20a%20primary%20empty%20result%20as%20no%20results%20instead%20of%20looking%20for%20another%20reader`。
- code.outline只认outlineFile；astAnalyzer字段目前为类型兼容保留，但执行与availability都不读取。依据 `src/tools/runtime/handlers/code.ts#buildAstOutline` 与 `test/code-outline-port.test.ts#case:no%20longer%20serves%20the%20retired%20astAnalyzer%20duck%20type`。
- ToolRuntimeCallContext中的旧diagnostics/policyValidator/sessionToolCalls/currentRound/validator/fileCache/dataRoot/logger已删除。调用诊断由runtimeBridge直接记录；顶层ToolCallContext.dataRoot和ToolPolicyValidator/Decision类型仍保留，不把类型存在当运行门禁。
- knowledge.prime不再读knowledgeRepo；detail/manage各自回落与prime的search-only分支仍存在。依据 `src/tools/runtime/handlers/knowledge/queries.ts#handlePrime`、`test/tool-runtime-legacy-host-compat.test.ts#case:refuses%20prime%20on%20a%20knowledgeRepo-only%20host%20without%20reading%20the%20repository`、`test/tool-runtime-legacy-host-compat.test.ts#case:keeps%20the%20search-only%20fallback%20on%20its%20own%20diagnostic%20without%20a%20knowledgeRepo%20log`。局部退役不能扩大为所有兼容路径均已删除。

## 接着读

[命令通过检查后，进程就启动了吗？](../06-tool-execution/overview.md)
