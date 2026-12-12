---
schemaVersion: 1
diagramId: 06-tool-execution-imports
topic: "06"
title: 工具执行共用哪些权限、路径与缓存规则？
viewType: file-dependency
truthKind: current-code
reviewDepth: L1
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/agent/policies/Policy.ts
  - src/agent/policies/SafetyPolicy.ts
  - src/agent/runtime/toolPipeline/accessGates.ts
  - src/shared/projectPath.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/handlers/searchCacheGeneration.ts
  - src/tools/runtime/handlers/terminal.ts
  - src/tools/runtime/handlers/terminalSafety.ts
testPaths: []
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:b866eafd81ed3a7b02e4168c76c82318851c117ce80fae3bae4d95602762483a
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 工具执行共用哪些权限、路径与缓存规则？

从左向右读，箭头从导入文件指向被引用的文件。先找 `terminal.ts` 的三个去向，再比较 `code.ts` 共用了哪两个。策略和工具同时依赖一份检查实现，不代表每次命令一定通过了所有检查。

```mermaid
flowchart LR
  accTitle: 工具执行共用哪些权限、路径与缓存规则？
  accDescr: 读图时如何区分检查和执行？
  n0["SafetyPolicy.ts"]
  n1["terminalSafety.ts"]
  n2["accessGates.ts"]
  n3["code.ts"]
  n4["projectPath.ts"]
  n5["searchCacheGeneration.ts"]
  n6["terminal.ts"]
  n7["Policy.ts"]
  n0 -->|"E-T06-D1-01 值导入"| n1
  n2 -->|"E-T06-D1-02 值导入"| n1
  n3 -->|"E-T06-D1-03 值导入"| n4
  n3 -->|"E-T06-D1-04 值导入"| n5
  n6 -->|"E-T06-D2-01 值导入"| n4
  n6 -->|"E-T06-D2-02 值导入"| n5
  n6 -->|"E-T06-D2-03 值导入"| n1
  n0 -->|"E-T06-D2-04 混合导入"| n7
```

### 本图术语说明

| 节点 | 文件与阅读重点 |
| --- | --- |
| SafetyPolicy.ts | `src/agent/policies/SafetyPolicy.ts`　把运行前和工具调用的限制组织成策略。 |
| terminalSafety.ts | `src/tools/runtime/handlers/terminalSafety.ts`　命令安全检查与能力白名单检查的共享实现。 |
| accessGates.ts | `src/agent/runtime/toolPipeline/accessGates.ts`　工具进入宿主前检查动作、参数与运行时策略。 |
| code.ts | `src/tools/runtime/handlers/code.ts`　执行项目范围内的读取、搜索和写入。 |
| projectPath.ts | `src/shared/projectPath.ts`　解析项目路径并检查真实文件边界。 |
| searchCacheGeneration.ts | `src/tools/runtime/handlers/searchCacheGeneration.ts`　按缓存实例维护版本，隔离旧搜索结果。 |
| **terminal.ts** | `src/tools/runtime/handlers/terminal.ts`　检查请求、选择执行器、返回状态与输出。 |
| Policy.ts | `src/agent/policies/Policy.ts`　策略基类与上下文类型。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T06-D1-01 | `src/agent/policies/SafetyPolicy.ts` → `src/tools/runtime/handlers/terminalSafety.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L2 值导入 · `checkTerminalCommandSafety`。策略复用命令安全判断。 |
| E-T06-D1-02 | `src/agent/runtime/toolPipeline/accessGates.ts` → `src/tools/runtime/handlers/terminalSafety.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L10 值导入 · `checkTerminalCommandAllowlist`。执行前按能力检查允许的命令。 |
| E-T06-D1-03 | `src/tools/runtime/handlers/code.ts` → `src/shared/projectPath.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L18 值导入 · `resolveProjectPath`。读写与目录操作核对项目路径。 |
| E-T06-D1-04 | `src/tools/runtime/handlers/code.ts` → `src/tools/runtime/handlers/searchCacheGeneration.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L28 值导入 · `currentSearchCacheGeneration, invalidateSearchCache`。搜索读取当前代数，写入开始时使旧代失效。 |
| E-T06-D2-01 | `src/tools/runtime/handlers/terminal.ts` → `src/shared/projectPath.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L55 值导入 · `resolveProjectPath`。工作目录按同一项目边界解析。 |
| E-T06-D2-02 | `src/tools/runtime/handlers/terminal.ts` → `src/tools/runtime/handlers/searchCacheGeneration.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L69 值导入 · `invalidateSearchCache`。执行尝试结束后使缓存失效。 |
| E-T06-D2-03 | `src/tools/runtime/handlers/terminal.ts` → `src/tools/runtime/handlers/terminalSafety.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L70 值导入 · `checkTerminalCommandAllowlist, checkTerminalCommandSafety`。处理器同时复用安全检查与白名单检查。 |
| E-T06-D2-04 | `src/agent/policies/SafetyPolicy.ts` → `src/agent/policies/Policy.ts` | 未覆盖：静态导入由源码核对，行为断言见下文。 | L3 混合导入 · `Policy, type PolicyContext`。Policy 是基类，PolicyContext 只在类型位置使用。 |

## 读图时如何区分检查和执行？

**谁有权拒绝。** `SafetyPolicy.ts` 直接复用命令安全检查。`accessGates.ts` 通过运行时策略判断请求，并在能力提供白名单时调用白名单检查。`terminal.ts` 自己也会调用检查函数。因此既有执行前的策略路径，也有处理器入口的检查。图中没有把运行时注入补成文件导入。

**为什么路径检查不能替代授权。** 两个处理器都使用 `resolveProjectPath`。它负责把请求落在允许的项目范围内。能解析路径，不代表代码写入已经通过读取版本校验，也不表示宿主允许启动进程。

**什么时候旧搜索失效。** `code.ts` 在开始写入时使搜索缓存失效。`terminal.ts` 在执行尝试结束后的清理路径使缓存失效。命令可能先改动文件再失败，因此不能用退出码判断缓存能否沿用。若在执行前拒绝，则没有进入这条执行清理路径。

**如何验证。** 从[危险命令在启动前被拒绝](call-flow.md#evidence-E-T06-C1-01)看执行器调用次数，再从[执行后刷新缓存](call-flow.md#evidence-E-T06-C2-01)和[文件写入前核对版本](call-flow.md#evidence-E-T06-C2-03)验证副作用边界。命令的超时或失败回执不能证明磁盘未改变。

[回到专题](overview.md) · [追踪实际调用](call-flow.md)
