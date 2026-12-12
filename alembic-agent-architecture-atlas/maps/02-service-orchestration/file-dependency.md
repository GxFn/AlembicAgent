---
schemaVersion: 1
diagramId: 02-service-orchestration-imports
topic: "02"
title: 谁编译配置，谁创建运行时？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/coordination/AgentRunCoordinator.ts
  - src/agent/profiles/AgentProfileCompiler.ts
  - src/agent/profiles/AgentProfileRegistry.ts
  - src/agent/profiles/AgentStageFactoryRegistry.ts
  - src/agent/profiles/presets/index.ts
  - src/agent/service/AgentRuntimeBuilder.ts
  - src/agent/service/AgentService.ts
  - src/agent/strategies/PipelineStrategy.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:fd24aa5bb9135d3272bf58d406c065cb08fadd6b147624f13e68b9bb8d15ea36
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 谁编译配置，谁创建运行时？

从 `AgentService.ts` 看三条边。编译器和协调器可以在服务层取得，构建器则由宿主传入。点开通往 `AgentRuntimeBuilder.ts` 的虚线，再和通往编译器的混合导入比较。

```mermaid
flowchart LR
  accTitle: 谁编译配置，谁创建运行时？
  accDescr: 为什么有 build 调用，却只有类型导入？
  n0["AgentProfileCompiler.ts"]
  n1["AgentProfileRegistry.ts"]
  n2["AgentStageFactoryRegistry.ts"]
  n3["index.ts"]
  n4["PipelineStrategy.ts"]
  n5["AgentRuntimeBuilder.ts"]
  n6["AgentService.ts"]
  n7["AgentRunCoordinator.ts"]
  n0 -->|"E-T02-D1-01 值导入"| n1
  n0 -->|"E-T02-D1-02 值导入"| n2
  n2 -->|"E-T02-D1-04 值导入"| n3
  n3 -->|"E-T02-D2-01 值导入"| n4
  n5 -->|"E-T02-D2-02 混合导入"| n0
  n5 -->|"E-T02-D2-03 值导入"| n3
  n6 -->|"E-T02-D2-04 值导入"| n7
  n6 -->|"E-T02-CTX-01 混合导入"| n0
  n6 -->|"E-T02-CTX-02 类型导入"| n5
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| AgentProfileCompiler.ts | `src/agent/profiles/AgentProfileCompiler.ts`　将配置引用、参数和阶段定义编译为运行配置。 |
| AgentProfileRegistry.ts | `src/agent/profiles/AgentProfileRegistry.ts`　按标识查找配置定义。 |
| AgentStageFactoryRegistry.ts | `src/agent/profiles/AgentStageFactoryRegistry.ts`　解析工厂并构造流水线阶段配置。 |
| index.ts | `src/agent/profiles/presets/index.ts`　汇集运行预设，合并覆盖项并提供策略实例。 |
| PipelineStrategy.ts | `src/agent/strategies/PipelineStrategy.ts`　按阶段执行流水线，处理阶段退出与结果。 |
| AgentRuntimeBuilder.ts | `src/agent/service/AgentRuntimeBuilder.ts`　从预设创建能力与策略，绑定宿主提供的模型和工具路由。 |
| **AgentService.ts** | `src/agent/service/AgentService.ts`　校验和编译请求，选择协调或直接执行，投影返回状态。 |
| AgentRunCoordinator.ts | `src/agent/coordination/AgentRunCoordinator.ts`　运行并发子请求，收集各子任务的结果和异常。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T02-D1-01 | `src/agent/profiles/AgentProfileCompiler.ts` → `src/agent/profiles/AgentProfileRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L13 值导入 · `AgentProfileRegistry`。编译器按标识取配置。 |
| E-T02-D1-02 | `src/agent/profiles/AgentProfileCompiler.ts` → `src/agent/profiles/AgentStageFactoryRegistry.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L14 值导入 · `AgentStageFactoryRegistry`。阶段名称在编译时解析。 |
| E-T02-D1-04 | `src/agent/profiles/AgentStageFactoryRegistry.ts` → `src/agent/profiles/presets/index.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L15 值导入 · `cloneRuntimeConfig, PRESETS`。工厂读取并复制预设配置。 |
| E-T02-D2-01 | `src/agent/profiles/presets/index.ts` → `src/agent/strategies/PipelineStrategy.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L14 值导入 · `PipelineStrategy`。预设模块持有流水线策略实现。 |
| E-T02-D2-02 | `src/agent/service/AgentRuntimeBuilder.ts` → `src/agent/profiles/AgentProfileCompiler.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L6–9 混合导入 · `type AgentProfileCompiler, createDefaultProfileCompiler`。收到已编译配置时直接使用，其他输入才需要编译。 |
| E-T02-D2-03 | `src/agent/service/AgentRuntimeBuilder.ts` → `src/agent/profiles/presets/index.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L10 值导入 · `getPreset`。getPreset 接收基础预设和覆盖项。 |
| E-T02-D2-04 | `src/agent/service/AgentService.ts` → `src/agent/coordination/AgentRunCoordinator.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L5 值导入 · `AgentRunCoordinator`。可使用注入的协调器，缺省时在服务层创建。 |
| E-T02-CTX-01 | `src/agent/service/AgentService.ts` → `src/agent/profiles/AgentProfileCompiler.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L6–9 混合导入 · `type AgentProfileCompiler, createDefaultProfileCompiler`。工厂创建默认编译器，类型标注限制可注入实例。 |
| E-T02-CTX-02 | `src/agent/service/AgentService.ts` → `src/agent/service/AgentRuntimeBuilder.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L27 类型导入 · `type AgentRuntimeBuilder`。服务调用注入实例，声明本身不构造 Builder。 |

## 为什么有 build 调用，却只有类型导入？

**构建器从哪里来。** Service 接收已有实例，`run` 先校验输入并编译配置。符合协调条件的请求交给协调器，子任务通过回调重入 Service。父请求不必先创建一个自己的 Runtime。可对照[子运行如何收拢结果](call-flow.md#evidence-E-T02-C2-03)。

**什么时候才创建。** 普通分支先查取消和期限。预检中止时工具列表为空、迭代数为零。通过后，`#prepareRuntime` 才把已编译配置交给 `build`。构建器用基础预设和覆盖项创建能力、策略和 Runtime，随后由 Service 调用 `runtime.execute`，传入扣除预检耗时后的期限。

**怎样验证。** 比较[装配参数](call-flow.md#evidence-E-T02-C2-01)与[开工前取消的组合样板](../13-end-to-end/receipt-and-recovery.md)。配置编译通过只说明可以继续准备，Service 的返回状态也不能替代单次工具或知识写入回执。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)

历史边 E-T02-D1-03 已撤回：Compiler不再导入PRESETS执行id-as-preset回退。工厂和Builder的preset依赖仍保留，各边ID不变。
