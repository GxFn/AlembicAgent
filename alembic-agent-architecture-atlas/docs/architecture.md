# Atlas 自身的架构与文件职责

本文说明阅读器和证据工具的实现。AlembicAgent 的产品架构仍从 [maps 索引](../maps/README.md)阅读。Atlas 是仓库内的独立私有子包，产品源码只读，不接入根 workspace、构建、发布或 CI。

## 数据从哪里来

1. **人工事实**：`maps/` 的 Markdown、Mermaid、E 边表，以及 `evidence/readings.json`、逐文件审阅记录。它们描述读过什么、如何理解、哪些分支仍缺证据。
2. **实际观察**：样板、定向执行和浏览器渲染分别写入各自回执。执行计划只定义要运行的选择器，不能证明已经通过。
3. **当前采样**：`atlas-lib.mjs` 只读扫描 Agent 源码，解析文档，装配公开入口、关系索引、来源与维护状态。它会检查来源变化，不自动重写审阅摘要。
4. **阅读投影**：`collect.mjs` 和 `browser-data.mjs` 生成 ignored `evidence/live/`。启动清单只包含资产身份；当前目录和每个历史版本分别加载。
5. **浏览器展示**：`loader.ts` 验证 URL、长度、摘要与版本身份，`model.ts` 解释状态，`main.ts` 组装页面，`diagrams.ts` 管理矢量图和依赖画布。浏览器不承担源码重审或重新执行测试。

`evidence/current.json` 是**最近封存版本的指针**。阅读器中的“当前采样”来自 `collect`，二者不是同一个概念。

该指针与 `evidence/snapshots/` 是本地历史资料，按当前提交策略不进入 Git。以下存储说明描述已有实现；本地文件是否压缩不决定 Git 收录范围。新检出需要另行补回历史资料，才能使用依赖它的历史阅读和来源核验。

## 阅读器源码

| 文件 | 职责与边界 |
| --- | --- |
| [main.ts](../src/main.ts) | 启动、路由、版本选择、首页/文档/文件/故障/维护页面、搜索与证据弹窗；组织 DOM，不持有另一份事实库。 |
| [home.ts](../src/home.ts) | 首页的架构入口、专题筛选、阅读路线和情境选项。图层是主题入口，不能推断运行时调用关系。 |
| [visuals.ts](../src/visuals.ts) | 与 Wakeflow 图谱使用同一套图标与分层导航视觉。模块跳转使用当前阅读版本的页面集合，独立运行，无跨仓库依赖。 |
| [guide.ts](../src/guide.ts) | 从所选版本的正文读取情境与时序，核对相邻表格、消息和精确目标。表格不完整时保留原始内容。 |
| [loader.ts](../src/loader.ts) | 校验并按需加载资产；缓存成功载荷，拒绝迟到选择覆盖较新的页面。 |
| [model.ts](../src/model.ts) | 浏览器数据类型、路由、搜索和证据资格判断；区分当前、过期、历史及未记录。 |
| [sections.ts](../src/sections.ts) | 稳定标题定位、同名段落处理与搜索片段。 |
| [diagrams.ts](../src/diagrams.ts) | Mermaid 图、时序讲解、画布切换与资源释放。 |
| [journey.ts](../src/journey.ts) 与 [journey.css](../src/journey.css) | 选择独立受控情境，按实际分支投影八个角色的运行交接。将每项终点绑定到相应的 E-READ 断言，保留原静态时序。 |
| [reading-state.ts](../src/reading-state.ts) | 同一阅读项内通过 URL 和浏览器历史保留条件、步骤、画布和返回位置。返回只接受本站阅读路由。 |
| [dependencies.ts](../src/dependencies.ts) | 以完整路径和方向构建索引，将专题行匹配到对应版本的导入，计算搜索、折叠和局部探索范围。 |
| [dependency-layout.ts](../src/dependency-layout.ts) | ELK 分层、正交路径、端口坐标换算和响应式间距。 |
| [dependency-explorer.ts](../src/dependency-explorer.ts) | 专题和文件索引共用的 Cytoscape 画布、筛选、选择、证据定位和键盘列表。 |
| [dependencies.css](../src/dependencies.css) | 依赖图工具栏、图例、全屏和紧凑阅读布局。 |
| [styles.css](../src/styles.css) | 页面、正文、图形和窄屏布局；图谱不依赖 PNG 素材。 |

`main.ts` 同时承担多个页面的组装，是当前最集中的实现文件。首页与情境面板由 home.ts 负责。收藏只保存文档 ID，切换阅读版本后过滤当前没有的页面。

## 脚本逐文件职责

| 文件 | 输入与输出 |
| --- | --- |
| [atlas-lib.mjs](../scripts/atlas-lib.mjs) | AST 库存、来源摘要、文档元数据/锚点/边表校验及完整 catalog 装配。元数据规则从根 `metadata.schema.json` 读取。 |
| [public-entrypoints.mjs](../scripts/public-entrypoints.mjs) | 根据产品 package exports 和源码生成公开入口清单；不执行包导入 smoke。 |
| [relations.mjs](../scripts/relations.mjs) | 段落、断言、E 边、故障入口关联及内嵌证据链接；CLI 与浏览器共用纯逻辑。 |
| [relations.d.mts](../scripts/relations.d.mts) | 共享关系模块的 TypeScript 声明。 |
| [maintenance.mjs](../scripts/maintenance.mjs) | 阅读来源、执行集合/结果摘要、计数与继承校验；维护影响分析和快照语义摘要。 |
| [evidence.mjs](../scripts/evidence.mjs) | 证据 JSON 读取、schema 分级、历史加载诊断及当前验收资格。 |
| [full-review.mjs](../scripts/full-review.mjs) | 全文记录、连续分段、分支和断言证明的纯校验。 |
| [check-full-review.mjs](../scripts/check-full-review.mjs) | 结合 v5 基线和当前源码执行 53 文件全文记录检查；存储正确不等于这些来源仍新鲜。 |
| [check-atlas.mjs](../scripts/check-atlas.mjs) | 文档、来源、逻辑/文件链接、专题完整性及与产品包隔离的检查入口。 |
| [check-files.mjs](../scripts/check-files.mjs) | Git 提交候选的分类单源；排除派生物、拒绝未知文件和缺失核心材料，不评价源码事实新鲜度。 |
| [collect.mjs](../scripts/collect.mjs) | 写入 ignored live 目录；采样有诊断时仍能生成可查看诊断的阅读数据。 |
| [browser-data.mjs](../scripts/browser-data.mjs) | 将完整 catalog 投影成浏览器真正使用的字段，为每份资产计算摘要。 |
| [status.mjs](../scripts/status.mjs) | 当前状态与相对指定历史基线的影响报告，只读。 |
| [run-scoped.mjs](../scripts/run-scoped.mjs) | 执行已审阅测试选择器，记录身份和前后输入；复用前验证旧记录，原子保存总报告，不再写逐组结果文件。 |
| [execution-results.mjs](../scripts/execution-results.mjs) | 核验内嵌结果、按明确来源导出单组 JSON，以及总报告的原子写入；不运行测试或刷新来源。 |
| [render-contract.mjs](../scripts/render-contract.mjs) | 图源身份及渲染回执约束。 |
| [render-contract.d.mts](../scripts/render-contract.d.mts) | 上述共享模块的类型声明。 |
| [render-state.mjs](../scripts/render-state.mjs) | 渲染尝试状态、完成资格与最近一次尝试的有效性。 |
| [render-state.d.mts](../scripts/render-state.d.mts) | 渲染状态模块的类型声明。 |
| [check-render.mjs](../scripts/check-render.mjs) | 核对已有回执与图源/渲染器一致；不会冒充新一次浏览器渲染。 |
| [report-bundle.mjs](../scripts/report-bundle.mjs) | 读取构建和 live 清单，报告资产体积。应先 build；体积不是实测网络加载时间。 |
| [snapshot.mjs](../scripts/snapshot.mjs) | 通过来源、执行和渲染门后创建新的不可覆盖版本，最后更新最近封存指针。 |
| [snapshot-store.mjs](../scripts/snapshot-store.mjs) | 原始字节分块、共享压缩存储、完整性与路径/大小保护；不改变快照语义。 |
| [snapshot-storage.mjs](../scripts/snapshot-storage.mjs) | 物理存储 verify/migrate/restore，先预检和备份再迁移，支持中断后重跑。 |

## 执行证据只有一份数据来源

完整的 `collection`、`cases`、`exitCode` 已保存在 `scoped-execution.json` 的组记录中，历史版本也保存了当时的组。原先逐组写出的 JSON 只是这些字段的固定投影：`schemaVersion`、`groupId`、`collection`、`cases`、`exitCode`。

现在采集器、检查器与显式导出共用 `normalizedExecutionArtifact`。读取时对照**原存** `resultArtifactDigest`、`collectionDigest` 和 `resultDigest`，不会重算后覆盖声称摘要。旧 `resultArtifact` 字符串保留为历史导出标识，不再要求该路径存在实体文件。耗时等观察字段仍完整保留。

这证明记录自一致，不是独立原始输出、外部签名或重新执行。原 Vitest 临时输出本来就在采集后删除；重复保存两个相同投影并不会增加独立证明。`running` 不能当通过，失败/取消结果仍保留，schema 1 不升级成 schema 2。

## 历史存储与阅读投影

读取器同时支持普通 `snapshot.json` 和压缩格式。本机七个版本已按后续要求解包，直接读取普通 JSON。压缩格式中，每个 `snapshot.store.json` 独立引用 `objects/*.json.gz`；块按原 UTF-8 顶层属性边界切分，解压后核对块及整份原文的长度/SHA。两种格式都没有依赖前一版本的父链，读取后继续原有 schema 和 integrity 校验。当前实现不能从今天的产品源码重造过去的阅读状态。

共享块不可随意删除。丢失/损坏的版本会报错，不能被当作空 ID 重占，也不能悄悄回退到另一版。新目录认领后的同步失败只回收本次创建的空目录，不删除竞争者的目录。存储不承诺多文件断电事务；原始恢复副本和导出放在 ignored `.cache/`。

网页仍使用完整逻辑快照的投影，不直接理解分块格式。`evidence/public-entrypoints.json` 和 `evidence/scoped-execution.json` 在阅读器正文中是内嵌证据引用：分别指向所选版本的 `publicApi`、`scopedRuns`。其中公开入口无须另存独立 JSON；静态 Markdown 阅读时应把该链接理解为阅读器功能。

## 五种结论不能互相替代

| 依据 | 能说明什么 | 不能推出什么 |
| --- | --- | --- |
| 人工全文审阅 | 已检查的职责、流程、分支、疑点 | 全部分支都被测试 |
| AST/路径/符号校验 | 声明、直接导入和引用定位 | 动态调用确实发生 |
| 实际执行回执 | 对应采集身份的断言结果 | 真实 AI、生产宿主或 Core 内部验收 |
| 来源与 harness 摘要 | 所声明输入是否仍一致 | 内容语义已重新审阅 |
| 浏览器渲染回执 | 图源在所记录渲染器中生成有效 SVG | 产品行为正确 |

来源变化必须保持可见。文件整理、存储迁移或摘要还原都不能把旧结论改为当前通过。

## 配置和测试

根配置分工：`package.json`/锁文件定义独立依赖与命令；`atlas.config.json` 定义专题、扫描范围和 v4 比较基线；`metadata.schema.json` 是文档契约单源；`index.html` 是浏览器入口；`vite.config.ts` 管理本地服务与固定同源渲染端点；`tsconfig.json`、`vitest.config.ts`、`biome.json` 分别限定类型、测试和代码规范。根 AGENTS 与本目录 AGENTS 共同限定写入范围。

| 测试文件 | 核对的边界 |
| --- | --- |
| `atlas.test.mjs` | AST、元数据、证据引用与图规则 |
| `browser-data.test.mjs` | 浏览器投影、独立资产身份及历史分离 |
| `evidence.test.mjs` | 缺失/无效证据、旧 schema 和验收资格 |
| `full-review.test.mjs` | 全文记录、连续分段、分支及错误升级 |
| `maintenance.test.mjs` | 采集身份、计数、原摘要、来源继承及未完成状态 |
| `public-entrypoints.test.mjs` | 公开出口的静态解析与边界 |
| `relations.test.mjs` | 稳定定位、精确断言关联及逻辑证据链接 |
| `render-state.test.mjs` | 最近尝试、并发和失败后的资格 |
| `snapshot-store.test.mjs` | 字节还原、共享、损坏、限额、路径、并发与认领失败恢复 |
| `snapshot-storage-command.test.mjs` | 迁移预检、备份、恢复、覆盖拒绝与命令边界 |
| `snapshot-history.test.mjs` | 缺失版本诊断、原 schema 与浏览器资产保持 |
| `execution-results.test.mjs` | 单源核验、显式导出和报告原子写入 |
| `file-policy.test.mjs` | 提交分类、被跟踪的忽略文件、未知/缺失/链接路径 |
| `loader.test.ts` | 资产损坏、版本身份、快速切换与迟到响应 |
| `reader.test.ts` | 当前/历史/过期展示资格及阅读定位 |
| `pilot.test.ts` | 真实 Agent 组合链的六个受控场景，含模型调用编号、适配器回执编号与资源标识的分离 |
| `reader-contracts.test.ts` | 使用实际服务归类与提交投影函数检查 31 个受控组合。运行时返回、错误和网关列表是构造输入，不能据此宣称生产环境实际出现这些组合。 |

类型检查覆盖阅读器和 Vite/Vitest 配置；测试 TS 还由 Vitest 转换执行。DOM 和图形交互仍需实际浏览器核对，不能只用纯逻辑单测代替。

## 如何维护问答与时序

图中的 E 编号保留在 Markdown 和证据行，阅读器可隐藏可见前缀。Mermaid 把编号和动作拆到不同文本节点时，只按当前图源的编号还原。命中表格深链后自动展开相邻的证据区。

专题首页用二级标题「情境对照 · 问题」和四列表格「条件、结果、解释、依据」。依据使用站内 Markdown 链接，片段为 `#evidence-` 加现有边编号。渲染器同时核对目标页面和编号，缺一项就保留静态表格。新增情境时同步核对阅读器测试的数量和查看范围。

时序图的讲解文字取自相邻证据表最后一列。参与者、消息和编号按图源顺序配对。语法不完整或箭头与标注无法配对时保留普通图。声明一条边只证明正文与实现有对应关系，测试绑定和执行情况由证据栏另外报告。

## 哪些关系已经核定

关系类型在 `evidence/scenarios.json` 中按页面与关系编号声明。静态依赖和状态视图仍沿用原有默认类型。分步讲解、逐条阅读和依据表使用所选版本的同一份分类，旧版没有分类时显示“说明关系”。这不会给该关系增加执行证据。

来源验收有三个独立范围。图谱自身的反例测试验证读者看到的决策规则，组合样板核对真实执行链加受控端口，定向执行记录则绑定到产品测试定义和采集实例。跨仓库服务与生产模型不在这些验证的结论内。

## 文件依赖的证据与交互

每份 `file-dependency.md` 各有一个正典图源、紧邻的术语表和编号表。术语表加粗的文件是入口。节点标签取能区分同名文件的后缀，身份始终取自编号表的两条完整仓库路径。导入方在左，被引用方在右。旧版多图仍按其原图源显示。旧采样缺失成员时，阅读器明确提示缺失。

`parseCode` 记录类型和值、再导出、成员别名与起止位置。动态导入只记录可从声明直接读到的解构名。图按有向文件对合并多条声明，筛选在声明层执行。静态证明和运行证据各有自己的编号。同一对文件可链接到调用页，跳转不改变各自的断言或执行资格。

ELK 先按 RIGHT 和 ORTHOGONAL 布局。标准节点内容区 190 × 64，内边距 10，基准字体 15 px。层距从 92、节点间距从 54 开始，根据长链和分支调整。手机和紧凑窗口先检查能否完整阅读，空间不足时从入口及邻居开始。标题的隐藏数按当前范围计算，平移时右下角另报屏内完整显示的节点和两端都在屏内的关系。

[来源测试](../test/dependency-sources.test.mjs)核对正典端点、成员、行号和行为页链接。[交互模型测试](../test/dependency-explorer.test.ts)覆盖搜索、声明筛选、同名路径、缺边拒绝、双向引用和几何转换。`?verify=1` 仍然验证全部 Mermaid 图源。检查文件画布还需要浏览器逐页阅读和交互，见[本轮记录](../planning/2026-12-12-dependencies.md)。


## 源码行段与运行故事

[位置索引](../scripts/source-locations.mjs)只处理正文中有锚点、能由当前文件摘要确认的声明及测试。它记录起止行，不向浏览器发送文件全文。多个同名定义保留多段位置，不能将同名当作测试执行的唯一身份。历史版本缺少位置时不借用当前的行号。

[业务主线](../maps/13-end-to-end/complete-sequence.md)按已有代码关系和六个样板输入投影教学时序。每个交接引用现有实现依据，六个结果各自绑定一个直接用例。切换条件不发出工具请求。正常路径的三张静态时序保留原编号，发生中断时查看[对应结果的断言](../maps/13-end-to-end/receipt-and-recovery.md)。[知识提交去向](../maps/08-evidence-knowledge/failure-and-receipts.md)属于另一组观察。

文件图链接保存当前文件、真正在该版索引中存在的关系、筛选与局部展开集合。重新打开时先按相同范围布局，再恢复视口中心和缩放。若画面变窄或关系上移到固定栏后方，会把关系重新带回可见区域。手动拖动后的任意节点坐标不写入链接。

## 业务推演

[情境事实与路由](../src/flows.ts)保存每组的对齐步骤和按情境排列的结果。空位表示该路径未到达，不能补造工具消息。调用编号用于配对模型消息，信封编号只在工具路由侧产生。[阅读器](../src/flow-view.ts)和[样式](../src/flows.css)复用现有主题与原图链接。首页和文档仅提供入口，进入推演或检索推演时才加载对应模块。

[行段采样](../scripts/flow-proof.mjs)从本仓源码、接口和测试抽取 78 个已审阅的短片段。先比对[输入摘要](../evidence/iterations/v10-flows-scope.json)，再构建独立内容寻址资产。浏览器首次切换到源码、测试或合同后校验该资产的文件名、字节和 SHA-256。页面只保留当前选择对应的异步结果，不用历史快照冒充本版证据。

[受控推演测试](../test/flow-pilot.test.ts)使用独立临时文件、脚本模型和模拟端口，聚焦实际分派、消息配对、排队复查、子结果、快速重试及候选计数。原图用例与受控输入分开记录。变更来源时核对原图编号、代码片段、断言和条件，保留旧审阅记录。详见[推演台账](../planning/2026-12-13-flows.md)。
