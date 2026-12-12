---
schemaVersion: 1
diagramId: 05-tool-contracts-imports
topic: "05"
title: 模型看得到的工具，为什么仍可能被拒绝？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/tools/catalog/schemaQuery.ts
  - src/tools/kernel/registry.ts
  - src/tools/kernel/result.ts
  - src/tools/kernel/toolSelection.ts
  - src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/tools/runtime/registry.ts
  - src/tools/runtime/router.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:7933c062f9aa8c0798acfea88569ac1f854b626b6a8c1a0cedd189701d1e76e6
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 模型看得到的工具，为什么仍可能被拒绝？

从 `router.ts` 看两份同名文件。`runtime/registry.ts` 注册具体动作和处理器，`kernel/registry.ts` 定义契约与通用结果函数。目录投影和执行共用选择规则，准入时机各自独立。

```mermaid
flowchart LR
  accTitle: 模型看得到的工具，为什么仍可能被拒绝？
  accDescr: 工具已列出，为什么执行前还要复查？
  n0["schemaQuery.ts"]
  n1["toolSelection.ts"]
  n2["RuntimeCapabilityCatalog.ts"]
  n3["runtime/registry.ts"]
  n4["ToolRouterAdapter.ts"]
  n5["result.ts"]
  n6["router.ts"]
  n7["kernel/registry.ts"]
  n0 -->|"E-T05-D1-01 值导入"| n1
  n2 -->|"E-T05-D1-02 值导入"| n1
  n2 -->|"E-T05-D1-03 值导入"| n3
  n4 -->|"E-T05-D1-04 值导入"| n5
  n4 -->|"E-T05-D2-01 值导入"| n6
  n3 -->|"E-T05-D2-02 混合 · 含再导出"| n7
  n6 -->|"E-T05-D2-03 混合导入"| n7
  n6 -->|"E-T05-D2-04 值导入"| n1
  n6 -->|"E-T05-CTX-01 值导入"| n3
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| schemaQuery.ts | `src/tools/catalog/schemaQuery.ts`　按请求范围和能力限制查询可见的工具声明。 |
| toolSelection.ts | `src/tools/kernel/toolSelection.ts`　规范化动作集合，求交集并判断参数是否获准。 |
| RuntimeCapabilityCatalog.ts | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts`　将能力范围内的注册项投影为模型可见的工具。 |
| runtime/registry.ts | `src/tools/runtime/registry.ts`　注册具体工具规格、动作和处理器。 |
| ToolRouterAdapter.ts | `src/tools/runtime/adapter/ToolRouterAdapter.ts`　将运行时请求转换为路由调用，返回统一结果信封。 |
| result.ts | `src/tools/kernel/result.ts`　约束工具结果并规范化输出内容。 |
| **router.ts** | `src/tools/runtime/router.ts`　执行准入、调度、复查与处理器调用。 |
| kernel/registry.ts | `src/tools/kernel/registry.ts`　定义工具规格与执行上下文，并提供结果辅助函数。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T05-D1-01 | `src/tools/catalog/schemaQuery.ts` → `src/tools/kernel/toolSelection.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L12–18 值导入 · `intersectToolActions, isToolActionAllowed, selectToolActions, snapshotToolActionAllowlist, snapshotToolSelection`。查询范围与允许动作取交集。 |
| E-T05-D1-02 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts` → `src/tools/kernel/toolSelection.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L21 值导入 · `isToolActionAllowed, normalizeToolActions`。目录和路由复用动作选择规则。 |
| E-T05-D1-03 | `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts` → `src/tools/runtime/registry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L22 值导入 · `projectRegistrySchemas, TOOL_REGISTRY`。从单一运行时注册表投影模型声明。 |
| E-T05-D1-04 | `src/tools/runtime/adapter/ToolRouterAdapter.ts` → `src/tools/kernel/result.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L26 值导入 · `default as normalizeToolResultContent`。适配器将工具内容归一化。 |
| E-T05-D2-01 | `src/tools/runtime/adapter/ToolRouterAdapter.ts` → `src/tools/runtime/router.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L28 值导入 · `ToolRouter`。适配器接入具体路由器。 |
| E-T05-D2-02 | `src/tools/runtime/registry.ts` → `src/tools/kernel/registry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L39 类型导入 · `type ToolRegistry, type ToolSpec` / L55 值再导出 · `GRAPH_QUERY_HOST_READERS`。规格依赖类型声明，图查询读取器则再次导出。 |
| E-T05-D2-03 | `src/tools/runtime/router.ts` → `src/tools/kernel/registry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L19–27 类型导入 · `type CapabilityDef, type ParsedToolCall, type ToolAction, type ToolContext, type ToolDiagnosticWarning, type ToolResult, type ToolSpec` / L28 值导入 · `estimateTokens, fail`。类型限制调用和上下文，fail 与估算函数在运行时可用。 |
| E-T05-D2-04 | `src/tools/runtime/router.ts` → `src/tools/kernel/toolSelection.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L30–36 值导入 · `describeToolParameterDenial, findDeniedToolParameter, intersectToolActions, isToolActionAllowed, snapshotToolActionAllowlist`。复查动作选择及被限制的参数。 |
| E-T05-CTX-01 | `src/tools/runtime/router.ts` → `src/tools/runtime/registry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L40 值导入 · `TOOL_REGISTRY`。具体路由按注册表查找动作与处理器。 |

## 工具已列出，为什么执行前还要复查？

**生成声明。** 目录从注册表投影本轮可见的动作和参数，供模型选择。声明可见只反映当时的能力和宿主条件。适配器收到真实请求后仍需解析并校验，见[无效授权在分配上下文前被拒绝](call-flow.md#evidence-E-ADMIT-01)。

**排队前后。** `ToolRouter.execute` 复制参数后做第一次 `explain`。拿到调度位置后再读宿主可用性，复查当下的能力与参数限制，创建受限工具视图，并在 `action.handler` 前最后检查取消。对照[等待时取消](call-flow.md#evidence-E-ADMIT-04)和[等待时撤权](call-flow.md#evidence-E-ADMIT-06)。

**读结果。** 处理器返回的内容还会被归一化为信封。发现工具、通过参数校验、进入处理器、确认写入是四个不同事实。从[真实临时文件读取](call-flow.md#evidence-E-ADMIT-07)核对最后实际调用了什么，再看[文件工具的路径检查](../06-tool-execution/file-dependency.md)。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
