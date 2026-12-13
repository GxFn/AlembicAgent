---
schemaVersion: 1
diagramId: 13-receipt-and-recovery
topic: "13"
title: 回执回程与停止边界
viewType: recovery
truthKind: current-code
reviewDepth: L4
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/toolPipeline/accessGates.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/agent/runtime/MessageAdapter.ts
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/toolPipeline/runtimeBridge.ts
  - src/agent/runtime/toolReceipt.ts
  - src/agent/service/AgentService.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/router.ts
testPaths:
  - test/runtime-efficiency.test.ts
  - test/runtime-bridge-private-fields.test.ts
  - test/agent-lifecycle.test.ts
  - alembic-agent-architecture-atlas/test/pilot.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:a9ae14c6197f522637dece96313146963eec0781257f321145fdc96ccc6239cd
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 回执回程与停止边界

如果用户只收到一句简短的回复，可从回执往回查。工具有没有返回、回执有没有保存、模型实际看到了多少，以及整个运行以什么状态结束，分别由不同记录回答。

[样板起点](overview.md) · [发起工具调用](call-flow.md)

工具执行完毕只走完了请求的一半。回程保留真实状态与身份，再投影给模型，并写入 Service 的结果。管线提前拒绝时没有 Router 信封，但仍有工具调用记录和 blockedTools 诊断。

## 一条工具记录能证明处理器已经执行吗？

不能只数 `toolCalls.length`。同一批模型建议在当前循环里按 `activeCalls` 的顺序逐项等待，批内共享输出预算。宿主路由的队列和并行子任务是另外两层调度。收到开始事件、调用宿主、保存回执和写入模型消息发生在不同位置。

```mermaid
flowchart TB
  accTitle: 哪些路径可以产生工具历史
  accDescr: 请求可以在到达路由前被拒绝，也可以先返回再在观察阶段报错。
  gate["运行时检查"]
  route["宿主路由"]
  adapter["适配器组装回执"]
  observe["管道后处理"]
  history["运行时工具历史"]
  no["本次未获得路由回执"]
  failed["保留回执并终止"]
  gate -->|"E-T13-R1-04 检查放行"| route
  gate -->|"E-T13-R1-05 执行前拒绝"| no
  no -->|"E-T13-R1-06 返回拒绝记录"| history
  route -->|"E-T13-R1-01 返回执行状态"| adapter
  adapter -->|"E-T13-R1-02 登记可用回执"| observe
  observe -->|"E-T13-R1-03 正常返回"| history
  observe -->|"E-T13-R1-07 后处理抛错"| failed
```

### 本图术语说明

| 位置 | 实际发生的事 |
| --- | --- |
| 执行前钩子 | 先发布进度和工具开始事件，再等待可阻止调用的钩子。钩子明确拒绝时，运行时自行构造失败观察，跳过整个工具管道。 |
| 管道内检查 | before 中间件返回 blocked 或可复用结果时跳过执行器，仍按注册顺序进入 after。非阻断短路只有显式标记才计为缓存命中。 |
| 路由回执 | 实际接入的适配器还可在处理器之前拒绝调用。拿到路由编号也无法单独证明文件或数据库已经修改。 |
| 后处理失败 | 引擎按原异常、上下文和调用身份保存结果。运行时只能领取自己的记录一次，补入已确认历史后重新抛错。 |


| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T13-R1-01 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:partial%3A%20one%20missing%20file%20preserves%20the%20successful%20read%20in%20a%20partial%20envelope`。批读中有一个文件缺失时信封标为 partial，保留另一份文件的内容。 | 执行状态随结果返回。批读部分失败仍可保留成功项。 |
| E-T13-R1-02 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/agent/runtime/toolPipeline/runtimeBridge.ts#recordExecutedEnvelope` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`。间接证据。服务记录一份调用信封并保留不受信任文本标记，没有单独观测内部诊断写入。 | 模型边界先处理约定的私有字段，再记录回执和诊断。 |
| E-T13-R1-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/toolReceipt.ts#createToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-after%3A%20confirmed%20receipt%20survives%20interruption%20before%20the%20next%20turn`。确认回执后中断，模型仅请求一次，工具的成功回执仍保留。 | 正常路径把同一个条目写入本次循环和运行级历史。 |
| E-T13-R1-04 | `src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 样板确认一次路由调用和一次真实文件读取。 |
| E-T13-R1-05 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/agent-lifecycle.test.ts#case:honors%20an%20asynchronous%20tool%20blocking%20hook%20before%20the%20router` | 异步钩子作出决定后才允许继续，拒绝时没有路由调用。 |
| E-T13-R1-06 | `src/agent/runtime/toolPipeline/engine.ts#normalizeBlockedResult` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/runtime-efficiency.test.ts#case:makes%20the%20runtime%20receipt%20and%20PCV%20read%20a%20success-shaped%20blocked%20verdict%20as%20failure` | 管道将外观看似成功的阻断结果归为失败，运行记录不能把它算成成功。 |
| E-T13-R1-07 | `src/agent/runtime/toolPipeline/engine.ts#takeToolPipelineFailure` · `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/agent-lifecycle.test.ts#case:retains%20the%20returned%20host%20receipt%20when%20default%20%25s%20postprocessing%20fails` | after 已拿到结果再失败时保留本次回执，不重发成功通知，不再进入正常模型回程。 |

### 看不到信封时如何继续查

| 可见证据 | 能确认的边界 |
| --- | --- |
| `TOOL_REQUEST_ASSEMBLY_FAILED` | 本次请求未装好，还没有调工具路由。 |
| `TOOL_HOST_DISPATCH_CANCELLED` | 装配后最后一次取消检查已命中，未派发。 |
| `TOOL_HOST_EXECUTION_FAILED` | 只能定位到路由调用及同一个异常捕获范围，里面还包括回执清理、诊断登记和投影。即使提示写的是“没有返回回执”，也不能据此断言没有写入。 |
| `TOOL_POSTPROCESSING_FAILED` | 已持有结果的 after 或末尾计量失败，保留确认记录，停止正常回程。 |

以上只描述实际代码路径，不能把错误码当成自动重试许可。检查 `src/agent/runtime/toolPipeline/engine.ts#executeToolPipeline`、`src/agent/runtime/toolPipeline/runtimeBridge.ts#executeRuntimeToolCall`。

## 模型下一轮究竟能看到什么？

```mermaid
flowchart TB
  accTitle: 历史条目如何变成下一轮消息
  accDescr: 工具历史和模型文本分开保留，服务另行分类。
  h["已确认工具条目"]
  text["按配额整理的文本"]
  message["配对的工具消息"]
  model["下一轮模型输入"]
  finish["运行结果"]
  service["服务状态"]
  h -->|"E-T13-R2-01 优先使用可用正文"| text
  text -->|"E-T13-R2-03 按模型编号追加"| message
  message -->|"E-T13-R2-04 循环继续时发送"| model
  h -->|"E-T13-R2-05 返回已知历史"| finish
  finish -->|"E-T13-R2-02 分开归类"| service
```

### 本图术语说明

| 层次 | 阅读方法 |
| --- | --- |
| 工具条目 | 保留工具名、参数、结果、可选信封与耗时。结果和信封进入历史前可能已做模型边界清理。 |
| 模型文本 | 有效信封取 text，再受单工具和剩余字符配额约束。信封结构不合格时会记录 `TOOL_ENVELOPE_SHAPE_REJECTED`，仅从自有数据属性读取字符串 text，取不到才走原值投影。 |
| 读取视图 | `code.read` 有信封且最终文本与安全读取的原文本不一致时，使旧读取视图失效。裁剪后的展示文本不能证明模型仍能看到完整文件。 |


| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T13-R2-01 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/toolReceipt.ts#projectToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:partial%3A%20one%20missing%20file%20preserves%20the%20successful%20read%20in%20a%20partial%20envelope`。验证模型消息同时保留有效内容和缺失文件信息。未覆盖配额截断时的视图失效。 | 工具历史与模型显示文本分别保留，二者不要求逐字相同。 |
| E-T13-R2-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` → `src/agent/service/AgentService.ts#inferRunStatus` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:timeout%3A%20owned%20deadline%20returns%20a%20timeout%20without%20fabricating%20a%20receipt`。挂起模型触发运行期限，服务返回 timeout，工具历史为空。 | 服务状态由运行返回或错误分类得到，不按最后一项工具的 ok 决定。 |
| E-T13-R2-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.appendToolResult` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 附加消息使用模型原始调用编号。 |
| E-T13-R2-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` · `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.toMessages` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 第二次请求中可以按原编号找到包含文件内容的工具消息。 |
| E-T13-R2-05 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` · `src/agent/service/AgentService.ts#AgentService.run` | `test/agent-lifecycle.test.ts#case:keeps%20confirmed%20tool%20receipts%20when%20cancellation%20interrupts%20a%20later%20model%20request` | 后续模型等待被取消时，工具历史仍保留明确完成的部分。 |

- 阻断结果缺失时生成明确的失败负载。　`test/runtime-efficiency.test.ts#case:projects%20a%20blocked%20%25s%20verdict%20without%20result%20as%20a%20failure%20instead%20of%20throwing`
- 跳过执行器不自动记为缓存命中。　`test/runtime-efficiency.test.ts#case:counts%20a%20non-blocked%20short%20circuit%20as%20a%20cache%20hit%20only%20when%20the%20middleware%20declares%20it`
- 失败结果不应进入可复用缓存，下一次调用仍可到达宿主。　`test/runtime-efficiency.test.ts#case:retries%20the%20host%20after%20a%20%24label%20failure%20instead%20of%20caching%20it`
- 看起来近似私有字段的业务字段仍保留。　`test/runtime-bridge-private-fields.test.ts#case:keeps%20business%20fields%20whose%20names%20only%20resemble%20private%20fields`
- 模型边界不会把任意非 JSON 文本当成结构化对象清理。　`test/runtime-bridge-private-fields.test.ts#case:keeps%20plain%2C%20non-JSON%20text%20untouched`

## 六种条件，结果分别停在哪里？

每条箭头表示一项独立测试的条件与结果。行号定位到真实声明和整条用例。步骤内部的先后次序仍需对照实现，六项记录没有合并成一条生产轨迹。

```mermaid
flowchart LR
  accTitle: 文件问答的六种可观察结果
  accDescr: 从每个条件追到独立断言，分清第二轮、回执与服务状态。
  c1["读取成功"]
  r1["第二轮有原文"]
  c1 -->|"E-READ-01 断言"| r1
  c2["请求被拒绝"]
  r2["第二轮有拒绝消息"]
  c2 -->|"E-READ-02 断言"| r2
  c3["回执后取消"]
  r3["已读取，未发第二轮"]
  c3 -->|"E-READ-03 断言"| r3
  c4["部分读取"]
  r4["第二轮有内容和错误"]
  c4 -->|"E-READ-04 断言"| r4
  c5["预检取消"]
  r5["未建运行实例"]
  c5 -->|"E-READ-05 断言"| r5
  c6["模型超时"]
  r6["首轮未完成"]
  c6 -->|"E-READ-06 断言"| r6
```

### 本图术语说明

| 术语 | 说明 |
| --- | --- |
| 第二轮 | 脚本提供方第二次收到的请求，直接检查消息内容。 |
| 成功信封 | 适配器对一次工具结果的记录。对照取消分支，已经完成的读取仍然保留。 |

| 编号 | 代码依据 | 测试依据 | 断言范围 |
| --- | --- | --- | --- |
| E-READ-01 | `src/agent/runtime/MessageAdapter.ts#SimpleArrayAdapter.appendToolResult` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 模型调用两次。第二次请求中对应原调用标识的工具消息含 answer = 42。路由信封的标识与模型调用标识不同。 |
| E-READ-02 | `src/agent/runtime/toolPipeline/accessGates.ts#allowlistGate` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:denied%3A%20an%20unadvertised%20tool%20never%20reaches%20the%20host%20router` | 提议的是未列出的终端工具。执行上下文和路由调用均为零。第二次请求包含按 pilot-denied 配对的拒绝，结果没有路由信封。 |
| E-READ-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-after%3A%20confirmed%20receipt%20survives%20interruption%20before%20the%20next%20turn` | 运行历史中保留一个成功信封。宿主在工具回调中请求取消，服务返回 aborted，模型只调用一次。 |
| E-READ-04 | `src/agent/runtime/toolReceipt.ts#projectToolReceipt` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:partial%3A%20one%20missing%20file%20preserves%20the%20successful%20read%20in%20a%20partial%20envelope` | 服务成功，信封为 partial。第二轮同一工具消息里同时包含 42、缺失的文件名和错误提示。 |
| E-READ-05 | `src/agent/service/AgentService.ts#AgentService.run` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-before%3A%20preflight%20cancellation%20skips%20builder%2C%20model%20and%20router` | 运行状态为 aborted，未调用构建器、模型或工具路由，工具记录为空。 |
| E-READ-06 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:timeout%3A%20owned%20deadline%20returns%20a%20timeout%20without%20fabricating%20a%20receipt` | 运行状态为 timeout，只请求一次模型，没有路由调用或工具记录。 |

## 两层状态并列读取

| 场景 | Service | 工具记录／信封 | 定位的断言 |
| --- | --- | --- | --- |
| 成功 | success | success 信封 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` |
| 白名单拒绝后文本结束 | success | 第二轮有拒绝消息，无 Router 信封 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:denied%3A%20an%20unadvertised%20tool%20never%20reaches%20the%20host%20router` |
| 开工前取消 | aborted | 零工具记录 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-before%3A%20preflight%20cancellation%20skips%20builder%2C%20model%20and%20router` |
| 回执后取消 | aborted | success 信封保留 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-after%3A%20confirmed%20receipt%20survives%20interruption%20before%20the%20next%20turn` |
| 模型端口挂起 | timeout | 零工具记录 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:timeout%3A%20owned%20deadline%20returns%20a%20timeout%20without%20fabricating%20a%20receipt` |
| 读文件部分失败 | success | partial 信封，成功内容保留 | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:partial%3A%20one%20missing%20file%20preserves%20the%20successful%20read%20in%20a%20partial%20envelope` |

执行状态以[样板回执](../../evidence/pilot.json)的源码和测试摘要为准。该测试使用脚本化 provider；没有验证真实服务商、外部宿主入口、终端沙箱或 Core 持久化。

## 恢复时先确定已有事实

1. Service 预检未开工：没有 Runtime 和工具副作用，重新发起前由上层重新确认输入与期限。
2. 已有确认回执：保留 toolCalls、usage 与原状态；取消并不撤销已经发生的操作。
3. 工具写入已开始而宿主未给确认：需要宿主／Core 的读回能力；本样板只读临时文件，未证明该写入恢复链。
4. scope release 清理缓存／读视图，不是事务回滚。下一次运行必须获得新的执行身份。


宿主 `releaseScope` 是可选端口；本 pilot 没有注入它，未验证真实宿主资源清理。

以上为当前用例定位；执行状态、源码输入指纹与失败观察分别见页面证据。Runtime已不回写渠道，宿主接收result.reply后负责投递；工具确认回执不随通知失败自动重跑。
