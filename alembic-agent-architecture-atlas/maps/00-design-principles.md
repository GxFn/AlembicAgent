---
schemaVersion: 1
diagramId: 00-design-principles
topic: "00"
title: 为什么要把建议、执行和确认分开
viewType: guide
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构图谱维护者
sourcePaths:
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/toolPipeline/engine.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/handlers/knowledge/submissionResult.ts
  - src/tools/runtime/registry.ts
  - src/tools/runtime/router.ts
testPaths:
  - alembic-agent-architecture-atlas/test/pilot.test.ts
  - test/agent-lifecycle.test.ts
  - test/code-search-patterns-param.test.ts
  - test/mining-e2e-pipeline.test.ts
  - test/runtime-efficiency.test.ts
contractPaths:
  - package.json
refreshTriggers:
  - tsconfig.json
sourceFingerprint: sha256:1b92026273c3a1ed2c89de631fe34a2b1e67740ec060a2e7223a011f1069191c
testEvidence: anchored
generatedBy: mixed
---

# 为什么要把建议、执行和确认分开

换一个条件。模型已经提交了一条知识候选，宿主刚好发来取消信号。如果只看一条“已取消”的消息就自动重新提交，很可能创建重复数据。这里需要同时回答任务停在哪里、哪些操作完成了、剩下的动作是否真的停止。

## 读图时先判断箭头的含义

| 关系 | 读法 | 最容易出现的误解 |
| --- | --- | --- |
| 调用 | 左侧在特定条件下调用右侧函数或注入端口 | 端口存在不保证某个真实宿主已经接入。 |
| 数据传递 | 结果、投影或消息由一侧交给另一侧 | 返回结果的箭头可以和调用方向相反。 |
| 职责归属 | 某组件负责创建、持有或释放资源 | 负责创建某对象，不代表每次执行都会再经过创建者。 |
| 状态转换 | 满足条件后得到另一种状态 | 相邻两个状态不一定是相邻两行代码。 |
| 静态依赖 | 源码引用或重新导出另一个模块 | 类型引用不代表运行时调用。 |

以[文件问答](13-end-to-end/complete-sequence.md)为例，服务调用运行时，运行时再调用模型端口。文件结果沿返回方向到达适配器。读图时，先问“谁发起了动作”，再问“谁最后拿到证据”，两个问题常常指向相反方向。

## 四个独立判断

| 现象 | 设计如何处理 | 直接后果 |
| --- | --- | --- |
| 模型看过工具说明，排队时权限变化 | [调度前复查](05-tool-contracts/overview.md) | 旧的可见说明不授予永久执行权 |
| 工具返回后观察回调抛错 | [保留已确认回执](03-runtime-lifecycle/runtime-failure-deep-review.md) | 本次运行可能报错，已完成工具不重放 |
| 取消时写入尚未确认 | [记录部分结果](03-runtime-lifecycle/state-and-recovery.md) | 宿主按 requiresReadback 核对真实去向 |
| 已创建，后续就绪检查失败 | [分别返回创建和就绪事实](08-evidence-knowledge/failure-and-receipts.md) | 已取得的候选编号继续有效 |

## 为什么要保存每一步的证据

以下四个检查点分属不同路径。顺着每一行的源码可以区分开工前的拒绝、运行中的停止与写入后的错误。

```mermaid
flowchart TB
  accTitle: 为什么要把建议、执行和确认分开
  accDescr: 选取四处决定结果的交接，每条箭头提供独立的查证入口。
  n0["工具注册"]
  n1["处理器"]
  n2["运行实例"]
  n3["中止结果"]
  n4["后处理异常"]
  n5["回执历史"]
  n6["已创建候选"]
  n7["就绪检查"]
  n0 -->|"E-GDS-01 重检权限"| n1
  n2 -->|"E-GDS-02 接收取消"| n3
  n4 -->|"E-GDS-03 保留结果"| n5
  n6 -->|"E-GDS-04 保留编号"| n7
```

### 本图术语说明

| 角色 | 查看实现 |
| --- | --- |
| 工具注册 | `src/tools/runtime/registry.ts#CODE_SPEC` |
| 处理器 | `src/tools/runtime/handlers/code.ts#handle` |
| 运行实例 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` |
| 中止结果 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` |
| 后处理异常 | `src/agent/runtime/toolPipeline/engine.ts#takeToolPipelineFailure` |
| 回执历史 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` |
| 已创建候选 | `src/tools/runtime/handlers/knowledge/submissionResult.ts#completeCreatedSubmission` |
| 就绪检查 | `src/tools/runtime/handlers/knowledge/submissionResult.ts#completeCreatedSubmission` |

| 编号 | 代码依据 | 测试依据 | 如何判断 |
| --- | --- | --- | --- |
| E-GDS-01 | `src/tools/runtime/registry.ts#CODE_SPEC`；`src/tools/runtime/router.ts#ToolRouter`；`src/tools/runtime/handlers/code.ts#handle` | `test/code-search-patterns-param.test.ts#case:rejects%20a%20singular%20pattern%20at%20the%20router%20before%20the%20handler%20runs`；仅单数pattern时ok=false并报告缺少patterns。 边界：真实router/adapter与临时文件；原审阅定位并读取断言，当前执行见本页证据。 | 排队后仍需获准。 |
| E-GDS-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.executeRun` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:cancel-after%3A%20confirmed%20receipt%20survives%20interruption%20before%20the%20next%20turn`；断言已定位，实际执行见页面证据。 | 取消整个任务不自动撤销外部写入。 |
| E-GDS-03 | `src/agent/runtime/toolPipeline/engine.ts#takeToolPipelineFailure`；`src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `test/agent-lifecycle.test.ts#case:retains%20the%20returned%20host%20receipt%20when%20default%20%25s%20postprocessing%20fails`；参数化模板；展开项的实际执行状态见定向记录。tracker/trace两例：after抛错后Service error；provider/router各一次，usage4/3、meta回执与原envelope保留，trace round关闭。 边界：真实Runtime/default pipeline，真实tracker/trace上spy抛错，provider/router替身。<br>`test/runtime-efficiency.test.ts#case:keeps%20reused%20errors%20isolated%20by%20invocation%20and%20call%2C%20then%20consumes%20each%20receipt%20once`；断言已定位，实际执行见页面证据。同一Error用于两个调用；只有匹配context+call能取到对应真实envelope，外部partialResult无效，每个回执只能消费一次。 边界：真实pipeline/engine失败登记，after抛错注入。 | 已确认调用按身份回收。 |
| E-GDS-04 | `src/tools/runtime/handlers/knowledge/submissionResult.ts#completeCreatedSubmission` | 间接覆盖：`test/mining-e2e-pipeline.test.ts#case:%E5%81%A5%E5%BA%B7%E6%A8%A1%E5%9D%97%EF%BC%9Aanalyze(%E7%9C%9F%E5%8F%B0%E8%B4%A6)%E2%86%92note_finding(ledger-id)%E2%86%92%E8%B4%A8%E9%87%8F%E9%97%A8%E2%86%92produce%E2%86%92submit%20%E5%85%A8%E9%93%BE%E4%BA%A7%E5%87%BA%201%20%E6%9D%A1%20rule`；断言已定位，实际执行见页面证据，真实 Agent 组合、脚本模型与内存 gateway。不是对每个内部函数的独立 spy 断言。 | 创建与就绪是两个可分别核对的事实。 |

## 换一个任务试试

选一条[知识生产路径](13-end-to-end/knowledge-production.md)，先预测缺少来源、已创建但未就绪、提交后超时这三种状态分别会返回什么。再到[情境对照](08-evidence-knowledge/overview.md)切换条件，最后按证据编号看测试断言。

[上一步 · 核心对象](00-core-objects.md) · [查看全部专题](README.md)
