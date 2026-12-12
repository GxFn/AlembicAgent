---
schemaVersion: 1
diagramId: 04-ai-protocols-imports
topic: "04"
title: 模型调用经过哪些协议和参数检查？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/runtime/AgentRuntime.ts
  - src/ai/AiFactory.ts
  - src/ai/AiProvider.ts
  - src/ai/configuration.ts
  - src/ai/gateway/LLMGateway.ts
  - src/ai/guard/ParameterGuard.ts
  - src/ai/registry/ModelRegistry.ts
  - src/ai/shared/reliability.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:ded7f13e061df60835c4af50eeebdb0f729a5dcea8530424b2122612eec088f7
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 模型调用经过哪些协议和参数检查？

点开 `AiProvider.ts` 到 `LLMGateway.ts` 的连线。同一对文件包含一处类型声明和两处动态加载。再看 Runtime 的类型查询，找出哪条边无法说明实际使用了哪个提供方。

```mermaid
flowchart LR
  accTitle: 模型调用经过哪些协议和参数检查？
  accDescr: 如何确认模型真的收到请求？
  n0["AgentRuntime.ts"]
  n1["ModelRegistry.ts"]
  n2["AiFactory.ts"]
  n3["configuration.ts"]
  n4["AiProvider.ts"]
  n5["LLMGateway.ts"]
  n6["ParameterGuard.ts"]
  n7["reliability.ts"]
  n0 -->|"E-T04-D1-01 值导入"| n1
  n2 -->|"E-T04-D1-02 值导入"| n3
  n2 -->|"E-T04-D1-03 再导出"| n4
  n4 -->|"E-T04-D1-04 混合导入"| n5
  n5 -->|"E-T04-D2-01 值导入"| n3
  n5 -->|"E-T04-D2-02 混合导入"| n6
  n5 -->|"E-T04-D2-03 值导入"| n1
  n5 -->|"E-T04-D2-04 值导入"| n7
  n0 -->|"E-T04-CTX-01 类型查询"| n4
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| AgentRuntime.ts | `src/agent/runtime/AgentRuntime.ts`　测量并组装模型输入，调用提供方并分类失败。 |
| ModelRegistry.ts | `src/ai/registry/ModelRegistry.ts`　提供模型能力和限制查询。 |
| AiFactory.ts | `src/ai/AiFactory.ts`　根据显式配置、环境与默认值选择模型提供方。 |
| configuration.ts | `src/ai/configuration.ts`　解析提供方、模型及连接设置。 |
| AiProvider.ts | `src/ai/AiProvider.ts`　为对话、嵌入和探测提供统一入口，按需取得网关。 |
| **LLMGateway.ts** | `src/ai/gateway/LLMGateway.ts`　规范请求、调用传输层并验证响应。 |
| ParameterGuard.ts | `src/ai/guard/ParameterGuard.ts`　按能力约束请求参数。 |
| reliability.ts | `src/ai/shared/reliability.ts`　管理重试、退避与调用方取消。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T04-D1-01 | `src/agent/runtime/AgentRuntime.ts` → `src/ai/registry/ModelRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L44 值导入 · `getModelRegistry`。运行时查模型配置以准备输入。 |
| E-T04-D1-02 | `src/ai/AiFactory.ts` → `src/ai/configuration.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L11–18 值导入 · `aiConfigInfo, availableFallbacks, configuredProvider, defaultModel, detectProvider, embedProviderOptions`。工厂选择与识别提供方。 |
| E-T04-D1-03 | `src/ai/AiFactory.ts` → `src/ai/AiProvider.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L237 值再导出 · `AiProvider`。工厂模块向外转发门面类。 |
| E-T04-D1-04 | `src/ai/AiProvider.ts` → `src/ai/gateway/LLMGateway.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L22 类型导入 · `type GatewayConfig, type LLMGateway` / L415 动态导入 · `LLMGateway` / L432 动态导入 · `LLMGateway`。两处动态加载分别用于普通请求和探测。 |
| E-T04-D2-01 | `src/ai/gateway/LLMGateway.ts` → `src/ai/configuration.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L18 值导入 · `configuredProvider, resolveConnection`。解析提供方和连接配置。 |
| E-T04-D2-02 | `src/ai/gateway/LLMGateway.ts` → `src/ai/guard/ParameterGuard.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L29 混合导入 · `type GuardedParams, ParameterGuard`。GuardedParams 描述结果，ParameterGuard 执行检查。 |
| E-T04-D2-03 | `src/ai/gateway/LLMGateway.ts` → `src/ai/registry/ModelRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L31 值导入 · `getModelRegistry`。网关按模型能力准备请求。 |
| E-T04-D2-04 | `src/ai/gateway/LLMGateway.ts` → `src/ai/shared/reliability.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L34 值导入 · `ReliabilityController`。可靠性控制器管理传输尝试。 |
| E-T04-CTX-01 | `src/agent/runtime/AgentRuntime.ts` → `src/ai/AiProvider.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L1584 类型查询 · `type UnifiedMessage`。类型查询限定消息形状，实例由宿主注入。 |

## 如何确认模型真的收到请求？

**谁选实现。** 工厂根据配置确定提供方。Runtime 在完成消息装配和最后一次取消检查后调用注入实例的 `chatWithTools`。它对 `UnifiedMessage` 的类型查询只规定消息形状。实际调用见[提供方端口](call-flow.md#evidence-E-T04-C1-02)。

**哪一步可能中断。** 门面按需加载正常调用与探测各自的网关。网关查模型能力、整理参数，再让可靠性控制器包住传输。输入装配失败、传输取消、响应格式不合格对应不同位置。先看[重试与取消](call-flow.md#evidence-E-T04-C2-01)，再看[响应校验断言](call-flow.md#evidence-E-T04-C2-03)。

**返回后能证明什么。** 工具名、调用标识和参数都要通过本次声明的校验。模型提出调用仍需经过工具准入。若下一轮只保留了部分调用，原生续接信息也可能作废。对照[九项只保留八项的回放](call-flow.md#evidence-E-REPLAY-01)，持久化结果另查工具回执。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
