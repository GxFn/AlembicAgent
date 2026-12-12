---
schemaVersion: 1
diagramId: 05-tool-contracts-calls
topic: "05"
title: 工具契约与目录 · 真实调用
viewType: call-flow
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/tools/runtime/admission.ts
  - src/agent/profiles/presets/index.ts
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
  - src/tools/runtime/parameters.ts
  - src/tools/runtime/registry.ts
  - src/tools/runtime/router.ts
  - src/tools/runtime/selection.ts
testPaths:
  - test/tool-runtime-contract.test.ts
  - alembic-agent-architecture-atlas/test/pilot.test.ts
  - test/tool-availability.test.ts
  - test/tool-schema-projection.test.ts
  - test/tool-system.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:0e9a4e67a9805b863ad447aea4d193be0fa339176e1c14e8eb0c0e1a26b32d5f
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 工具契约与目录 · 真实调用

先从可见说明追到允许的动作集合，再沿真实请求看参数校验与排队后复查。

[职责与边界](overview.md) · [直接依赖](file-dependency.md)

图中调用边经实现正文核对；AST只用于符号定位。接口／注入对象是调用端口，不据此推定所有宿主实现相同。测试表记录已定位的精确声明和断言边界；实际执行、展开后的参数化用例身份及当前输入一致性见页面证据。

## 同一项调用，为什么要检查三次？

设想两个窗口同时提交知识管理请求。甲正在更新记录，乙的拒绝操作排进队列。此时宿主收回乙的权限。如果只在列出工具时检查，乙会拿着旧许可继续工作。自带适配器和路由因此在三个时点重新判断。

```mermaid
flowchart TB
  accTitle: 同一请求的三次准入和两个等待边界
  accDescr: 展示目录之外，先在宿主创建前检查，再在排队前和获得位置后复查。
  pre["适配器解析与预检"]
  make["分配宿主上下文"]
  queue["路由检查并排队"]
  final["刷新可用性与权限"]
  run["调用处理器"]
  stop["未进入处理器"]
  pre -->|"E-ADMIT-01 初次拒绝"| stop
  pre -->|"E-ADMIT-02 初次允许"| make
  make -->|"E-ADMIT-03 复制参数再检查"| queue
  queue -->|"E-ADMIT-04 排队中取消"| stop
  queue -->|"E-ADMIT-05 获得位置"| final
  final -->|"E-ADMIT-06 已撤回权限"| stop
  final -->|"E-ADMIT-07 仍允许且未取消"| run
```

### 本图术语说明

| 时点 | 能看到的控制信息 |
| --- | --- |
| 适配器预检 | 已解析的调用、请求上的运行信息和首次宿主可用性。拒绝时不调用上下文工厂。 |
| 路由排队前 | 已分配的上下文和受控参数副本。路由会先复制工具、动作、参数，再按真实动作决定调度模式。 |
| 获得位置后 | 可用性端口存在时重新读取，重新判断动作和参数，构建受限注册表。进入处理器前再次检查取消。 |



| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-ADMIT-01 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` | `test/tool-availability.test.ts#case:rejects%20malformed%20%24source%20%24kind%20before%20host%20allocation%20or%20writes` | 无效的显式授权合同在资源分配与写入之前被拒绝。 |
| E-ADMIT-02 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolContextFactoryContract.create` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 真实组合样板只分配一次临时文件上下文。 |
| E-ADMIT-03 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/router.ts#ToolRouter.explain` | 间接覆盖：`test/tool-availability.test.ts#case:rechecks%20changed%20%25s%20action%20permissions%20when%20a%20queued%20writer%20gains%20its%20slot`。对照排队前后权限，未断言每次参数复制的对象身份。 | 固定本次参数，保留运行时授权与宿主端口的活引用。 |
| E-ADMIT-04 | `src/tools/runtime/router.ts#ToolRouter.schedule` | `test/tool-runtime-contract.test.ts#case:does%20not%20execute%20a%20queued%20mutation%20after%20cancellation` | 排队中取消的变更不调用处理器。 |
| E-ADMIT-05 | `src/tools/runtime/router.ts#ToolRouter.execute` | `test/tool-availability.test.ts#case:refreshes%20host%20availability%20after%20a%20queued%20call%20gains%20its%20execution%20slot` | 取得调度位置后重新请求宿主可用性，不复用申请排队时的快照。 |
| E-ADMIT-06 | `src/tools/runtime/router.ts#ToolRouter.explain` | `test/tool-availability.test.ts#case:rechecks%20changed%20%25s%20action%20permissions%20when%20a%20queued%20writer%20gains%20its%20slot` | 等待期间分别撤销路由能力或运行时授权，后续拒绝操作没有执行。 |
| E-ADMIT-07 | `src/tools/runtime/router.ts#ToolRouter.execute` · `src/tools/runtime/registry.ts#CODE_SPEC` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service` | 成功样板通过检查后实际读取临时文件。 |

### 哪些请求需要排队？

以下范围限于同一个 `ToolRouter` 实例。一次模型回合的建议由运行时顺序处理。下表描述多个请求同时到达共享路由时的排队规则。

| 动作模式 | 当前注册表示例 | 实际约束 |
| --- | --- | --- |
| `parallel` | code.read、knowledge.search | 可以和其他允许的工作并行，仍受当前独占与同工具 single 限制。 |
| `single` | terminal.exec、knowledge.submit、knowledge.manage | 按工具名隔离。submit 和 manage 共享 knowledge 这个键。等待同一工具时，不相关工具可以先行。 |
| `exclusive` | code.write | 等其他活跃调用结束。队列扫描遇到仍在等待的独占项会停下，不继续放行它后面的普通项。 |

`ToolRouter.drain` 中的 single 冲突会继续扫描后面的请求，因此不能把整个队列描述为严格先进先出。处理器完成和拒绝路径都要释放已经取得的位置。这里没有跨进程互斥的保证。

代码依据为 `src/tools/runtime/router.ts#ToolRouter.drain`、`src/tools/runtime/registry.ts#TERMINAL_SPEC` 和 `src/tools/runtime/registry.ts#KNOWLEDGE_SPEC`。

### 查错时区分三个原因

1. 参数值与动作定义不符会在 discover 阶段被拒绝。若是工具自身的参数定义无法编译，路由会归为工具不可用，反复修改参数没有意义。
2. 授权范围不允许时，先核对当前阶段和声明的动作。没有显式收窄、明确禁用和通配授权不同。
3. 等待期间可用性查询本身抛错是宿主端口故障，不能理解成“查询成功但服务没有数据”。

- 缺省、自有键、通配和空集保持各自语义。　`test/tool-availability.test.ts#case:preserves%20wildcard%2C%20empty%2C%20and%20own-key%20semantics%20for%20valid%20%25s%20contracts`
- 排队后可用性重读抛错，按宿主上下文失败归类。　`test/tool-runtime-contract.test.ts#case:tags%20an%20availability%20re-read%20failure%20after%20scheduling%20as%20a%20host%20context%20failure`

### 未进入处理器时，怎样读错误码？

只有由 `toolAdmissionFailure` 生成的拒绝，才按下表读取 `writeState: not-started` 和 `requiresReadback: false`。更早的解析错误、取消、宿主端口抛错及处理器内部失败都有自己的返回路径。

| 决策阶段 | 业务错误码 | 下一处核对点 |
| --- | --- | --- |
| discover | `TOOL_CALL_INVALID` | 动作和输入形状。参数值无法通过已经编译的 schema 时先查调用方。 |
| approve | `TOOL_ACTION_DENIED` | 阶段允许集合、能力允许集合及受限操作。 |
| execute | `TOOL_UNAVAILABLE` | 宿主服务、参数可用范围或工具 schema 本身的编译错误。 |

请求参数、权限和服务也有不同的寿命。路由复制本次参数，把当前允许的注册表视图交给处理器。排队后的检查仍读实际授权和可用性。参见 `src/tools/runtime/admission.ts#toolAdmissionFailure` 和 `src/tools/runtime/router.ts#ToolRouter.execute`。

- 进入处理器时收到受限视图，保留真正的动作处理器。　`test/tool-runtime-contract.test.ts#case:passes%20an%20immutable%20registry%20view%20with%20the%20actual%20handler%20and%20preserves%20execution%20errors`

## 给模型的动作清单怎样生成

```mermaid
flowchart TB
  accTitle: 交接 · schemaQuery · queryToolSchemas、RuntimeCapabilityCatalog · querySchemas
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["schemaQuery.ts · queryToolSchemas"]
  n1["RuntimeCapabilityCatalog.ts · querySchemas"]
  n2["selection.ts · createToolRegistryView"]
  n3["registry.ts · projectRegistrySchemas"]
  n4["ToolRouterAdapter.ts · executeCall"]
  n5["router.ts · explain"]
  n0 -->|"E-T05-C1-01 查询当前目录"| n1
  n1 -->|"E-T05-C1-02 合成受限注册表"| n2
  n1 -->|"E-T05-C1-03 投影模型 schema"| n3
  n4 -->|"E-T05-C1-04 先准入再分配上下文"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| schemaQuery.ts · queryToolSchemas | `src/tools/catalog/schemaQuery.ts#queryToolSchemas`；声明或调用端口；动态实现的绑定条件见下表。 |
| RuntimeCapabilityCatalog.ts · querySchemas | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas`；声明或调用端口；动态实现的绑定条件见下表。 |
| selection.ts · createToolRegistryView | `src/tools/runtime/selection.ts#createToolRegistryView`；声明或调用端口；动态实现的绑定条件见下表。 |
| registry.ts · projectRegistrySchemas | `src/tools/runtime/registry.ts#projectRegistrySchemas`；声明或调用端口；动态实现的绑定条件见下表。 |
| ToolRouterAdapter.ts · executeCall | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall`；声明或调用端口；动态实现的绑定条件见下表。 |
| router.ts · explain | `src/tools/runtime/router.ts#ToolRouter.explain`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T05-C1-01 | `src/tools/catalog/schemaQuery.ts#queryToolSchemas` → `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` | `test/tool-schema-projection.test.ts#case:uses%20querySchemas%20directly%20and%20enforces%20its%20effective%20actions%20before%20calling%20an%20external%20host`；断言 querySchemas 调用一次、旧 mixed 方法零调用；仅 code.read 到达宿主，graph 与未开放 action 进入 blockedTools。 | 现代端口分支实际调用 catalog.querySchemas(portQuery)，随后仍按调用前 selection 快照收窄；此边指向默认 runtime catalog 实现，旧宿主另走兼容探测。 |
| E-T05-C1-02 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` → `src/tools/runtime/selection.ts#createToolRegistryView` | `test/tool-schema-projection.test.ts#case:returns%20one%20effective%20action%20set%20and%20narrows%20available%20management%20branches`；断言 graph 被移除，knowledge.manage 只广告 update，原 registry 仍含 publish，allowedTools 冻结。 | 传入 TOOL_REGISTRY、query.selection 与规范 availability，返回只包含有效动作/operation 的视图。 |
| E-T05-C1-03 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` → `src/tools/runtime/registry.ts#projectRegistrySchemas` | `test/tool-schema-projection.test.ts#case:projects%20action-level%20allowlists%20into%20provider-visible%20schemas`；knowledge schema 的 action 仅 submit，必需字段与 reasoning/content 保留；meta 仅 review。 | 对受限 view 生成 provider schema；单 action 展开参数，多 action 使用 envelope；同一结果携带 allowedTools。 |
| E-T05-C1-04 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/router.ts#ToolRouter.explain` | `test/tool-availability.test.ts#case:explains%20the%20same%20capability%20rejection%20as%20execute%20without%20allocating%20a%20context`；同一禁止的 graph.overview 在 explain/execute 中一致拒绝；create 与 getOverview 均零调用。 | parse 与 availability 后调用 explain；不允许时返回 admission failure，不调用 contextFactory.create。 |

## 参数与动作在何时真正获准

```mermaid
flowchart TB
  accTitle: 交接 · runtime/router · explain、parameters · validateToolParameters
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["runtime/router.ts · explain"]
  n1["parameters.ts · validateToolParameters"]
  n2["adapter/ToolRouterAdapter.ts · executeCall"]
  n3["runtime/router.ts · execute"]
  n4["adapter/ToolRouterAdapter.ts · toEnvelope"]
  n5["result.ts · normalizeToolResultContent"]
  n0 -->|"E-T05-C2-01 校验动作参数"| n1
  n2 -->|"E-T05-C2-02 进入真实调度"| n3
  n4 -->|"E-T05-C2-03 保留执行真值并安全序列化"| n5
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| runtime/router.ts · explain | `src/tools/runtime/router.ts#ToolRouter.explain`；声明或调用端口；动态实现的绑定条件见下表。 |
| parameters.ts · validateToolParameters | `src/tools/runtime/parameters.ts#validateToolParameters`；声明或调用端口；动态实现的绑定条件见下表。 |
| adapter/ToolRouterAdapter.ts · executeCall | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall`；声明或调用端口；动态实现的绑定条件见下表。 |
| runtime/router.ts · execute | `src/tools/runtime/router.ts#ToolRouter.execute`；声明或调用端口；动态实现的绑定条件见下表。 |
| adapter/ToolRouterAdapter.ts · toEnvelope | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope`；声明或调用端口；动态实现的绑定条件见下表。 |
| result.ts · normalizeToolResultContent | `src/tools/kernel/result.ts#normalizeToolResultContent`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T05-C2-01 | `src/tools/runtime/router.ts#ToolRouter.explain` → `src/tools/runtime/parameters.ts#validateToolParameters` | `test/tool-availability.test.ts#case:keeps%20safe-integer%20admission%20for%20the%20review%20queue%20limit%20before%20host%20allocation`；超过 MAX_SAFE_INTEGER 的 review-queue limit 返回 TOOL_CALL_INVALID/writeState=not-started，宿主 context 和 reader 零调用。 | Ajv 参数校验在 capability、stage、availability 判断之前执行；schema 编译失败与模型参数不匹配使用不同准入阶段/状态。 |
| E-T05-C2-02 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.executeCall` → `src/tools/runtime/router.ts#ToolRouter.execute` | `test/tool-availability.test.ts#case:refreshes%20host%20availability%20after%20a%20queued%20call%20gains%20its%20execution%20slot`；测试先占用 management slot，再撤销第二个 queued reject operation；第一个成功、第二个失败，排队许可不能沿用。 | Adapter 将 host context 与 request.runtime/signal 合并后执行 router；router 快照调用参数、调度 slot，并再次读取 availability 后才调用 action.handler。 |
| E-T05-C2-03 | `src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` → `src/tools/kernel/result.ts#normalizeToolResultContent` | `test/tool-system.test.ts#case:keeps%20an%20over-wide%20confirmed%20publish%20complete%20in%20the%20canonical%20envelope`；11,000 元素的 confirmed publish 保留 success/完整 canonical data；普通显示投影另报 TOOL_RESULT_DISPLAY_LIMIT。 | 先采用 result._meta.resultStatus，再对 data 做 JSON 安全化；规范信封不使用普通显示投影的 4096 节点预算，不能因宽数据把已确认写入改为失败。 |

## 存储目录、schema投影与执行查表

```mermaid
flowchart TB
  accTitle: 当前目录与执行边界
  accDescr: 继承、读取与执行是不同关系；不存在从manifest目录取router的箭头。
  n0["manifest目录"]
  n1["父类投影"]
  n2["runtime schema目录"]
  n3["运行时动作注册"]
  n4["真实handler分发"]
  n0 -->|"E-T05-CATALOG-01 继承投影"| n1
  n2 -->|"E-T05-CATALOG-02 当前schema来源"| n3
  n4 -->|"E-T05-CATALOG-03 查动作后执行"| n3
```

### 本图术语说明

| 节点／术语 | 含义与范围 |
| --- | --- |
| manifest目录 | `src/tools/catalog/UnifiedToolCatalog.ts#UnifiedToolCatalog` |
| 父类投影 | `src/tools/catalog/CapabilityCatalog.ts#CapabilityCatalog.projectSchema` |
| runtime schema目录 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` |
| 运行时动作注册 | `src/tools/runtime/registry.ts#TOOL_REGISTRY` |
| 真实handler分发 | `src/tools/runtime/router.ts#ToolRouter.execute` |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T05-CATALOG-01 | `src/tools/catalog/UnifiedToolCatalog.ts#UnifiedToolCatalog` → `src/tools/catalog/CapabilityCatalog.ts#CapabilityCatalog.projectSchema` | `test/tool-system.test.ts#case:projects%20full%20schemas%20for%20runtime%20mixed%20queries%20without%20instance-level%20lazy%20state`；断言已定位，实际执行见页面证据。 | 继承关系；没有自有lazy/model定义层，也不授执行权限。 |
| E-T05-CATALOG-02 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts#RuntimeCapabilityCatalog.querySchemas` → `src/tools/runtime/registry.ts#projectRegistrySchemas` | `test/tool-schema-projection.test.ts#case:projects%20action-level%20allowlists%20into%20provider-visible%20schemas`；断言已定位，实际执行见页面证据。 | 限定动作和宿主可用分支后生成schema；本边不执行handler。 |
| E-T05-CATALOG-03 | `src/tools/runtime/router.ts#ToolRouter.execute` → `src/tools/runtime/router.ts#ToolRouter.getToolSpec` | `test/tool-availability.test.ts#case:explains%20the%20same%20capability%20rejection%20as%20execute%20without%20allocating%20a%20context`；断言已定位，实际执行见页面证据。 | Router查注册表并执行ToolAction.handler；此查表与上方投影共用数据而非共用生命周期。 |
