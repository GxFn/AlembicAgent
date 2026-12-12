---
schemaVersion: 1
diagramId: 04-ai-protocols-calls
topic: "04"
title: AI与原生协议 · 真实调用
viewType: call-flow
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/AgentRuntimeTypes.ts
  - src/agent/profiles/presets/index.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/ai/AiFactory.ts
  - src/ai/AiProvider.ts
  - src/ai/configuration.ts
  - src/ai/gateway/LLMGateway.ts
  - src/ai/guard/ParameterGuard.ts
  - src/ai/providers/OpenAiProvider.ts
  - src/ai/registry/ModelRegistry.ts
  - src/ai/shared/reliability.ts
  - src/ai/transport/LLMTransport.ts
  - src/ai/transport/OpenAiTransport.ts
  - src/ai/transport/sdkContinuation.ts
  - src/ai/transport/sdkProtocol.ts
testPaths:
  - test/native-provider-sdk.test.ts
  - test/LLMGateway.test.ts
  - test/agent-runtime-provider-contract-defect.test.ts
  - test/ai-configuration.test.ts
  - test/ai-provider-probe-thinking.test.ts
  - test/openai-sdk.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:871948d75c0a56b89b088edc02b20da3f7bcf0ffe2178a93263095d509f7783d
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# AI与原生协议 · 真实调用

按配置、请求、原生回程和探测四段阅读。先分清探测与正常请求，才能解释一次重试由谁发起。

[职责与边界](overview.md) · [直接依赖](file-dependency.md)

图中调用边经实现正文核对；AST只用于符号定位。接口／注入对象是调用端口，不据此推定所有宿主实现相同。测试表记录已定位的精确声明和断言边界；实际执行、展开后的参数化用例身份及当前输入一致性见页面证据。

## 一轮给出九个工具建议，第九个会执行吗？

当前执行循环最多接受八个建议。收到九个时，先截取前八个，登记一项裁剪诊断。之后仍要逐项检查取消、权限和预算，所以八个只是上限。第九个没有执行回执，也不会自动排到下一轮。

为什么不把原始回复原封不动地交回模型？原生续接信息绑定了完整调用集合。若历史里只有八项，再回放原始九项会导致工具请求与回执对不上。运行时在追加历史之前就处理这种情况。

```mermaid
flowchart TB
  accTitle: 一轮九个调用的历史与续接
  accDescr: 区分运行时截取调用、协议身份核对以及重建工具消息的责任。
  batch["模型给出一批调用"]
  kept["保留可处理的调用"]
  hist["写入助手历史"]
  request["准备下一次请求"]
  check["检查续接绑定"]
  replay["拼接可回放的部分"]
  normal["按当前消息重建"]
  batch -->|"E-REPLAY-01 超过单轮上限"| kept
  kept -->|"E-REPLAY-02 移除失配的续接"| hist
  batch -->|"E-REPLAY-03 未超上限"| hist
  hist -->|"E-REPLAY-04 循环继续"| request
  request -->|"E-REPLAY-05 检查本轮身份"| check
  check -->|"E-REPLAY-06 仍可回放"| replay
  check -->|"E-REPLAY-07 缺失或不匹配"| normal
```

### 本图术语说明

| 名称 | 在这里指什么 |
| --- | --- |
| 续接 | 提供方随助手回复给出的原生内容块及其绑定信息。它和面向用户的答复正文分开保存。 |
| 身份 | 先逐项核对 provider、model、connection。模型名相同也可能属于不同连接。 |
| 绑定 | 当前文本及工具投影必须与回放信息一致。旧记录缺少 projectionHash 时仅保留原有身份和范围检查，并发出兼容告警。 |


| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-REPLAY-01 | `src/agent/runtime/AgentRuntimeTypes.ts#MAX_TOOL_CALLS_PER_ITER` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/native-provider-sdk.test.ts#case:keeps%20DeepSeek%20reasoning%20after%20the%20runtime%20truncates%20a%20nine-call%20round%20(%25s%20history)` | 九项建议只向历史保留八项，测试同时覆盖两种消息适配器。 |
| E-REPLAY-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/native-provider-sdk.test.ts#case:keeps%20DeepSeek%20reasoning%20after%20the%20runtime%20truncates%20a%20nine-call%20round%20(%25s%20history)` | 原有续接存在且本轮被截取时，丢弃 continuation 并移除保留项的 thoughtSignature，另行保留未签名推理内容。 |
| E-REPLAY-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/native-provider-sdk.test.ts#case:executes%20one%20actual%20Runtime%20tool%20round%20and%20keeps%20native%20reasoning%20out%20of%20progress%20events` | 未截取的路径可以继续携带提供方原生信息，观察通道与模型回放的内容不同。 |
| E-REPLAY-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` · `src/ai/transport/sdkProtocol.ts#toSdkPrompt` | `test/native-provider-sdk.test.ts#case:executes%20one%20actual%20Runtime%20tool%20round%20and%20keeps%20native%20reasoning%20out%20of%20progress%20events` | 实际回合由受控 HTTP 响应驱动。运行时经提供方和传输层交付消息，不直接调用 SDK。 |
| E-REPLAY-05 | `src/ai/transport/sdkProtocol.ts#toSdkPrompt` → `src/ai/transport/sdkContinuation.ts#replaySdkContinuation` | `test/native-provider-sdk.test.ts#case:falls%20back%20to%20unsigned%20DeepSeek%20reasoning%20only%20when%20a%20rejected%20continuation%20still%20matches%20the%20current%20identity` | 拒绝续接后还要核对推理文本的原始连接，不能跨连接借用。 |
| E-REPLAY-06 | `src/ai/transport/sdkContinuation.ts#replaySdkContinuation` | `test/native-provider-sdk.test.ts#case:executes%20one%20actual%20Runtime%20tool%20round%20and%20keeps%20native%20reasoning%20out%20of%20progress%20events` | 回放有效时使用原生内容块，完整回放就不再重复追加助手正文。 |
| E-REPLAY-07 | `src/ai/transport/sdkProtocol.ts#toSdkPrompt` | `test/native-provider-sdk.test.ts#case:preserves%20the%20current%20assistant%20text%20when%20continuation%20coverage%20changed%3A%20%25s` | 覆盖范围发生变化时保留当前助手正文，不用旧内容覆盖它。 |

### 三条观察线索

| 看到的记录 | 在哪里决定 | 它不代表什么 |
| --- | --- | --- |
| `continuation_dropped`，原因 `truncated_calls` | 运行时截取本轮工具建议，并在历史写入前移除已有原生续接 | 被截去的建议从未因为这条日志而执行。 |
| `continuation_filtered` | 传输层发现身份、文本、工具投影或绑定不相符 | 当前正文和所有工具历史不一定一起丢失。 |
| `legacy_projection_unverified` | 旧记录缺少投影摘要 | 缺少摘要不等于已通过摘要校验。 |

DeepSeek 的未签名 `reasoningContent` 有单独分支。没有续接对象时允许沿用，存在对象但回放失败时必须仍满足同一提供方、模型和连接。已有部分回放时不重复追加推理。该规则不能推广到其他厂商的签名内容。

- 压缩提交参数后，区分保留推理文本和重复回放旧元数据。　`test/native-provider-sdk.test.ts#case:keeps%20DeepSeek%20reasoning%20for%20a%20knowledge%20submit%20round%20the%20agent%20compacted%2C%20without%20repeated%20warnings`
- 压缩后的历史按无原签名内容发送，区分 SDK 自身提示与 Agent 过滤日志。　`test/native-provider-sdk.test.ts#case:sends%20a%20compacted%20%24model%20round%20as%20unsigned%20history%3B%20only%20the%20Gemini%203%20SDK%20sentinel%20warning%20repeats%20per%20request`
- Claude 的请求重试由网关配置控制，核对 SDK 单次尝试行为。　`test/native-provider-sdk.test.ts#case:honors%20explicit%20Claude%20retry%20configuration%20while%20keeping%20SDK%20attempts%20single`
- 主提供方遇到限制时可以选用已配置的备用项。不能把正常的仅推理应答当成同一原因。　`test/ai-provider-probe-thinking.test.ts#case:still%20selects%20the%20configured%20fallback%20when%20the%20primary%20probe%20gets%20a%20provider%20restriction`

## 谁选择模型，谁核对请求参数

```mermaid
flowchart TB
  accTitle: 交接 · AiFactory · createProvider、configuration · detectProvider
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["AiFactory.ts · createProvider"]
  n1["configuration.ts · detectProvider"]
  n2["AgentRuntime.ts · callLLM"]
  n3["OpenAiProvider.ts · chatWithTools"]
  n4["AiProvider.ts · _gatewayChatWithTools"]
  n5["LLMGateway.ts · chatWithTools"]
  n6["ParameterGuard.ts · guard"]
  n0 -->|"E-T04-C1-01 按配置发现身份"| n1
  n2 -->|"E-T04-C1-02 运行时发起统一调用"| n3
  n4 -->|"E-T04-C1-03 门面进入网关"| n5
  n5 -->|"E-T04-C1-04 按模型约束参数"| n6
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| AiFactory.ts · createProvider | `src/ai/AiFactory.ts#createProvider`；声明或调用端口；动态实现的绑定条件见下表。 |
| configuration.ts · detectProvider | `src/ai/configuration.ts#detectProvider`；声明或调用端口；动态实现的绑定条件见下表。 |
| AgentRuntime.ts · callLLM | `src/agent/runtime/AgentRuntime.ts#callLLM`；声明或调用端口；动态实现的绑定条件见下表。 |
| OpenAiProvider.ts · chatWithTools | `src/ai/providers/OpenAiProvider.ts#chatWithTools`；声明或调用端口；动态实现的绑定条件见下表。 |
| AiProvider.ts · _gatewayChatWithTools | `src/ai/AiProvider.ts#_gatewayChatWithTools`；声明或调用端口；动态实现的绑定条件见下表。 |
| LLMGateway.ts · chatWithTools | `src/ai/gateway/LLMGateway.ts#chatWithTools`；声明或调用端口；动态实现的绑定条件见下表。 |
| ParameterGuard.ts · guard | `src/ai/guard/ParameterGuard.ts#guard`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T04-C1-01 | `src/ai/AiFactory.ts#createProvider` → `src/ai/configuration.ts#detectProvider` | `test/ai-configuration.test.ts#case:lets%20createProvider()%20discover%20the%20provider%20when%20ALEMBIC_AI_PROVIDER%3Dauto%20instead%20of%20rejecting%20the%20identity`；已读用例：无凭据断言 API_KEY_MISSING/provider=auto；配置 fixture 凭据后断言 OpenAiProvider，与 autoDetectProvider 模型一致，并验证显式 model 与 provider 优先。断言已定位，实际执行见页面证据。 | 没有显式 provider 且环境声明 auto 时，工厂调用 detectProvider；没有可用凭据抛 API_KEY_MISSING，有凭据时构造对应 Provider。显式 provider/model 仍优先；这不是按任务语义自动择模。 |
| E-T04-C1-02 | `src/agent/runtime/AgentRuntime.ts#callLLM` → `src/ai/providers/OpenAiProvider.ts#chatWithTools` | `test/openai-sdk.test.ts#case:runs%20a%20native%20SDK%20tool%20round%20through%20the%20actual%20AgentRuntime%20exactly%20once`；已读真实 AgentRuntime + OpenAiProvider fixture：断言宿主 execute 只调用一次、两次 HTTP body，第二轮包含第一次 Responses reasoning 的 item_reference。断言已定位，实际执行见页面证据。 | Runtime 在最终取消检查后，向注入 Provider 的 chatWithTools 传递已装配 messages、schemas、effectiveToolChoice、systemPrompt、预算参数与 abortSignal；内置 OpenAI Provider 进入门面 Gateway 路径。 |
| E-T04-C1-03 | `src/ai/AiProvider.ts#_gatewayChatWithTools` → `src/ai/gateway/LLMGateway.ts#chatWithTools` | `test/openai-sdk.test.ts#case:runs%20a%20native%20SDK%20tool%20round%20through%20the%20actual%20AgentRuntime%20exactly%20once`；同一端到端 fixture 通过实际内置 Provider/Gateway 完成工具回合；该测试覆盖调用接线，未逐项断言门面全部默认参数。断言已定位，实际执行见页面证据。 | 门面优先使用非空 opts.messages，否则构造一条 user 消息；把 toolSchemas 映射为 tools，补默认 choice、温度、maxTokens，并经惰性 Gateway 调用。 |
| E-T04-C1-04 | `src/ai/gateway/LLMGateway.ts#chatWithTools` → `src/ai/guard/ParameterGuard.ts#guard` | `test/LLMGateway.test.ts#case:filters%20model%20parameters%20before%20the%20native%20Anthropic%20request`；已读用例：要求不允许 temperature 的模型调用 native Anthropic SDK，断言实际请求 body 没有 temperature，文本与 usage 正常归一化。另已读 unsupported-toolCalling 用例断言仍发送 schemas 且只警告一次。断言已定位，实际执行见页面证据。 | Gateway 先用 ModelRegistry 解析 modelRef，再将 temperature/maxTokens/toolChoice/reasoningEffort 交给 ParameterGuard；过滤和钳制有诊断。模型声明不支持 toolCalling 只告警，不等同工具权限拒绝；明确 toolChoice=none 仍去掉 tools。 |

## 第一次请求失败后，哪一层决定重试

```mermaid
flowchart TB
  accTitle: 交接 · gateway/LLMGateway · runWithReliability、reliability · run
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["gateway/LLMGateway.ts · runWithReliability"]
  n1["reliability.ts · run"]
  n2["gateway/LLMGateway.ts · chatWithTools"]
  n3["OpenAiTransport.ts · chatWithTools"]
  n4["sdkProtocol.ts · sdkResponse"]
  n5["sdkContinuation.ts · captureSdkContinuation"]
  n0 -->|"E-T04-C2-01 单层重试与熔断"| n1
  n2 -->|"E-T04-C2-02 分派单次原生请求"| n3
  n3 -->|"E-T04-C2-03 验证模型工具提议"| n4
  n4 -->|"E-T04-C2-04 捕获原生续接"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| gateway/LLMGateway.ts · runWithReliability | `src/ai/gateway/LLMGateway.ts#runWithReliability`；声明或调用端口；动态实现的绑定条件见下表。 |
| reliability.ts · run | `src/ai/shared/reliability.ts#ReliabilityController.run`；声明或调用端口；动态实现的绑定条件见下表。 |
| gateway/LLMGateway.ts · chatWithTools | `src/ai/gateway/LLMGateway.ts#chatWithTools`；声明或调用端口；动态实现的绑定条件见下表。 |
| OpenAiTransport.ts · chatWithTools | `src/ai/transport/OpenAiTransport.ts#chatWithTools`；声明或调用端口；动态实现的绑定条件见下表。 |
| sdkProtocol.ts · sdkResponse | `src/ai/transport/sdkProtocol.ts#sdkResponse`；声明或调用端口；动态实现的绑定条件见下表。 |
| sdkContinuation.ts · captureSdkContinuation | `src/ai/transport/sdkContinuation.ts#captureSdkContinuation`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T04-C2-01 | `src/ai/gateway/LLMGateway.ts#runWithReliability` → `src/ai/shared/reliability.ts#ReliabilityController.run` | `test/openai-sdk.test.ts#case:lets%20the%20gateway%20retry%20one%20failed%20attempt%20without%20SDK%20retry%20multiplication`；已读用例：首个 fetch 返回 503，第二次成功，maxRetries=1 时断言文本为 done 且 fetch 恰好两次。断言已定位，实际执行见页面证据。 | Gateway 为每个 provider 复用 ReliabilityController，传入一次 transport 操作及调用方 abortSignal；重试/退避由该层持有，SDK 不再叠加隐藏重试。 |
| E-T04-C2-02 | `src/ai/gateway/LLMGateway.ts#chatWithTools` → `src/ai/transport/OpenAiTransport.ts#chatWithTools` | `test/LLMGateway.test.ts#case:applies%20the%20global%20timeout%20even%20when%20provider%20credentials%20are%20explicit`；已读用例：provider 显式 timeout=200ms，但 Gateway 全局 timeout=5ms；fixture fetch 等待 signal，断言真实 Gateway 调用以 after 5ms 超时拒绝。另真实 Runtime fixture 覆盖完整接线。断言已定位，实际执行见页面证据。 | Gateway 构造 TransportRequest 并在可靠性回调内调用 transport.chatWithTools；OpenAiTransport 按 apiStyle 选择 chat 或 responses，使用 sdkCallOptions 后由 runRequest 包住 SDK model.doGenerate。 |
| E-T04-C2-03 | `src/ai/transport/OpenAiTransport.ts#chatWithTools` → `src/ai/transport/sdkProtocol.ts#sdkResponse` | `test/openai-sdk.test.ts#case:records%20known%20usage%20when%20a%20completed%20model%20response%20contains%20an%20invalid%20tool%20call`；已读用例：模型完成但工具 arguments 是坏 JSON，断言 LLM_INVALID_TOOL_CALL、onUsage 一次且 totalTokens=15；另已读 malformed arguments 用例断言不发明空对象。断言已定位，实际执行见页面证据。 | SDK 成功返回后仍必须校验 JSON 参数是对象、callId 非空且唯一、工具属于本次 schemas、参数符合 schema，并拒绝 providerExecuted 或 none 下的工具提议；非法输出抛 LlmResponseError，保留已知 usage。 |
| E-T04-C2-04 | `src/ai/transport/sdkProtocol.ts#sdkResponse` → `src/ai/transport/sdkContinuation.ts#captureSdkContinuation` | `test/openai-sdk.test.ts#case:runs%20a%20native%20SDK%20tool%20round%20through%20the%20actual%20AgentRuntime%20exactly%20once`；已读 Runtime fixture 在第二次 Responses body 中断言原 reasoning item_reference；原生多 provider 测试另断言 reasoning/signature 不进入 progress。断言已定位，实际执行见页面证据。 | 响应先建立已验证的公共 text/toolCalls 投影，再捕获续接。Responses 保存 reasoning item id；Google/Claude/DeepSeek 保存有序 text/reasoning/tool parts 和必要签名，并绑定投影摘要。 |

## 把上一轮答复带回模型之前，先验证哪些内容

```mermaid
flowchart TB
  accTitle: 交接 · sdkProtocol · toSdkPrompt、sdkContinuation · replaySdkContinuation
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["sdkProtocol.ts · toSdkPrompt"]
  n1["sdkContinuation.ts · replaySdkContinuation"]
  n0 -->|"E-T04-C3-01 核验后回放"| n1
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| sdkProtocol.ts · toSdkPrompt | `src/ai/transport/sdkProtocol.ts#toSdkPrompt`；声明或调用端口；动态实现的绑定条件见下表。 |
| sdkContinuation.ts · replaySdkContinuation | `src/ai/transport/sdkContinuation.ts#replaySdkContinuation`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T04-C3-01 | `src/ai/transport/sdkProtocol.ts#toSdkPrompt` → `src/ai/transport/sdkContinuation.ts#replaySdkContinuation` | `test/openai-sdk.test.ts#case:does%20not%20replay%20stored%20reasoning%20across%20different%20provider%20connections`；已读用例：同模型改用另一个 baseURL 后续接，断言第二个请求不含旧 reasoning item_reference。未执行；投影篡改分支本轮只读源码，不额外声称执行证明。 | 下一轮 assistant 消息先校验 provider/model/connection 与 projectionHash；不匹配则过滤原生元数据并诊断。旧无 hash 续接只保留身份/范围检查并警告；DeepSeek 未签名 reasoning 的兼容回退只在相同身份范围内。 |

## 探针与fallback真实分叉

```mermaid
flowchart TB
  accTitle: Provider探测与fallback
  accDescr: 调用边与返回判定分别写明；连通性不等于业务工具成功。
  n0["Factory选择主Provider"]
  n1["Provider probe"]
  n2["独立probe Gateway"]
  n3["完整应答证据"]
  n4["保留主Provider或构造fallback"]
  n0 -->|"E-T04-PROBE-01 轻量探测"| n1
  n1 -->|"E-T04-PROBE-02 零重试完整回执"| n2
  n2 -->|"E-T04-PROBE-03 响应返回后判据"| n3
  n3 -->|"E-T04-PROBE-04 布尔结论或错误分类"| n4
```

### 本图术语说明

| 节点／术语 | 含义与范围 |
| --- | --- |
| Factory选择主Provider | `src/ai/AiFactory.ts#getProviderWithFallback` |
| Provider probe | `src/ai/AiProvider.ts#AiProvider.probe` |
| 独立probe Gateway | `src/ai/gateway/LLMGateway.ts#LLMGateway.chatWithTools` |
| 完整应答证据 | `src/ai/AiProvider.ts#probeResponseEvidence` |
| 保留主Provider或构造fallback | `src/ai/AiFactory.ts#getProviderWithFallback` |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T04-PROBE-01 | `src/ai/AiFactory.ts#getProviderWithFallback` → `src/ai/AiProvider.ts#AiProvider.probe` | `test/ai-provider-probe-thinking.test.ts#case:%24id%20probe%20resolves%20true%20for%20a%20billed%20reasoning-only%20response`；断言已定位，实际执行见页面证据。 | 调用probe布尔结果参与决策，不再只等待返回。 |
| E-T04-PROBE-02 | `src/ai/AiProvider.ts#AiProvider.probe` → `src/ai/gateway/LLMGateway.ts#LLMGateway.chatWithTools` | `test/ai-provider-probe-thinking.test.ts#case:%24id%20probe%20resolves%20true%20for%20a%20billed%20reasoning-only%20response`；断言已定位，实际执行见页面证据。 | 内置Provider单条ping无工具请求；deadline与caller signal合成，独立于业务可靠性状态。 |
| E-T04-PROBE-03 | `src/ai/AiProvider.ts#AiProvider.probe` → `src/ai/AiProvider.ts#probeResponseEvidence` | `test/ai-provider-probe-thinking.test.ts#case:resolves%20false%20with%20a%20diagnostic%20when%20a%20successful%20response%20carries%20no%20evidence%20at%20all`；断言已定位，实际执行见页面证据。 | 这是数据返回后的判定关系：可见文本、工具、推理、用量或截断任一成立即true。 |
| E-T04-PROBE-04 | `src/ai/AiFactory.ts#getProviderWithFallback` → `src/ai/AiFactory.ts#isGeoOrProviderError` | `test/ai-provider-probe-thinking.test.ts#case:still%20selects%20the%20configured%20fallback%20when%20a%20successful%20primary%20probe%20carries%20no%20evidence`；`test/ai-provider-probe-thinking.test.ts#case:warns%20with%20a%20summary%20when%20every%20configured%20fallback%20fails%20to%20construct%20and%20the%20primary%20is%20retained`；断言已定位，实际执行见页面证据。 | false或provider限制进fallback；暂时错误保留主Provider。候选只构造，全部构造失败明确warn后保留主Provider。 |

## 永久集成缺陷的停止点

`src/ai/AiProvider.ts#AiProvider.chatWithTools` 的基类实现只记录工具数/消息数然后拒绝；错误在Gateway之前发生，既不使用纯文本chat替代，也不进入可靠性控制器。`src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM`收到合同错误后由循环分类为runtime_defect；并发取消优先于该分类。

`test/agent-runtime-provider-contract-defect.test.ts#case:terminates%20a%20%25s%20run%20once%2C%20without%20the%202000ms%20retry%2C%20as%20runtime_defect`（user/system展开项）断言只调用一次、没有2000ms等待、aiErrorCount=0、forcedSummary=false且诊断为provider_contract_violation；`test/agent-runtime-provider-contract-defect.test.ts#case:keeps%20abort%20precedence%20when%20the%20contract%20violation%20races%20a%20cancelled%20run`固定取消优先；`test/agent-runtime-provider-contract-defect.test.ts#case:keeps%20the%202-strike%20retry%20for%20an%20ordinary%20provider%20error`是临时错误对照。断言已定位，实际执行见页面证据。
