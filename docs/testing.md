# 按架构边界选择验证范围

## 从改动出发

| 我改了什么 | 先执行 | 这个结果说明什么 |
| --- | --- | --- |
| 单个函数或模块 | `npm run test:related -- scripts/lint-layer-contract.mjs` | Vitest 通过静态导入找到的关联测试。可替换路径，也可传多个路径 |
| 已知的一个失败场景 | `npm test -- test/AgentRuntime.test.ts -t 'retry delay'` | 精确复验重试等待期间取消的行为 |
| 跨模块的运行逻辑 | `npm run test:quick` | 用受控模型和工具端口跑主调用链及其关键失败分支 |
| 公共入口、导入方向或打包 | `npm run check:contracts` | lint、分层、带类型检查的构建、公开签名和验证下限 |
| 合并前的整体验证 | `npm run check:ci` | 上述契约检查和所有测试。CI 最后还用同一份产物运行 `node scripts/smoke-agent-public-imports.mjs` |
| 已链接完整宿主 | `npm run check` | 增加真实消费方对公开包的导入、类型和受控运行验证 |

先确认相邻 Core 的构建已完成，`@alembic/core` 指向该源码仓库。运行搜索相关测试需要 `rg`。
直接运行全量 `npm test` 时，入口副作用测试还会读取本仓的 `dist/`，首次运行或修改包入口后先执行 `npm run build`。

默认展示失败用例的控制台日志。排查重试或回退时可用 `npm test -- test/forced-summary.test.ts --silent=false` 查看成功路径。

静态导入图无法完整表达宿主注入、配置数据、动态解析或新进程加载的产物。没有匹配到用例时应检查目标路径和验证范围。
例如改动权限规则后，除了检查规则本身，还应通过工具适配器确认被拒绝的调用没有进入执行器。
改动公共接口、脱敏规则或跨进程行为时，保留完整回归。单独运行公开入口冒烟命令仍会重新构建。

## 快速组沿哪条路径验证

| 需要守住的边界 | 代表测试 | 关键断言 |
| --- | --- | --- |
| 包入口与分层 | [公开契约](../test/contract-surface.test.ts)、[依赖方向](../test/layer-contract.test.ts) | 编译器能识别允许与已退役的类型，实际反向依赖能定位到文件和行 |
| 宿主装配与运行结果 | [运行生命周期](../test/agent-lifecycle.test.ts)、[策略与任务](../test/agent-surface-floor.test.ts) | `AgentService` 调用构建器取得运行实例后再调用 `execute`。区分单次尝试超时、恢复后的整次结局和取消前已确认的回执 |
| 模型请求与收尾 | [运行循环](../test/AgentRuntime.test.ts)、[协议](../test/transport-protocols.test.ts)、[摘要](../test/forced-summary.test.ts) | 不合法响应、流中断和取消不能生成虚假成功。摘要用例缩短重试等待，真实等待中的取消另由运行循环用例核对 |
| 工具准入与执行 | [工具契约](../test/tool-runtime-contract.test.ts)、[终端策略](../test/runtime-terminal-safety.test.ts) | 区分拒绝、执行器被调用、返回部分输出和命中缓存。参数变体按规则汇报，失败保留具体输入 |
| 结果消费 | [记忆](../test/memory-context.test.ts)、[证据](../test/evidence-collector-fidelity.test.ts)、[生产链路](../test/strict-production-chain.test.ts)、[G2](../test/independent-value-reviewer-core-g2-contract.test.ts) | 分开核对已消费的消息、可定位的源码证据和业务裁决。联合核对独立模型凭证、否决、修订权限与跨仓回执 |

## 全量组如何控制成本

[Vitest 配置](../vitest.config.ts) 将文件分配给互斥的 `quick`、`agent` 和 `timing` 三组。新增的普通测试自动进入 `agent`。
需要单独复验计时文件时运行 `npm test -- --project timing`。完整回归还包括固定种子的随机输入、独立逐字符对照、协议适配及历史回归。

- 重复检查同一输入时先复用已经核对过的结果。脱敏对照仍独立执行四个冻结版本、生产实现和逐字符追踪，保留哨兵、幂等、换行、位置和渲染检查。
- 同一输入与来源的性能指标共用交错采样。小输入验证四倍规模下的增长率，大输入核对总倍率及额外开销。原有仅报告的项目和硬上限分开标注。
- 读耗时报告时区分 Vitest 整体经过时间、各文件用例耗时之和、线程 CPU 时间。并行文件的耗时有重叠，不能直接相加推算读者的等待时间。
