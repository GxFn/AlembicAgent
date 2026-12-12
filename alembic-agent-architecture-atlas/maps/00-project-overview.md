---
schemaVersion: 1
diagramId: 00-project-overview
topic: "00"
title: AlembicAgent 做什么
viewType: guide
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构图谱维护者
sourcePaths:
  - src/agent/runtime/AgentRuntime.ts
  - src/agent/runtime/ToolExecutionPipeline.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
testPaths:
  - alembic-agent-architecture-atlas/test/pilot.test.ts
contractPaths:
  - package.json
refreshTriggers:
  - tsconfig.json
sourceFingerprint: sha256:f41ee2fda0bb3a9bd44848ee3ec44a5c77f93098dda3b78c37a775f6de24516d
testEvidence: anchored
generatedBy: mixed
---

# AlembicAgent 做什么

假设你问编辑器，项目里的配置文件怎么生效。编辑器知道项目在哪，模型可以提出要看哪些文件。两者之间还缺一个能核对权限、真正打开文件、把内容交回模型并处理半途取消的执行者。AlembicAgent 承担这部分工作。

这套 TypeScript 包也支撑代码扫描、知识挖掘和审查。它们共享一次运行的执行规则，交付的结果各不相同。

## 先沿一条路径走

1. **提出问题**。宿主选择对话配置，提供消息、运行上下文与模型端口。
2. **请求证据**。模型提出文件读取建议，运行时检查它在本轮可用的动作。工具路由再次验证参数和权限。
3. **形成回答**。工具回执带着调用编号进入下一轮消息。模型可以据此解释文件。服务把回答、状态、工具历史、用量和诊断一起交给宿主。

## 各自负责什么

| 参与者 | 可以决定什么 | 如何核对 |
| --- | --- | --- |
| 宿主 | 选用的模型、可用服务、项目根与取消信号 | [装配与端口](01-overall-architecture/public-api-and-hosts.md) |
| Agent | 轮次、工具准入、预算、证据与结果归类 | [执行循环](03-runtime-lifecycle/overview.md) |
| 模型 | 建议下一步，依据工具观察生成回答 | [模型接口](04-ai-protocols/overview.md) |
| 工具处理器 | 执行获准的具体操作，报告成功、失败或部分数据 | [工具执行](06-tool-execution/overview.md) |
| Core | 在接入知识生产等场景时，按公开契约核验和保存候选 | [Core 接入](01-overall-architecture/core-consumption.md) |

## 一次文件问答的四个观察点

```mermaid
flowchart TB
  accTitle: AlembicAgent 做什么
  accDescr: 选取四处决定结果的交接，每条箭头提供独立的查证入口。
  n0["服务入口"]
  n1["执行循环"]
  n2["模型端口"]
  n3["工具管道"]
  n0 -->|"E-GPW-01 开始执行"| n1
  n1 -->|"E-GPW-02 提交消息"| n2
  n2 -->|"E-GPW-03 提出读取"| n1
  n1 -->|"E-GPW-04 核对请求"| n3
```

### 本图术语说明

| 角色 | 查看实现 |
| --- | --- |
| 服务入口 | `src/agent/service/AgentService.ts#AgentService.run` |
| 执行循环 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` |
| 模型端口 | `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` |
| 工具管道 | `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` |

| 编号 | 代码依据 | 测试依据 | 如何判断 |
| --- | --- | --- | --- |
| E-GPW-01 | `src/agent/service/AgentService.ts#AgentService.run` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 服务先完成配置与装配。 |
| E-GPW-02 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/service/AgentRuntimeBuilder.ts#AgentRuntimeBuilder.build` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 这一步能证明发出请求。 |
| E-GPW-03 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.callLLM` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 工具调用仍需通过准入。 |
| E-GPW-04 | `src/agent/runtime/AgentRuntime.ts#AgentRuntime.processToolCalls` → `src/agent/runtime/ToolExecutionPipeline.ts#ToolExecutionPipeline.execute` | `alembic-agent-architecture-atlas/test/pilot.test.ts#case:success%3A%20receipt%20is%20returned%20to%20the%20second%20model%20turn%20and%20projected%20by%20Service`；断言已定位，实际执行见页面证据。样板装配：Service/Builder/Runtime/Pipeline/Adapter/Router/code.read 未替换，provider 为脚本，断言真实内容进入第二轮 role=tool 消息及最终 toolCalls。接缝定位由代码正文补充。 | 通过本轮规则后才可能开始实际读取。 |

## 如何验证一次回答

只看回复里有没有文件名，无法确定模型读过文件。查看这次运行记录的工具调用、返回状态和下一轮的消息。选择[完整时序的分步讲解](13-end-to-end/complete-sequence.md)，从请求一直跟到第二轮，尤其留意读到部分文件和完整成功有什么差别。
