# Strict 生产合同与管理端口

## 合同分层

`agent/production/StrictProductionPipeline.ts` 是兼容出口，保留原有运行时值与类型。实现位于 `production/strict/`：

| 模块 | 职责 | 主要依赖 |
| --- | --- | --- |
| `analysisLoop.ts` | 上下文白名单、epoch快照/推进、append-only扩展日程 | Core production、primitives |
| `analyst.ts` | population、induction、falsification、review守恒和fixpoint；跨进程重建再验证 | Core production、primitives |
| `lineage.ts` | Producer证据投影、假设血缘、因果修复节点 | analysisLoop、analyst、primitives |
| `expressions.ts` | 0/1/N表达集、前驱绑定、终态resolution与Core封印 | lineage、Core production、primitives |
| `gates.ts` | 阶段工具准入与Core typed-return适配 | Core production、primitives |
| `primitives.ts` | V1内部ID、hash、错误和深冻结 | node:crypto |

`StrictProductionStages` 装配真实阶段及宿主端口，`PipelineStrategy` 负责执行和控制路由。类型跟随其业务职责；内部模块不反向导入兼容出口。文件依赖由现有 `fileBoundaries` 强制，不增加包子路径。

Core canonicalize/create/validate仍是确定性裁决入口。读取已保存的Analyst epoch时仍重建并核对内部事实，外层hash相等不能替代Core验证。V1的本地hash编码保持原样；不能把不同排序/前缀的canonical函数当成等价工具替换。

## Gate 与快照

- G1在异步验证前后检查取消；取消后adapter不再继续读取epoch、检查新增查询或封印日程。外部port已执行的操作不因此回滚。
- 完整的epoch transition校验先于日程封印。`expansionPort.seal(expectedFinalScheduleHash?)`先生成/验证Core回执、比对预期，再写入本地sealed状态；错误预期不关闭日程。原无参调用保持。
- G2接受包含布尔`pass`字段或明确`action: pass/reject`的回执对象；真实宿主的`continue + pass:true`归一为`pass`并记录兼容日志。矛盾、未知或非布尔truthy判定失败关闭。这里只校验宿主回执形状，不替代独立review本身。
- hypothesis disposition只接受`survived`、`narrowed`、`refuted`、`unknown`。`unknown`仍使fixpoint失败，非法标签不能被当成已完成义务。
- JSON记录的深冻结遍历已冻结容器的子项，防止浅冻输入在hash封印后仍改变快照内容；共享引用使用本次调用的访问集合处理。

## 知识管理输入与结果

`knowledge.manage(update)`只允许声明的内容编辑字段。这个工具许可集合与当前Core KnowledgeService支持的内容字段对齐；生命周期、发布时间、复核状态、grace截止、统计和其他未声明字段均不能通过通用update写入。显式`undefined`也不能旁路字段检查。字段许可不替代Core服务的值对象校验、系统标签合并、retrieval profile验证或事务处理。

管理ID必须是非空字符串；score要求显式有限数值，不假设额外计分范围；evolution confidence限定0..1，缺席时保留既有默认值，非法显式输入不能被默认值覆盖。review-queue limit是正安全整数。缺席时Core做无界读（不带排序，返回物理行序），handler本地按`stagingDeadline`升序排序（无deadline的条目排最后，同deadline按id）后取前50条，即最先到期的条目；显式值超过500按500截断，走同一条无界读加本地排序路径。这两条路径真正截断时结果带内标注`total`/`truncated`/`limit`/`message`（超上限时另带`requestedLimit`），status仍为success；提示的取下一批做法是用`review`写回复核结论后不带limit再取，已复核条目会从下一次结果中剔除。显式值不超过500时原样传给Core（行为不变）：Core按createdAt升序取limit条后才剔除已有复核结论的条目（先取后剔除），所以可能少于limit甚至为空而仍有待复核条目，结果也不带`total`/`truncated`；因此显式500可能比超上限的501返回得少。

readiness/review-queue是可取消读取；已经发出的Core管理写入继续等待真实回执。异常结果保留Core `code`、`details`及readiness信息；写入状态区分：

| `writeState` | 含义 |
| --- | --- |
| `not-started` | 尚未发起写入，或Core明确在readiness门拒绝 |
| `unknown` | 已进入写入，但没有完整成功回执，需要读回 |
| `partial` | Core报告`STATE_DIVERGENCE`或已完成部分文件操作，需要按其details核对/修复 |

后两种结果带`requiresReadback:true`及诊断，不能声称生命周期保持不变，也不自动重试。Core的`skipped`保留为跳过并附原原因，不投影成新proposal成功。

## 宿主接入边界

宿主通过`ToolContext`注入两个窄端口；类型从`@alembic/agent/tools/runtime`导出：

| 字段 / 类型 | 合同 |
| --- | --- |
| `knowledgeRead` / `KnowledgeReadPort` | `getById(id)`返回DTO或`null`，不把仓储实体直接交给Agent |
| `knowledgeManagement` / `KnowledgeManagementPort` | 可选的`update`、`reject`、`score`、`validate`方法；宿主只声明真正可用的能力 |

Agent优先使用对应显式端口。只有该字段为`undefined`时才使用旧`knowledgeRepo`兼容入口；显式对象缺方法或运行时误注入`null`都不能回落原始仓储。缺能力返回`KNOWLEDGE_READ_PORT_UNAVAILABLE`或`KNOWLEDGE_MANAGEMENT_PORT_UNAVAILABLE`，带所选port和method。旧字段保留给尚未迁移的宿主；各宿主完成迁移并通过消费扫描与真实入口回归后，才能另行评估退役。

`knowledge.prime`只认`knowledgeRead`：只注入旧`knowledgeRepo`时返回`KNOWLEDGE_READ_PORT_UNAVAILABLE`且不调用它；两者都未提供时仍可只返回搜索摘要。提供的`knowledgeRead`必须有可调用的`getById`；详情增强抛错时保留搜索结果并标记降级诊断，不调用旧仓储掩盖错误。`knowledge.detail`的读取失败和未找到仍是明确失败。

宿主adapter应把读取映射到Core读取入口并转成DTO；内容更新/拒绝调用已配置的KnowledgeService，可信用户/会话上下文由宿主绑定。管理方法正常resolve表示该次调用已完成，失败须reject；validate返回值原样投影。评分和验证须连接真正拥有该能力的服务，不能按方法名猜测替代操作。原始repository的`findById`与端口`getById`不同，repository的`update`也不等价于受控服务更新。Agent不生成替代数据库或虚构缺失实现。

## 回归入口

- `strict-production-chain`、`strict-iterative-analysis`：真实factory、Main成功回执形状、typed Core gate、取消后的内部副作用与封印前验证。
- `strict-production-rework`：浅冻输入、合法/非法disposition、真实Core语义回执与血缘。
- `recipe-production-profile-adapter`：真实knowledge入口、受控输入、Core仓储合并、部分写入、取消和缺端口。
- `tool-system`：真实ToolRouterAdapter到知识handler的显式端口优先级、缺能力不回落、legacy兼容、错误和取消回执。
- `layer-contract`、公开签名及实际strict consumer：分层方向和消费者兼容。

## 独立价值评审与单模型复核

普通 Chat、扫描和候选生成沿用默认模型。单模型自查可显式传入 `mode: 'advisory'`。这类结果带有 `reviewMode: 'advisory'`，即使评分通过也不能投影成严格 G2 凭证。

严格评审是 `IndependentValueReviewer` 的默认行为。宿主需传入生产调用凭证 `producerInvocation`、授权的 `reviewerRoute`，并由评审回调返回 `{ reply, invocation }`。调用前核对生产凭证与两份授权，调用后核对实际服务模型、调用身份、输入输出摘要及准入编号。不同角色、方法、提示词或连接不能证明模型不同。缺少证据直接拒绝，不能用历史身份字符串推断独立性。

AI 适配器在 `captureModelIdentity` 打开时从服务端响应外壳提取模型标识，缺失时停止。默认调用不增加返回字段。G2 V3 把独立性凭证纳入裁决和回执摘要。已完成的历史决策可用 `assertHistoricalDecision` 只读复验，不能换发新写入权限。
