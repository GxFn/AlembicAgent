---
schemaVersion: 1
diagramId: 12-build-contracts-calls
topic: "12"
title: 构建、边界与发布 · 真实调用
viewType: call-flow
truthKind: current-code
reviewDepth: L2
verifiedAt: 2026-12-12
baselineCommit: 48cf4408e67246ca6d2eb519d9ba00538879f330
documentationOwner: AlembicAgent 架构文档维护者
sourcePaths:
  - scripts/build-agent.mjs
  - scripts/fixtures/strict-public-connected-probe.mjs
  - scripts/guard-agent-release-package.mjs
  - scripts/lint-agent-public-api-boundary.mjs
  - scripts/probe-agent-public-strict-consumer.mjs
  - scripts/smoke-agent-public-signatures.mjs
  - scripts/stage-agent-publish-package.mjs
  - src/agent/evaluation/DurableSemanticReviewRuntime.ts
  - src/agent/profiles/presets/index.ts
  - src/evaluation.ts
  - src/production.ts
testPaths:
  - test/contract-surface.test.ts
  - test/durable-semantic-review-runtime.test.ts
contractPaths:
  - .github/workflows/ci.yml
  - config/agent-public-api-boundary.json
  - config/agent-public-api-signatures.json
  - package.json
  - tsconfig.json
refreshTriggers:
  - package.json
  - tsconfig.json
sourceFingerprint: sha256:7850f5c4627651a21528db8394951c39697c1ab1f4f490e07b6466f0d373c7b9
testEvidence: anchored
externalContracts:
  - "@alembic/core：公开包端口，本图不递归扫描其实现；宿主装配只核对本仓契约。"
reviewRecord: evidence/readings.json
generatedBy: mixed
---

# 构建、边界与发布 · 真实调用

从清理、编译到暂存清单，再看公开出口如何验证。评估脚本是各自独立的入口。

[职责与边界](overview.md) · [直接依赖](file-dependency.md)

图中调用边经实现正文核对；AST只用于符号定位。接口／注入对象是调用端口，不据此推定所有宿主实现相同。测试表记录已定位的精确声明和断言边界；实际执行、展开后的参数化用例身份及当前输入一致性见页面证据。

## 为什么工作区能运行，发布前还要重新检查？

工作区依赖相邻源码，发布包则必须能在另一台机器上找到依赖。两条路径验证不同的事实。

| 检查时点 | 实际读什么 | 发现不一致时的行为 |
| --- | --- | --- |
| 在产品根目录打包之前 | 根 package.json 和锁文件根记录的 dependencies、optionalDependencies、peerDependencies、devDependencies | 发现以 `file:../` 开头的依赖时，保护脚本阻断发布。不能据此推断它扫描了所有可能的本地路径写法。 |
| 准备独立的暂存包 | Agent 和 Core 清单、构建目录、Core 提交与工作树 | Core 有未提交变化时不能把它描述为精确源码提交，暂存停止。Agent 的工作树状态单独记录。 |
| 生成暂存清单 | 克隆开发清单，读取 Core 的 package version | 在副本中改用该版本、加入来源记录、移除开发期 prepack，随后复查剩余工作区依赖。 |
| 下游使用 | 入口、运行时签名、类型和宿主环境 | 导出存在与宿主能成功消费是两项判断。Atlas 的独立构建只验证图谱。 |

核对 `scripts/guard-agent-release-package.mjs#collectLocalWorkspaceDependencies`、`scripts/stage-agent-publish-package.mjs#createStagedManifest` 和 `scripts/stage-agent-publish-package.mjs#withoutLifecycleHardGate`。这里按脚本读取执行条件，本次没有生成或发布产品包。

## 本地构建与发布清单各检查什么

```mermaid
flowchart TB
  accTitle: 交接 · build-agent · result、外部端口 · node:child_process
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["build-agent.mjs · result"]
  n1["外部端口 · node:child_process"]
  n2["scripts/stage-agent-publish-package.mjs · createStagedManifest"]
  n3["scripts/stage-agent-publish-package.mjs · withoutLifecycleHardGate"]
  n4["scripts/lint-agent-public-api-boundary.mjs · validatePublicContractMatrix"]
  n5["scripts/lint-agent-public-api-boundary.mjs · compareSets"]
  n6["scripts/smoke-agent-public-signatures.mjs · compareEntries"]
  n7["scripts/smoke-agent-public-signatures.mjs · fail"]
  n0 -->|"E-T12-C1-01 执行 TypeScript 构建"| n1
  n2 -->|"E-T12-C1-02 移除暂存包 prepack 硬门"| n3
  n4 -->|"E-T12-C1-03 核对公开职责矩阵覆盖"| n5
  n6 -->|"E-T12-C1-04 报告运行时签名漂移"| n7
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| build-agent.mjs · result | `scripts/build-agent.mjs#result`；声明或调用端口；动态实现的绑定条件见下表。 |
| 外部端口 · node:child_process | 外部合同 `node:child_process#spawnSync`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/stage-agent-publish-package.mjs · createStagedManifest | `scripts/stage-agent-publish-package.mjs#createStagedManifest`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/stage-agent-publish-package.mjs · withoutLifecycleHardGate | `scripts/stage-agent-publish-package.mjs#withoutLifecycleHardGate`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/lint-agent-public-api-boundary.mjs · validatePublicContractMatrix | `scripts/lint-agent-public-api-boundary.mjs#validatePublicContractMatrix`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/lint-agent-public-api-boundary.mjs · compareSets | `scripts/lint-agent-public-api-boundary.mjs#compareSets`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/smoke-agent-public-signatures.mjs · compareEntries | `scripts/smoke-agent-public-signatures.mjs#compareEntries`；声明或调用端口；动态实现的绑定条件见下表。 |
| scripts/smoke-agent-public-signatures.mjs · fail | `scripts/smoke-agent-public-signatures.mjs#fail`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T12-C1-01 | `scripts/build-agent.mjs#result` → `node:child_process#spawnSync` | 未覆盖：本轮只读脚本；未运行会写 dist 的 build。结果以子进程 status/error 为准。 | 模块顶层 result 的初始化实际调用 spawnSync(process.execPath,[typescript/bin/tsc,'-p','tsconfig.json'])；之前 rmSync 清理本仓 dist。这是进程调用，不是 import 边。 |
| E-T12-C1-02 | `scripts/stage-agent-publish-package.mjs#createStagedManifest` → `scripts/stage-agent-publish-package.mjs#withoutLifecycleHardGate` | 未覆盖：未找到并阅读此 helper 的独立 unit test；脚本自身随后检查暂存 manifest 不含 file:../，本轮未执行 staging。 | 生成暂存 manifest 时复制 scripts 并删除 prepack；开发根门仍保留，Core 依赖改为读取到的 registry version。 |
| E-T12-C1-03 | `scripts/lint-agent-public-api-boundary.mjs#validatePublicContractMatrix` → `scripts/lint-agent-public-api-boundary.mjs#compareSets` | `test/contract-surface.test.ts#case:classifies%20the%20new%20facades%20as%20stable%20with%20exact%20runtime%20signatures`；关联测试检查 strict facade 在 stable 分类和签名表中；不直接执行 lint helper，因此此边的运行结果未在本轮验证。 | 验证 matrix 每项必需字段/Host owns 边界后，实际 compareSets 将矩阵 exports 与 package exports 对齐。 |
| E-T12-C1-04 | `scripts/smoke-agent-public-signatures.mjs#compareEntries` → `scripts/smoke-agent-public-signatures.mjs#fail` | `test/contract-surface.test.ts#case:keeps%20the%20context%2Fmemory%2Fprompts%20runtime%20names%2C%20kinds%20and%20hashes%20equal%20to%20the%20frozen%20snapshot`；关联测试重复检查 names/kinds/hash；该契约不比较函数参数、返回类型或业务语义 ABI。 | 比较动态 import 结果中的缺失/新增名字、runtime kind、count 与 hash，发现任一漂移就累计 failure 并令脚本失败。 |

## 评估脚本实际接入了哪些公开能力

```mermaid
flowchart TB
  accTitle: 交接 · fixtures/strict-public-connected-probe · runProbe、fixtures/strict-public-connected-probe · createRealExecutorFixture
  accDescr: 本组列出当前实现的有界调用关系，回调与依赖注入按证据表解释。
  n0["fixtures/strict-public-connected-probe.mjs · runProbe"]
  n1["fixtures/strict-public-connected-probe.mjs · createRealExecutorFixture"]
  n2["fixtures/strict-public-connected-probe.mjs · createDurableReviewProbe"]
  n3["fixtures/strict-public-connected-probe.mjs · executeDurableReviewRuntimeProbe"]
  n4["DurableSemanticReviewRuntime.ts · createDurableSemanticReviewRuntime"]
  n0 -->|"E-T12-C2-01 建立真实事实执行底座"| n1
  n2 -->|"E-T12-C2-02 运行耐久审查连接证明"| n3
  n3 -->|"E-T12-C2-03 消费公开审查工厂"| n4
```

### 本图术语说明

| 术语／节点 | 含义与范围 |
| --- | --- |
| fixtures/strict-public-connected-probe.mjs · runProbe | `scripts/fixtures/strict-public-connected-probe.mjs#runProbe`；声明或调用端口；动态实现的绑定条件见下表。 |
| fixtures/strict-public-connected-probe.mjs · createRealExecutorFixture | `scripts/fixtures/strict-public-connected-probe.mjs#createRealExecutorFixture`；声明或调用端口；动态实现的绑定条件见下表。 |
| fixtures/strict-public-connected-probe.mjs · createDurableReviewProbe | `scripts/fixtures/strict-public-connected-probe.mjs#createDurableReviewProbe`；声明或调用端口；动态实现的绑定条件见下表。 |
| fixtures/strict-public-connected-probe.mjs · executeDurableReviewRuntimeProbe | `scripts/fixtures/strict-public-connected-probe.mjs#executeDurableReviewRuntimeProbe`；声明或调用端口；动态实现的绑定条件见下表。 |
| DurableSemanticReviewRuntime.ts · createDurableSemanticReviewRuntime | `src/agent/evaluation/DurableSemanticReviewRuntime.ts#createDurableSemanticReviewRuntime`；声明或调用端口；动态实现的绑定条件见下表。 |

| 编号 | 代码依据 | 测试依据 | 关系与可证明范围 |
| --- | --- | --- | --- |
| E-T12-C2-01 | `scripts/fixtures/strict-public-connected-probe.mjs#runProbe` → `scripts/fixtures/strict-public-connected-probe.mjs#createRealExecutorFixture` | 未覆盖：脚本为 smoke:strict-consumer 的运行体，自带 report 断言；本轮未运行。模型/部分语义权威仍是 fixture，realExecutor 不等于真实 LLM。 | probe 实际创建控制根、生产 evidence authority、Core fact backend/executor 与 execution receipts，再交给后续语义/producer fixture。 |
| E-T12-C2-02 | `scripts/fixtures/strict-public-connected-probe.mjs#createDurableReviewProbe` → `scripts/fixtures/strict-public-connected-probe.mjs#executeDurableReviewRuntimeProbe` | 未覆盖：运行体校验 provider/witness 各一次、compiled prompt 一致、fresh-process reopen；本轮只核对实现。 | 从真实 executionReceipts/witness、语义/producer fixture 构造 request 后实际调用 durable runtime probe。 |
| E-T12-C2-03 | `scripts/fixtures/strict-public-connected-probe.mjs#executeDurableReviewRuntimeProbe` → `src/agent/evaluation/DurableSemanticReviewRuntime.ts#createDurableSemanticReviewRuntime` | `test/durable-semantic-review-runtime.test.ts#case:loads%20the%20authoritative%20Agent%20ledger%2C%20invokes%20the%20provider%20with%20Core%20prompt%2C%20and%20emits%20a%20fresh-process%20V5%20durable%20attestation`；相关行为用例真实读台账与 fresh-process V5 验证，provider 输出是 deterministic passingDecisionFromCompiledPrompt。 | 实际 await 从 @alembic/agent/production 解析到的工厂，注入临时 Ed25519 key、真实 ledger facet 与确定性 provider；调用 execute 后由 Core 验签，并新进程重开 ledger。 |

## 入口迁移不删除真实能力

当前fixture仍从evaluation取得createFrozenEvidenceProjection、IndependentValueReviewer与InvestigatedEmptyReviewer；createDurableSemanticReviewRuntime与DurableSemanticReviewRuntimeError明确从production导入。`src/evaluation.ts`与`src/production.ts`的再导出分工是当前静态事实；上方durable调用E边保持同一实现目标，仅更正消费入口。

`test/contract-surface.test.ts#case:withdraws%20FanOutStrategy%20from%20%60.%60%20and%20%60.%2Fagent%60%20and%20the%20durable%20runtime%20from%20%60.%2Fevaluation%60`锁定公开入口撤回范围。公开函数路径迁移、运行时实现仍存、消费者测试通过是三个不同结论；实际执行见页面证据。

## 当前工具链

产品包在 `package.json` 声明 Node.js >= 26.13.1。仓库工作流选择 Node 26，先构建相邻 Core，再检查 Agent 和包入口。Atlas 是独立文档包，不能用它的最低引擎版本决定产品兼容性。
