# @alembic/agent

[English](README.md) | 简体中文

Alembic Agent 是 Alembic 的独立 Agent 运行时包:一个统一的 ReAct
(Thought → Action → Observation)执行引擎、覆盖五家厂商的 AI
provider/transport 栈、以及契约优先的工具系统 —— 从 Alembic
产品仓库中抽离,供宿主通过依赖注入嵌入使用。

- **TypeScript + ESM(NodeNext),Node.js >= 26.13.1**,使用 Biome 统一格式化与 lint。
- 确定性能力(ProjectContext、知识持久化、维度配置、日志)**不在本仓实现**,
  一律通过 `@alembic/core` 包入口消费。

## 本包是什么 / 不是什么

**是:**

- **Agent 执行引擎** —— 唯一的 `AgentRuntime` ReAct 内核,叠加 Strategy
  编排、Policy 约束、Capability 组合与分层记忆/上下文。
- **AI provider 适配层** —— 统一的 `AiProvider` 抽象收敛 OpenAI、Claude、
  Google Gemini、DeepSeek、Ollama 五家厂商,含各厂商 transport、可靠性控制
  (重试 / 熔断 / 并发 / 429 冷却)、参数守卫与结构化输出修复。
- **工具系统** —— 单源工具注册表 + `ToolRouter` + kernel 契约,内建
  `code` / `terminal` / `knowledge` / `graph` / `memory` / `meta` / `evidence`
  七类 handler,附终端安全模型与输出压缩。

**不是:**

- 不含 Core 确定性内核(在 `@alembic/core`)。
- 不含 Dashboard UI(在 `AlembicDashboard`)。
- 不含 Codex MCP / marketplace / 插件交付壳(在 `AlembicPlugin`)。
  宿主只负责构造 `AgentRunInput` 并调用服务层。

以上边界由冻结的可执行 manifest(`AgentRuntimeResponsibility`、
`AgentInterfaceContract`、`AgentRuntimeBoundary`)固化,并由边界 lint
门禁强制(见[验证](#验证))。

## 架构

```mermaid
flowchart TD
  Host[Host: AgentRunInput] --> Service[AgentService: profile compilation]
  Service --> Builder[AgentRuntimeBuilder: capabilities, strategy, policies]
  Builder --> Runtime[AgentRuntime: ReAct loop]
  Runtime <--> AI[AiProvider / LLMGateway / Transport]
  Runtime <--> Tools[ToolExecutionPipeline / Router / Handler]
  Runtime --> Result[Status, phase outcomes, usage, diagnostics]
```

基线 preset(一个 profile 声明 capabilities、strategy、policies;
`AgentProfileCompiler` 把所有 profile 输入形态统一编译成
`CompiledAgentProfile`):

| Preset      | Capabilities            | Strategy          | Policies          |
| ----------- | ----------------------- | ----------------- | ----------------- |
| `chat`      | Conversation + Analysis | Single            | Budget(8 轮)    |
| `insight`   | Analysis + Knowledge    | Pipeline          | Budget + Quality  |
| `evolution` | Evolution analysis      | Pipeline          | Budget + Quality  |

领域化 run(`src/agent/runs/`:plan、scan、evolution、relation、
translation、module mining)以领域 profile 与结果投影包装同一个服务入口。
`AgentRunCoordinator` 负责扇出:切分 → 并行 child run(child runner 就是
`AgentService.run` 本身)→ 合并;child 失败转为部分结果,不会炸掉整批。

## 目录地图

| 目录 | 职责 |
| ---- | ---- |
| `src/agent/service/` | `AgentService` 入口、`AgentRuntimeBuilder` DI 装配、run 契约、系统运行上下文工厂 |
| `src/agent/runtime/` | `AgentRuntime` ReAct 内核、`LoopContext`、`ExitController`、`BudgetController`、`ToolExecutionPipeline`、LLM 输入装配/计量、钩子/事件/诊断、冻结接口契约、PCV 节点证据(observe-only) |
| `src/agent/profiles/` | Preset、可序列化 profile 定义、`AgentProfileCompiler`、注册表 |
| `src/agent/strategies/` | `Single` / `FanOut` / `Pipeline` 编排策略 |
| `src/agent/policies/` | `PolicyEngine` 与 Budget / Safety / QualityGate 三类 policy |
| `src/tools/runtime/toolsets/` | Capability 注册表(技能 + 工具白名单组合) |
| `src/agent/memory/` + `src/agent/evidence/` | 三层记忆(`ActiveContext` 工作记忆 / `SessionStore` 会话记忆 / `PersistentMemory` SQLite 语义记忆),由 `MemoryCoordinator` 统一协调;证据采集与情节固化 |
| `src/agent/context/` | `ContextWindow`(多级递进压缩)、`ExplorationTracker` 探索追踪、计划跟踪、nudge 引导 |
| `src/agent/prompts/` | Insight 提示词体系(analyst → producer → gate → evolver)与扫描提示词 |
| `src/agent/runs/` + `coordination/` + `tasks/` | 领域化 run、扇出协调、宿主 task 处理器 |
| `src/ai/` | `AiProvider` 抽象、`LLMGateway`、各厂商 transport、`ModelRegistry`、可靠性、`ParameterGuard`、结构化输出 |
| `src/tools/` | kernel 契约、`UnifiedToolCatalog`、runtime 注册/路由、handler、终端安全、输出压缩器 + CLI parser、`DeltaCache` |

## 包出口

子路径入口(见 `package.json` 的 `exports`):`.`、`./agent`、`./service`、
`./runtime`、`./prompts`、`./domain`、`./tasks`、`./profiles`、`./ai`、
`./tools/runtime`、`./memory`、`./context`、`./runs`、`./production`、`./evaluation`。

内部 import 使用 `#agent/*`、`#ai/*`、`#shared/*`、`#tools/*` 别名
(`alembic-dev` 条件下解析到 `src/`,否则解析到 `dist/`)。

## 关键运行时保证

阶段尝试、部分结果、知识持久化回执与内部分层详见[执行生命周期](docs/execution-lifecycle.md)。
严格门禁、回执分层及宿主管理端口要求见[Strict 生产合同](docs/strict-production.md)。

- **结构化执行结果** —— 单次 runtime 执行错误被归一为完整的
  `AgentRunResult`,状态归一为五态(success / blocked / aborted / timeout /
  error);冻结的 `AgentInterfaceContract` 固化结果分支、普通输出策略与
  失败分类学。输入校验、profile 编译和装配错误会抛出异常，由宿主处理。
- **预算与退出** —— session 预算压力触发分级上下文压缩;显式预算耗尽、
  终止由 max-iterations / timeout / `ExitController` 退出信号负责,并有
  强制总结兜底,在允许收尾时保留已有成果；取消和超时不会追加模型总结。
- **工具安全** —— `terminal` 在全局危险命令黑名单 + 只读 allowlist
  双层安全下执行,经宿主注入的沙箱执行器运行(执行器报告的降级会记审计);
  未注入执行器时默认拒绝,除非宿主显式设置 `allowUnsandboxedTerminal`;`code.write` 强制
  写前新鲜度门(read-before-write / TOCTOU),由读取视图内共享的
  `DeltaCache` 支撑，文件版本指纹与全文可见性分开记录，循环/运行结束时释放宿主状态。
  端口与生命周期规则见[工具宿主接入](docs/tool-host-integration.md)。
- **可观测优先** —— 钩子、事件总线、诊断收集器,加上 observe-only 的
  PCV 节点证据引擎(grounding enforcement 默认 `off`);每条
  fallback / 降级 / 重试路径都记录触发条件与选择路径。
- **Token 纪律** —— LLM 输入经计量与预算裁剪；终端输出先去 ANSI，再按格式解析，
  通用降级才折叠重复行。stderr 保留，不确定或不完整格式回到原文。
  头尾截断的提示也计入预算；结构化搜索保留完整证据行，遗漏项另给定位。

## 安装与本地开发

Workspace 本地开发刻意通过相邻源码 checkout 消费 Core
(local-source-first 基线):

```json
"@alembic/core": "file:../AlembicCore"
```

```bash
npm install
npm run build        # tsc -> dist/
npm test             # vitest run(mock provider,不需要真实 API key)
```

源码导入的运行时依赖:`@alembic/core`;Vercel AI SDK 的 provider 包
(`@ai-sdk/openai`、`@ai-sdk/anthropic`、`@ai-sdk/google`、`@ai-sdk/deepseek`、
`@ai-sdk/provider`)及其 peer 依赖 `zod`;`ajv` + `ajv-formats`(结构化输出与工具参数
校验);`undici`(代理 dispatcher)。`package.json` 另声明了 `better-sqlite3` 与
`drizzle-orm`,但没有源码模块导入它们:Agent 记忆使用调用方注入的 SQLite 句柄,只有
测试直接加载 `better-sqlite3`。

## 验证

改一处实现时，可先用 `npm run test:related -- scripts/lint-layer-contract.mjs` 找到静态依赖它的测试。
改动跨越宿主、运行时或工具边界时，用 `npm run test:quick` 验证主调用链。
`npm test` 保留全量回归，首次运行前先构建。默认只展示失败用例的日志，调试成功路径可用
`npm test -- --silent=false`。详见[按架构边界选择验证范围](docs/testing.md)。

`npm run check:contracts` 检查代码和依赖边界，构建时完成类型检查，再核对公开签名和验证下限。
`npm run check:ci` 接着跑全量测试。`npm run check` 还会用同一份构建产物验证宿主接入。

| 门禁 | 强制内容 |
| ---- | -------- |
| `lint:agent-import-boundary` / `lint:core-import-boundary` | 只允许包入口 import;不得伸进 Core 内部路径 |
| `lint:public-api-boundary` + `smoke:public-signatures` | 冻结的公共 API 表面与签名 |
| `lint:layer-contract` / `lint:space-edges` | 分层与模块边规则 |
| `lint:doctrine` | 副作用信条 —— 无 import-time 工作,副作用一律经注入端口流动(见 `docs/side-effect-doctrine-census.md`) |
| `lint:naming` / `lint:retired-symbols` | 命名规则;已退役符号不得复活 |
| `lint:implicit-keys` | 无类型共享容器(sharedState / strategyContext / phaseResults)上的每个 `_xxx` 键都在 `config/implicit-keys.json` 登记容器与写入方;无人写入的通道必须写明保留原因 |
| `verify:validation-floor` | 最低验证下限 |
| `test` | vitest 套件(`test/`),含接口契约、终端安全、PCV observe-only 表征/验收测试 |

AI provider 改动必须用 mock provider 通过测试 —— 测试绝不依赖真实
API key。入口点的已声明副作用固化在 `docs/entrypoint-effects.md` 与
`test/entrypoint-effects.test.ts`。

模型接入、取消、schema 验证与 SDK 兼容边界见 [LLM 接入与调用合同](docs/llm-adapters.md)。

## 发布

发布预览单独 staging:

```bash
npm run release:pack-preview
```

`release:stage` 先构建,再把发布包 stage 到 `tmp/release/` 下;staged
manifest 会把本地 `file:../AlembicCore` 依赖替换成 registry 版
`@alembic/core`,并把 Core 源码 commit 记录进 `.alembic-source.json`。
`prepack` 挂了 `release:package-guard`,从仓库根直接 `npm pack`
无法把开发版 manifest 发出去。

## 许可证

MIT

## 验证范围与宿主装配

快速和完整测试都需要 PATH 中有 ripgrep（用 `rg --version` 检查）。原生搜索会填充会话缓存，
缺少 `rg` 时运行时可回退到进程内搜索，测试会单独模拟这种情况。
先等相邻 AlembicCore 构建完成再运行 Agent 测试。并行重建 Core 会暂时移除测试所需的包入口。
Vitest 依次运行快速组、其余常规回归和独立计时组。两套脱敏性能测试以同一线程的 CPU 时间比较同步计算量，
保留原有倍率上限。独立的延迟断言和用例超时仍按实际经过时间判定。

`npm run check` 包含真实相邻 Alembic 宿主的 strict-consumer 验证。
CI 的 `npm run check:ci` 运行当前 Agent/Core checkout 可执行的同组门禁；宿主验证需要另备完整 Alembic 安装。
`build` 清理本仓 `dist/` 后重新编译，防止已删除源码的旧产物继续进入发布包。

基础 preset 为 chat / insight / evolution；scan、generate、module-mining 等是领域 profile。
严格生产须由宿主显式注入 strictProduction 端口；系统上下文默认只建立工作记忆，持久记忆与会话存储由宿主装配。
运行 status 与阶段业务结果分开：取消、拒绝、超时、错误均有明确状态；知识生产还应检查阶段 outcome、实际创建的 pending/staging 候选和 readiness。
