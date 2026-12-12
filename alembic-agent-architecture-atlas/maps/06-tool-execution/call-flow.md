---
schemaVersion: 1
diagramId: 06-tool-execution-calls
topic: "06"
title: 工具执行与安全 · 真实调用
viewType: call-flow
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - src/tools/runtime/adapter/ToolRouterAdapter.ts
  - src/shared/operation.ts
  - src/agent/utils/toolOutcomes.ts
  - src/agent/policies/SafetyPolicy.ts
  - src/agent/profiles/presets/index.ts
  - src/agent/runtime/toolPipeline/accessGates.ts
  - src/shared/projectPath.ts
  - src/tools/runtime/cache/DeltaCache.ts
  - src/tools/runtime/compressor/OutputCompressor.ts
  - src/tools/runtime/handlers/code.ts
  - src/tools/runtime/handlers/searchCacheGeneration.ts
  - src/tools/runtime/handlers/terminal.ts
  - src/tools/runtime/handlers/terminalSafety.ts
  - src/tools/runtime/router.ts
testPaths:
  - test/code-outline-port.test.ts
  - test/runtime-terminal-safety.test.ts
  - test/tool-availability.test.ts
  - test/tool-runtime-contract.test.ts
contractPaths: []
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:08304bcb0d67afbbf4ab07cb986720f965237eeec533f184e2a356dc86b5f5da
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 工具执行与安全 · 真实调用

先定位拒绝发生在调用前还是调用后。前置拒绝与已执行但失败，对文件状态和搜索缓存的含义不同。

[职责与边界](overview.md) · [直接依赖](file-dependency.md) · [当前全文与失败审阅](full-source-review.md)

图中调用边经实现正文核对；AST只用于符号定位。接口／注入对象是调用端口，不据此推定所有宿主实现相同。测试表记录已定位的精确声明和断言边界；实际执行、展开后的参数化用例身份及当前输入一致性见页面证据。

## 有输出却报告错误，应该相信哪一项？

以退出码 137 为例。退出码描述进程结局，标准输出和错误输出描述已捕获的内容，传入的取消信号才提供这条路径的中断分类。三者不能互相替代。

| 执行器已经返回 137 | `terminalFailureStatus` | 输出与诊断 |
| --- | --- | --- |
| 外部信号没有中止 | `error` | 原因未知，不能仅凭退出码推定超时。 |
| 信号已中止，原因是名为 TimeoutError 的 Error | `timeout` | 保留可以取得的部分输出。 |
| 信号已中止，其他原因 | `aborted` | 同样保留可取得的内容。 |

这里的处理器可以返回 `ok: true`，同时在 `_meta.resultStatus` 写入失败终态。适配器优先使用显式状态，`readToolObservation` 也会检查失败状态。只看 ok 就会把一条中断的命令误读成执行成功。

另外要分清**处理器拒绝**和**路由拒绝**。缺少沙箱且没有显式降级许可时，终端处理器明确写入 blocked。某些命令、目录或白名单检查直接走普通 fail，适配器按 error 处理。审计里的 blocked 标签说明拒绝原因，不保证信封中的 status 也是 blocked。

检查 `src/tools/runtime/handlers/terminal.ts#terminalFailureStatus`、`src/shared/operation.ts#isDeadlineAbort`、`src/tools/runtime/adapter/ToolRouterAdapter.ts#ToolRouterAdapter.toEnvelope` 和 `src/agent/utils/toolOutcomes.ts#readToolObservation`。

- 同一个退出码，三种不同信号，断言 stderr 保留、控制字符移除与准确终态。　`test/runtime-terminal-safety.test.ts#case:preserves%20stderr%20from%20137%20%24label%20without%20changing%20its%20terminal%20status`
- 没有执行器时，进程启动标记文件不会出现。　`test/runtime-terminal-safety.test.ts#case:refuses%20to%20run%20when%20no%20sandbox%20executor%20is%20injected`
- 核对失败路径的审计分类与原始命令信息的边界。　`test/runtime-terminal-safety.test.ts#case:writes%20a%20stable%20audit%20classification%20for%20every%20failure%20path%20without%20the%20command%20text`

## 终端如何检查命令、选执行器并保留输出

```mermaid
flowchart TB
  accTitle: 交接 · handlers/terminal · handleExec、handlers/terminalSafety · checkTerminalCommandSafety
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["handlers/terminal.ts · handleExec"]
  n1["handlers/terminalSafety.ts · checkTerminalCommandSafety"]
  n2["handlers/terminalSafety.ts · checkTerminalCommandAllowlist"]
  n3["handlers/terminal.ts · execAndInvalidateSearchCache"]
  n4["handlers/terminal.ts · execInSandboxOrDirect"]
  n0 -->|"E-T06-C1-01 静态命令检查"| n1
  n0 -->|"E-T06-C1-02 应用能力正向清单"| n2
  n0 -->|"E-T06-C1-03 交给执行边界"| n3
  n3 -->|"E-T06-C1-04 调用宿主或显式降级进程"| n4
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| handlers/terminal.ts · handleExec | `src/tools/runtime/handlers/terminal.ts#handleExec`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/terminalSafety.ts · checkTerminalCommandSafety | `src/tools/runtime/handlers/terminalSafety.ts#checkTerminalCommandSafety`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/terminalSafety.ts · checkTerminalCommandAllowlist | `src/tools/runtime/handlers/terminalSafety.ts#checkTerminalCommandAllowlist`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/terminal.ts · execAndInvalidateSearchCache | `src/tools/runtime/handlers/terminal.ts#execAndInvalidateSearchCache`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/terminal.ts · execInSandboxOrDirect | `src/tools/runtime/handlers/terminal.ts#execInSandboxOrDirect`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T06-C1-01 | `src/tools/runtime/handlers/terminal.ts#handleExec` → `src/tools/runtime/handlers/terminalSafety.ts#checkTerminalCommandSafety` | `test/runtime-terminal-safety.test.ts#case:writes%20a%20stable%20audit%20classification%20for%20every%20failure%20path%20without%20the%20command%20text`；以 sudo whoami 覆盖 security block，并断言审计稳定分类且不含命令原文；该测试不等于 canonical blocked 信封已实现。 | cwd 解析与 timeout 归一之后调用共享 shell 安全检查；不安全命令直接 fail，不启动执行器。 |
| E-T06-C1-02 | `src/tools/runtime/handlers/terminal.ts#handleExec` → `src/tools/runtime/handlers/terminalSafety.ts#checkTerminalCommandAllowlist` | `test/runtime-terminal-safety.test.ts#case:blocks%20git%20with%20a%20subdirectory%20cwd%20before%20the%20sandbox%20executor%20through%20the%20Evolution%20router`；用例验证 Evolution 下非项目根 cwd 的 git 调用在 sandbox executor 前被拦截。 | 只有 ctx.commandAllowlist 存在时追加 bin/参数检查，并传入 cwdIsProjectRoot；Evolution 使用只读取证清单。 |
| E-T06-C1-03 | `src/tools/runtime/handlers/terminal.ts#handleExec` → `src/tools/runtime/handlers/terminal.ts#execAndInvalidateSearchCache` | `test/runtime-terminal-safety.test.ts#case:re-runs%20code.search%20after%20the%20executor%20was%20invoked%20(%25s)`；参数化 exit0/exit1/exit137/throw/timeout/plain-exec：执行先真实改盘，后续同 cache 搜索 total=0 且 cached=false。 | 通过前置门后调用执行包装；包装在成功、非零退出、137、抛错等 settle 后统一失效搜索缓存。 |
| E-T06-C1-04 | `src/tools/runtime/handlers/terminal.ts#execAndInvalidateSearchCache` → `src/tools/runtime/handlers/terminal.ts#execInSandboxOrDirect` | `test/tool-availability.test.ts#case:blocks%20terminal.exec%20before%20starting%20a%20process%20when%20the%20injected%20executor%20has%20no%20exec%20method`；注入对象缺少 exec 时 handler 默认 blocked，不因对象真值自动启用 plain exec。 | 优先 await sandboxExecutor.exec(command,{cwd,projectRoot,timeout,signal,intent})；只有 allowUnsandboxedTerminal===true 才可 plain exec。宿主执行器是注入边界。 |

## 文件版本、真实路径和搜索失效分别在哪里检查

```mermaid
flowchart TB
  accTitle: 交接 · terminal · execAndInvalidateSearchCache、searchCacheGeneration · invalidateSearchCache
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["terminal.ts · execAndInvalidateSearchCache"]
  n1["searchCacheGeneration.ts · invalidateSearchCache"]
  n2["handlers/code.ts · handleWrite"]
  n3["handlers/code.ts · checkProtectedWritePath"]
  n4["handlers/code.ts · checkWriteFreshness"]
  n5["handlers/code.ts · readSingleFile"]
  n6["handlers/code.ts · resolveProjectFilePath"]
  n0 -->|"E-T06-C2-01 执行完成后撤销旧搜索"| n1
  n2 -->|"E-T06-C2-02 阻止保护路径写入"| n3
  n2 -->|"E-T06-C2-03 检查读后写基线"| n4
  n5 -->|"E-T06-C2-04 限定读取根"| n6
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| terminal.ts · execAndInvalidateSearchCache | `src/tools/runtime/handlers/terminal.ts#execAndInvalidateSearchCache`；声明或调用端口；动态实现的绑定条件见下表。 |
| searchCacheGeneration.ts · invalidateSearchCache | `src/tools/runtime/handlers/searchCacheGeneration.ts#invalidateSearchCache`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/code.ts · handleWrite | `src/tools/runtime/handlers/code.ts#handleWrite`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/code.ts · checkProtectedWritePath | `src/tools/runtime/handlers/code.ts#checkProtectedWritePath`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/code.ts · checkWriteFreshness | `src/tools/runtime/handlers/code.ts#checkWriteFreshness`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/code.ts · readSingleFile | `src/tools/runtime/handlers/code.ts#readSingleFile`；声明或调用端口；动态实现的绑定条件见下表。 |
| handlers/code.ts · resolveProjectFilePath | `src/tools/runtime/handlers/code.ts#resolveProjectFilePath`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T06-C2-01 | `src/tools/runtime/handlers/terminal.ts#execAndInvalidateSearchCache` → `src/tools/runtime/handlers/searchCacheGeneration.ts#invalidateSearchCache` | `test/runtime-terminal-safety.test.ts#case:re-runs%20code.search%20after%20the%20executor%20was%20invoked%20(%25s)`；每种执行结局只记录一次 generation=1，日志不含 small.ts 或 sed 文本。 | finally 推进缓存实例 WeakMap 代数；执行中产生的旧代数搜索条目也会失效。 |
| E-T06-C2-02 | `src/tools/runtime/handlers/code.ts#handleWrite` → `src/tools/runtime/handlers/code.ts#checkProtectedWritePath` | `test/tool-runtime-contract.test.ts#case:surfaces%20the%20denial%20as%20a%20blocked%20envelope%20with%20the%20diagnostic%20through%20the%20host%20adapter`；写 .env.local 返回 blocked、code_write_protected_path、blockedTools，文件仍不存在。 | 同时检查请求路径和 realpath 后路径的保护段；在 freshness、建目录和写盘前拒绝 .git/node_modules/.env 类路径。 |
| E-T06-C2-03 | `src/tools/runtime/handlers/code.ts#handleWrite` → `src/tools/runtime/handlers/code.ts#checkWriteFreshness` | `test/tool-runtime-contract.test.ts#case:state%202%20(CG-3)%3A%20rejects%20a%20write%20when%20the%20file%20changed%20externally%20since%20last%20read`；先读后带外改盘，再写被拒；原带外内容完整保留，error 带 changed externally 与重读提示。 | 先确认磁盘存在性；存在且注入 deltaCache 时必须有先读指纹，且检查时磁盘内容仍 fresh；拒绝时提示重新 code.read。无 deltaCache 时透传；检查与后续普通 writeFile 之间不是原子 compare-and-swap，现有顺序外改测试不证明并发窗口已消除。 |
| E-T06-C2-04 | `src/tools/runtime/handlers/code.ts#readSingleFile` → `src/tools/runtime/handlers/code.ts#resolveProjectFilePath` | `test/tool-runtime-contract.test.ts#case:rejects%20code.%25s%20through%20a%20symlink%20outside%20the%20project`；read/write 两个参数化场景均拒绝根外 symlink，根外文件保持原内容。 | 读取前解析项目内真实路径；超根/符号链接越界返回文件级错误，合法路径才 fs.readFile。 |

## 大纲能力的单一宿主入口

`src/tools/runtime/handlers/code.ts#buildAstOutline`现在只调用ctx.outlineFile(absPath, relPath)。`test/code-outline-port.test.ts#case:reads%20only%20outlineFile%20even%20when%20a%20retired%20astAnalyzer%20is%20also%20injected`断言即使注入旧astAnalyzer也只调用新端口；`test/code-outline-port.test.ts#case:no%20longer%20serves%20the%20retired%20astAnalyzer%20duck%20type`断言仅旧端口时不执行它；`test/code-outline-port.test.ts#case:reports%20a%20throwing%20port%20as%20analyzer-error%20with%20the%20error%20class`断言抛错归为analyzer-error。缺端口/no-definitions时code.read可降头尾预览，code.outline返回不可用；不能把降级预览当全文证据。

terminal的黑名单调用保持原E边，内部识别已切换为raw切块还原加token归属检查；详细新边在[写法识别与拒绝](terminal-failures-and-contracts.md)。断言已定位，实际执行见页面证据。
