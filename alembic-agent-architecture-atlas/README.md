# AlembicAgent Architecture Atlas

AlembicAgent 的独立架构图谱。当前产品基线为 `48cf440`（@alembic/agent 0.3.0），涵盖 **13 个专题、66 篇地图与指南、102 张图、290 份产品源码**。图中有 598 条带编号的关系，可以从图回查实现、测试和未验证的边界。

## 第一次阅读

| 路线 | 读完可以回答的问题 |
| --- | --- |
| [01 项目总览](maps/00-project-overview.md) | 宿主、Agent、模型、工具和 Core 各自负责什么 |
| [02 一次文件问答](maps/13-end-to-end/complete-sequence.md) | 模型怎样收到刚读到的文件，为什么需要第二轮 |
| [03 核心对象](maps/00-core-objects.md) | 一次运行怎样关联多轮请求、调用编号和工具回执 |
| [04 设计原则](maps/00-design-principles.md) | 权限为何复查，取消后怎样确认已经发生的写入 |

继续阅读[知识生产过程](maps/13-end-to-end/knowledge-production.md)、[全部专题](maps/README.md)、[逐文件索引](maps/file-index.md)或[宿主接入](maps/01-overall-architecture/public-api-and-hosts.md)。[本轮阅读体验改版](planning/2026-12-12-reader.md)记录问题、修改与验收边界。上轮重审的变更、依据和限制见[交付说明](planning/2026-12-12-handoff.md)与[逐页台账](planning/2026-12-12-ledger.md)。

维护本子项目请读 [Atlas 自身架构与逐文件职责](docs/architecture.md)和[提交边界与维护方法](docs/maintenance.md)。

## 业务推演

从首页或相关专题进入「业务推演」。9 组、33 种情境分别展示条件、首次分歧、实际交接、结果字段与可核实的依据。紫色一列是当前情境，青色一列用于对照。未发生的操作不能作为实际步骤选择。

- 同一文件请求的拒绝与回执后取消可从 <code>#/flows/round/denied/receipt?against=cancelled&proof=messages</code> 开始，再翻到下一轮输入。
- 工具历史为空时，比较 <code>#/flows/retry/unknown/decide?against=zero&proof=code</code>，核对启动次数是否已知。
- 质量门通过后仍有超时的路径见 <code>#/flows/quality/producer/g2?against=analyst&proof=test</code>。对应的产品用例在本轮只查阅，未重跑。

[本轮台账](planning/2026-12-13-flows.md)与[推演回执](evidence/iterations/v10-flows-validation.json)记录选题、受控实验、证据等级和未验证边界。全部交互只读。

## 谁读到了 42

从[业务主线](maps/13-end-to-end/complete-sequence.md)开始。切换成功、拒绝、执行中取消、部分读取、预检取消和模型超时，跟踪当前情境真正发生的交接。再从[六个观察结果](maps/13-end-to-end/receipt-and-recovery.md)查看具体实现和断言。

在阅读器里，`#/doc/13-complete-sequence?scene=success&step=second` 定位到第二次模型请求。按左右方向键换步，点选证据后用「返回原处」或浏览器后退恢复。`#/doc/06-tool-execution-imports?rel=E-T06-D2-03` 打开独立的终端检查对照，文件读取不需要启动终端。图中可选择「只看这条边」及「恢复其他关系」。

[本轮台账](planning/2026-12-12-journey.md)区分原有功能、新增验证、首读负载与适用范围。[四档视口和交互记录](evidence/iterations/v9-journey-validation.json)与 Mermaid 渲染回执分别留存。

## 从文件追到执行

先读[工具执行的 8 条直接依赖](maps/06-tool-execution/file-dependency.md)。选中 `terminal.ts`，能同时看见它与命令安全、项目路径、缓存失效的关系。点击指向 `terminalSafety.ts` 的连线，可查看成员和行号，再沿调用页依据检查拒绝分支。要判断命令是否真的执行，请接着读[工具调用](maps/06-tool-execution/call-flow.md)和[回执与恢复](maps/13-end-to-end/receipt-and-recovery.md)。

13 个专题各有一张文件画布，保留 101 条原编号，新增 9 条有源码依据的关系。启动阅读器后，打开 `#/files` 可以从 `AgentService.ts` 开始，选择节点后向上游或下游追查。文件图说明模块如何引用，函数调用、业务时序、状态转移和执行结果分别查相应页面。详见[文件图审阅记录](planning/2026-12-12-dependencies.md)。

## 带着反例排查

- [编号怎样配对](maps/00-core-objects.md)解释服务结果、资源运行范围、模型消息与路由回执分别使用什么标识。
- [超时能不能恢复](maps/03-runtime-lifecycle/state-and-recovery.md)按返回值与抛错两条路径，核对判定顺序和诊断变化。
- [没有工具记录能不能重试](maps/02-service-orchestration/stage-failures-and-prompts.md)区分已确认的零次活动和未知活动。
- [提交成功为什么没有新增候选](maps/08-evidence-knowledge/failure-and-receipts.md)对照网关返回的去向，再到[扫描投影](maps/09-domain-runs/result-matrix.md)检查实际计数。

[技术复核记录](planning/2026-12-12-technical-review.md)说明本轮增量、反例和验证边界。图上编号对应实现与测试，证据栏区分实际调用、数据传递、职责归属与状态转换。只有静态导入证据时不推断发生了执行。

## 本地阅读

阅读器子包声明 Node.js >=22.12。要复核产品样板和定向执行，请使用产品要求的 Node.js >=26.13.1，并准备好已安装依赖的 Agent 和相邻 Core。图谱不加入产品 workspace、构建或发布包。

```sh
cd alembic-agent-architecture-atlas
npm ci
npm run dev
```

打开终端打印的本地地址。首页右侧图层按模块导航，编号仅表示阅读位置，实际调用顺序请看时序图。首次检出没有私有历史，当前版本可独立阅读。

- **情境对照**。在首页或专题里切换 23 组问题的 51 个条件。每个选项链接到所选版本中的具体证据行。条件切换只改变说明。
- **分步讲解**。7 张时序图共 57 步。选择讲解后用左右方向键切换，点击证据可核对断言，点击表内编号可以返回图中。手机默认展开讲解。
- **阅读偏好**。使用 `⌘ K`、`Ctrl K` 或 `/` 搜索问题、文件、符号和关系编号。在专题页切换专注模式、展开目录或复制链接。右上角可切换主题、查看本机收藏。

- **时序、调用和状态图**。默认只显示动作名。点击「编号」显示完整编号，「阅读」保持可辨认的字号，「全图」查看整体。展开图下的「查看实现与测试依据」可以从表内编号跳回图中。
- **从故障出发**：六个稳定入口覆盖观察回程失败、取消与超时、HOST 分类、创建后未就绪、scope 释放和 T3 来源差异。入口只索引原文，不复制故障事实。
- **来源与维护**：列出相对 v4 的新改删输入、正文引用与输入闭包、受影响执行组、主要及连带诊断。来源、阅读、执行、图形四种状态分别展示。
- **按页／按边证据**：只关联当前页面或选中 E 边的断言与实际回执；不能用其他页的全局通过数替代本页证据。
- **文件与依赖**支持文件名、路径、符号和证据编号搜索。箭头从引用方指向目标文件，虚线只含类型，紫色线含再导出。图例按职责折叠，筛选栏可切换声明类型，全局页面还可显示外部包。
- **全图与相邻**有不同的范围。专题全图保留本页精选关系。文件索引的全图保留中心文件的一跳和逐次展开的关系。相邻只看所选节点的一跳。上游引用当前文件，下游由当前文件引用。大图优先维持字号，可平移或主动适配。
- **搜索与版本**：诊断码、路径、符号和全文片段搜索；稳定段落定位；旧快照按需读取，缺少新索引时明确显示未记录。

图支持拖动、缩放、全屏、节点及边选择，图下保留可键盘操作的列表。窄屏证据栏在正文后。代码位置以仓库相对路径和符号提供；未配置托管或编辑器协议时不虚构跳转。

## 审阅记录与验证口径

上一轮按提交核对产品变化、调用关系与测试，更新 63 份原页并新增 3 篇入门指南。随后复核 19 页的技术判断。本次再逐页复核 13 份文件依赖图。终端名称检查已由单块判定改为还原后逐片处理，提权程序按清单识别。该文件按实际增量重审登记为 partial。原 v6 全文段落保留历史身份，其余未变记录不宣称本轮重新通读。

[逐项阅读来源](evidence/reviews/source-reading-48cf440.json)保留与已提交阅读记录逐项相符的深度和摘要。[本次变更复核](evidence/reviews/source-december-review.json)只说明列出的输入。来源一致、图形可渲染与测试通过是三个独立结论。

| 依据 | 可证明范围 | 边界 |
| --- | --- | --- |
| 文档检查 | 路径、符号、测试声明、直接导入、证据表与来源摘要 | AST 不证明调用已经发生，输入闭包不等于正文审阅 |
| 图源渲染 | 图源、Mermaid 版本及实际 SVG 尺寸 | 不提升行为验证等级 |
| [交互画布复核](evidence/iterations/v8-dependencies-validation.json) | 三种宽度下的实际布局、阅读比例、可见范围与操作记录 | 仅对应登记的浏览器采样，画布与图源各自验收 |
| 六场景样板 | 真实 Service/Builder/Runtime/Pipeline/Adapter/Router/code.read；成功、拒绝、两种取消、超时、partial | 脚本 provider、临时文件与受控宿主端口 |
| 定向执行 | [执行计划](evidence/execution-plan.json)中的当前 Agent 断言；[实际结果](evidence/scoped-execution.json)绑定精确采集身份 | 跳过项不算通过，未验真实 AI、生产宿主或 Core 内部 |

样板断言第二轮 role=tool、toolCallId=pilot-read 真实包含成功读取及失败项。Service success、工具信封、领域 outcome、created、readiness 与发布是不同事实；取消不表示副作用回滚。

## 维护命令

```sh
npm run collect                    # 采样产品，输出本子包 ignored evidence/live
npm run status                     # 只读状态与增量影响报告，本地有 v4 才能比较
npm run status -- --baseline <id>   # 指定已有历史版本作比较
npm run check:current               # 文档、输入、证据与范围隔离检查
npm run check:files -- --details    # 逐文件核对提交边界，不等于来源已更新
npm run execution:verify            # 内嵌执行记录自一致性，不运行产品测试
node scripts/check-full-review.mjs  # 53个全文记录的哈希、连续分段、源码和断言定位
npm run test                       # 解析/校验反例、阅读逻辑、六场景样板
npm run test:scoped -- --resume     # 仅执行计划中输入变化或未通过的组
npm run test:scoped -- --group <id> # 重跑一个已审阅计划组
npm run render:verify              # 浏览器逐图生成真实回执
npm run check:render               # 仅核对已有渲染回执
npm run check                     # test/typecheck/lint/files/current/render/build
npm run report:bundle             # 先build再统计；不是实测加载时间
npm run snapshot -- --id <new-id>  # 检查通过后追加不可覆盖版本
npm run snapshot:verify            # 校验所有历史的块、原始字节摘要与语义，显示实际占用
npm run snapshot:migrate           # 将已有旧格式迁移到共享存储，可中断后重跑
npm run snapshot:restore -- --id <id> # 导出原始 JSON 到 ignored .cache/snapshot-exports/
npm run execution:export -- --source current --group <group-id> # 显式恢复单组结果到 .cache/
```

执行计划先核对测试源码摘要；每组保存命令、时间、Node/Vitest 环境、采集序号、完整名称、祖先套件、位置、实际结果及前后输入。case ID 由集合摘要和序号共同确定，同名参数实例不会合并；旧 schema 1 不自动升级。完整结果已经内嵌在总报告和历史快照，不再提交或默认生成 `evidence/executions/results/` 的重复文件。校验时核对原存摘要，需要文件时显式选择来源和组进行导出。还原相等只证明记录自一致，不是重新执行或独立见证。旧 267 次记录仍完整保存在 v4 快照的 `scopedRuns` 中，过程材料见[归档索引](evidence/executions/archive-index.json)。

动态 Runtime 和读取仓库的测试采用保守源码／测试／helper／fixture／脚本／文档／配置闭包；五个明确核实的脱敏组使用较窄输入。Core只记录已安装公共依赖的观察身份，其内部字节未由本图谱冻结。输入一致是Agent侧采样判断。

来源变化后先复核实现与断言，再改正文、边表和输入摘要。本目录没有自动无条件刷新文档指纹的命令。只改Atlas正文不会令产品测试失效；改图源需重新渲染。修改采集器或其依赖会让执行回执失效。

新快照的规范化内容摘要检查清单自一致，不是外部签名或不可篡改保证，也不备份所有未提交源文件。旧版保留原证据等级。网页只承诺采样时点，重新 collect 才获取新状态。

## 本地历史资料（不提交）

`evidence/snapshots/` 和 `evidence/current.json` 仅保留在本机，由 Git 忽略。提交规划只决定收录范围，不要求把本地文件打包或压缩；存储格式与 Git 收录范围分开管理。下面记录已有实现，不代表必须采用压缩格式。

按后续解包要求，2026-10-29 当时曾将 7 个版本恢复为 `evidence/snapshots/<id>/snapshot.json`，日常读取直接使用普通 JSON。旧压缩表示移至 ignored `.cache/history-unpack-2026-10-29/packed-originals/`，不再参与读取；原文摘要与历史网页内容保持一致。

新检出不携带完整历史。当前图谱用随仓库交付的逐项记录验证来源。浏览旧快照、跨历史版本比较及复验 v6 全文审阅仍需对应的私有历史。存在损坏的存储、悬空链接或无对应快照的指针时仍会报告错误。

此前的压缩实现使用 `evidence/snapshots/<id>/snapshot.store.json` 清单与 `objects/*.json.gz` 共享块，曾将占用从 76,619,313 B 降至 6,567,659 B。它只按 JSON 顶层属性边界切原 UTF-8 字节，不重新序列化；空白、键顺序、来源和已有 integrity 均能逐字节还原。清单绑定每块及整份原文的长度与 SHA-256，块地址按解压后的字节计算。

每个版本独立引用所需块，不依赖另一个历史版本作为父版本。读取时先检查存储，再沿用原 schema 的语义校验；旧 schema 1 不因迁移而升级。新快照也复用同一存储层。源码审阅、v4 维护比较与 v5 全文审阅基线均通过统一读取入口访问，网页内容与历史证据等级保持。

旧 `snapshot.json` 仍可读取；迁移中两种格式并存时必须字节相同，否则明确报错。迁移先完成全量预检和原文备份，再发布并核对清单，最后移除活动目录中的旧文件。恢复副本在 ignored `.cache/snapshot-storage-migration/originals/`；正常导出使用 `snapshot:restore`，遇到已有不同内容会拒绝覆盖。命令支持中断后重跑，不承诺多文件断电事务。

历史报告中旧 `snapshot.json` 路径表示该 ID 的完整逻辑快照，可用恢复命令导出原字节。不要直接编辑清单或共享块，也不要随一个版本删除其引用块；本轮没有自动垃圾回收。缺块、损坏、非法大小或丢失正文会产生诊断，不会悄悄改用另一版。迁移说明与验证见[存储迁移记录](planning/2026-10-23-snapshot-storage.md)。

## 边界与留档

`maps/` 的 Markdown/Mermaid 是说明正典；AST、关系索引和构建资产是派生物，阅读器源码则是需要维护的程序。本目录没有真实模型、产品写接口或发布入口。本地渲染端点只接受同源固定操作，不能指定任意文件路径。

保留的实现边界包括：scope释放可能永久等待；HOST诊断覆盖执行后的部分处理；终端本地超时可能折叠为137；T1/T3有明确语法窗口与跳过；跨Runtime原文摘要不共享；见证通道另有准入规则。这些记录不构成产品修复授权。

提交内容包括手写源码、地图、维护约定、执行计划、人工审阅与实际观察记录。本地历史快照、重复导出、缓存和临时材料排除；完整分类由 `check:files` 与[维护说明](docs/maintenance.md)共同说明。Git 排除不等于删除本地资料，也无需为减少待提交文件而重新打包压缩。

视觉复核截图是临时附件，不参与页面渲染或来源校验。旧 PNG 已清理，UI 文字观察已完整并入对应版本化验证报告，`evidence/ui/` 不再提交。历史截图路径只记录当时采集位置；后续临时材料统一写入 ignored `.cache/`，历史通过数不表示当前结果。

`node_modules/`、`dist/`、`.cache/` 和 `evidence/live/` 均不提交。`evidence/bundle-report.json` 可由 `npm run report:bundle` 重新生成，默认命令只输出报告。验证结果统一保存在 `evidence/iterations/`，不再提交重复的 `evidence/validation.json`。早期实施草案、一次性计划检查输出、已完整嵌入版本化报告的重复记录，以及失效的中间复跑原始材料，均不需要重复提交；本地恢复副本暂存于 ignored `.cache/`，新检出不含这些副本。历次报告中的旧 `executions/history/` 路径按上述归档索引追溯。

历史设计与实施见[当时的批准方案](planning/2026-10-23-status-and-roadmap.md)、[v5结果](planning/2026-10-23-implementation.md)和[53文件全文审阅](planning/2026-10-23-full-source-review.md)。这些材料不是当前状态或新的任务授权。图谱独立维护，不接入产品构建、发布或运行时代码。
