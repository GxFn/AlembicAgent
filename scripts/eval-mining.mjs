#!/usr/bin/env node
/**
 * eval:mining — 离线挖掘质量评估 harness(P0-2 挖掘质量升级)。
 *
 * 用途：在 golden fixtures 上跑【真实挖掘管线 + 真实 provider】，产出可对比的质量报告
 * (方向性 P/R、triviality、abandonment、repair-hit-rate、成本、工具分布；--judge 叠加
 * 独立 critic 的语义判定)。这是评估脚本不是测试：不进 CI，不阻断，手动按需运行(D4 决策)。
 *
 * 隔离保证(绝不污染真实 KB)：fixture 复制到临时目录、dataRoot 临时目录、gateway 为
 * 内存 fake(只记录 created)——与真实 .asd/知识库零接触。
 *
 * 用法：
 *   npm run build && npm run eval:mining                          # 默认 golden + auto provider
 *   npm run eval:mining -- --judge                                # 叠加 judge 语义判定
 *   npm run eval:mining -- --provider deepseek --judge-provider ollama
 *   npm run eval:mining -- --provider deepseek --model deepseek-chat   # 评指定模型档(G-D:非仅 autoDetect 默认档)
 *   npm run eval:mining -- --budget-tokens 500000 --out <dir>
 *   npm run eval:mining -- --golden test/fixtures/strict-production/golden.json --provider frozen-fixture
 *
 * 严格 golden(case 带 expectedDisposition)走冻结 strict runtime：候选由源码标记决定、与模型无关，
 * 因此只接受 --provider frozen-fixture；其它 provider(含未传 --provider 时的自动探测)在启动前报错退出，
 * 避免把与模型无关的负例结果写进带真实 provider 身份的回执。
 *
 * key 来源：ALEMBIC_DEEPSEEK_API_KEY(或 autoDetectProvider 支持的其它 env)；ollama 免 key。
 */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildReport,
  collectRunObservations,
  renderReportMarkdown,
  scoreFixture,
} from './lib/mining-eval-core.mjs';
import {
  createEvaluationRecipeGateway,
  formatJudgeDiagnostic,
} from './lib/mining-eval-runtime.mjs';

const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

// dist 是运行前提(脚本用构建产物驱动真实管线)。
for (const required of [
  'dist/agent/service/AgentService.js',
  'dist/agent/service/AgentRuntimeBuilder.js',
  'dist/agent/runtime/SystemRunContext.js',
  'dist/agent/memory/MemoryCoordinator.js',
  'dist/tools/runtime/adapter/ToolRouterAdapter.js',
  'dist/tools/runtime/adapter/RuntimeCapabilityCatalog.js',
  'dist/tools/catalog/UnifiedToolCatalog.js',
  'dist/ai/AiFactory.js',
  'dist/agent/runs/module-mining/ScopedModuleMiningAgentRun.js',
  'dist/agent/evaluation/MiningJudge.js',
  'dist/agent/evaluation/StrictProductionFixtureEvaluation.js',
]) {
  try {
    readFileSync(path.join(repoRoot, required));
  } catch {
    console.error(`[eval:mining] missing ${required} — run \`npm run build\` first.`);
    process.exit(1);
  }
}

const { AgentService } = await import(path.join(repoRoot, 'dist/agent/service/AgentService.js'));
const { AgentRuntimeBuilder } = await import(
  path.join(repoRoot, 'dist/agent/service/AgentRuntimeBuilder.js')
);
const { createSystemRunContext } = await import(
  path.join(repoRoot, 'dist/agent/runtime/SystemRunContext.js')
);
const { MemoryCoordinator } = await import(
  path.join(repoRoot, 'dist/agent/memory/MemoryCoordinator.js')
);
const { ToolRouterAdapter } = await import(
  path.join(repoRoot, 'dist/tools/runtime/adapter/ToolRouterAdapter.js')
);
const { RuntimeCapabilityCatalog } = await import(
  path.join(repoRoot, 'dist/tools/runtime/adapter/RuntimeCapabilityCatalog.js')
);
const { UnifiedToolCatalog } = await import(
  path.join(repoRoot, 'dist/tools/catalog/UnifiedToolCatalog.js')
);
const { createProvider, autoDetectProvider } = await import(
  path.join(repoRoot, 'dist/ai/AiFactory.js')
);
const { runScopedModuleMining } = await import(
  path.join(repoRoot, 'dist/agent/runs/module-mining/ScopedModuleMiningAgentRun.js')
);
const { assertFrozenJudgeModelLoadReceiptV1, createFrozenJudgeModelLoadReceiptV1, judgeCandidate } =
  await import(path.join(repoRoot, 'dist/agent/evaluation/MiningJudge.js'));
const {
  FrozenStrictProductionEvaluationProviderV1,
  assertStrictFixtureGoldenProviderV1,
  createStrictProductionSourceFixtureRuntimeV1,
} = await import(path.join(repoRoot, 'dist/agent/evaluation/StrictProductionFixtureEvaluation.js'));
// dist 早于严格 golden 预检落地时导出缺失：单独报“需重建”，不让下面的预检把 TypeError 误报成 provider 不符。
if (typeof assertStrictFixtureGoldenProviderV1 !== 'function') {
  console.error(
    '[eval:mining] dist/agent/evaluation/StrictProductionFixtureEvaluation.js is stale (missing assertStrictFixtureGoldenProviderV1) — run `npm run build` first.'
  );
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const goldenPath = path.resolve(repoRoot, args.golden || 'test/fixtures/mining-eval/golden.json');
const goldenBytes = readFileSync(goldenPath);
const golden = JSON.parse(goldenBytes.toString('utf8'));
const goldenCases = golden.fixtures || golden.cases || [];
const budgetTokens = Number(args['budget-tokens'] || 2_000_000);
const startedAt =
  typeof args['frozen-started-at'] === 'string'
    ? args['frozen-started-at']
    : new Date().toISOString();
const outDir = path.resolve(
  repoRoot,
  args.out || path.join('test-reports', 'mining-eval', startedAt.slice(0, 19).replaceAll(':', '-'))
);

// --model 必须伴随显式 --provider:autoDetect/env 默认的 provider 与用户想评的模型档
// 可能不同家(有 DeepSeek key 时默认档≠google),静默组合会评错对象。judge 侧同规则。
if (typeof args.model === 'string' && typeof args.provider !== 'string') {
  console.error(
    '[eval:mining] --model requires an explicit --provider (评哪个 provider 的哪个模型档必须显式成对)。'
  );
  process.exit(1);
}
if (typeof args['judge-model'] === 'string' && typeof args['judge-provider'] !== 'string') {
  console.error('[eval:mining] --judge-model requires an explicit --judge-provider.');
  process.exit(1);
}
// 严格 golden 预检：必须在解析任何真实 provider(createProvider/autoDetectProvider 可能读 key、
// 缺 key 时抛错)和跑任何 fixture 之前完成，否则真实模型会跑进冻结 runtime，负例空洞通过且回执
// 带真实 provider 身份。判定与 runFixture 注入冻结 runtime 的条件一致(expectedDisposition 为真值)。
try {
  assertStrictFixtureGoldenProviderV1({ cases: goldenCases, requestedProvider: args.provider });
} catch (err) {
  console.error(
    `[eval:mining] ${err instanceof Error ? err.message : String(err)} — golden ${path.relative(repoRoot, goldenPath)} 含 expectedDisposition 的严格 case 只在冻结 strict runtime 上评估，请显式传 --provider frozen-fixture；真实模型评估严格 golden 需要另行设计非冻结 runtime port。`
  );
  process.exit(1);
}
const provider =
  args.provider === 'frozen-fixture'
    ? new FrozenStrictProductionEvaluationProviderV1()
    : args.provider
      ? createProvider({
          provider: args.provider,
          ...(typeof args.model === 'string' ? { model: args.model } : {}),
        })
      : autoDetectProvider();
if (!provider) {
  console.error(
    '[eval:mining] no AI provider available — set ALEMBIC_DEEPSEEK_API_KEY (or pass --provider ollama with a local ollama).'
  );
  process.exit(1);
}
const judgeEnabled = args.judge === true || typeof args['judge-provider'] === 'string';
const judgeProvider = judgeEnabled
  ? args['judge-provider'] === 'frozen-fixture'
    ? new FrozenStrictProductionEvaluationProviderV1()
    : args['judge-provider']
      ? createProvider({
          provider: args['judge-provider'],
          ...(typeof args['judge-model'] === 'string' ? { model: args['judge-model'] } : {}),
        })
      : provider
  : null;
const judgeImplementationModuleSha256 = sha256(
  readFileSync(path.join(repoRoot, 'dist/agent/evaluation/MiningJudge.js'))
);
const judgeModelLoadReceipt = judgeEnabled
  ? createFrozenJudgeModelLoadReceiptV1({
      selectionMode:
        typeof args['judge-provider'] === 'string' && typeof args['judge-model'] === 'string'
          ? 'explicit'
          : typeof args['judge-provider'] === 'string'
            ? 'auto-detected'
            : 'producer-reuse',
      requestedProvider:
        typeof args['judge-provider'] === 'string' ? args['judge-provider'] : provider.name,
      requestedModel:
        typeof args['judge-model'] === 'string'
          ? args['judge-model']
          : typeof args['judge-provider'] === 'string'
            ? null
            : provider.model,
      resolvedProvider: judgeProvider.name,
      resolvedModel: judgeProvider.model,
      temperature: 0,
      maxTokens: 800,
      implementationModuleSha256: judgeImplementationModuleSha256,
    })
  : null;

process.stdout.write(
  `[eval:mining] provider=${provider.name}/${provider.model}${judgeEnabled ? ` judge=${judgeProvider.name}/${judgeProvider.model}` : ''} budgetTokens=${budgetTokens}\n`
);
if (judgeModelLoadReceipt) {
  process.stdout.write(
    `[eval:mining] judgeModelLoadReceipt=${judgeModelLoadReceipt.receiptHash}\n`
  );
}

const tempRoots = [];
const fixtureResults = [];
const notes = [
  'precision/recall(heuristic) 是关键词+引用文件的方向性判据，非语义判定；--judge 的 precision(judge) 才是语义口径。',
  'LLM 有方差：结论看多次运行的区间，不看单点。',
];
let usedTokens = 0;

try {
  for (const fixture of goldenCases) {
    if (usedTokens >= budgetTokens) {
      notes.push(
        `budget-tokens 用尽(${usedTokens}/${budgetTokens})，fixture "${fixture.id}" 及之后被跳过。`
      );
      console.warn(`[eval:mining] budget exhausted — skipping ${fixture.id}`);
      continue;
    }
    process.stdout.write(`[eval:mining] fixture ${fixture.id} …\n`);
    const entry = await runFixture(fixture);
    fixtureResults.push(entry);
    usedTokens +=
      (entry.observations.usage?.inputTokens || 0) + (entry.observations.usage?.outputTokens || 0);
  }
} finally {
  for (const root of tempRoots) {
    rmSync(root, { force: true, recursive: true });
  }
}

if (judgeModelLoadReceipt) {
  assertFrozenJudgeModelLoadReceiptV1(judgeModelLoadReceipt, {
    resolvedProvider: judgeProvider.name,
    resolvedModel: judgeProvider.model,
  });
}
const report = {
  ...buildReport({
    startedAt,
    provider: `${provider.name}/${provider.model}`,
    judgeProvider: judgeEnabled ? `${judgeProvider.name}/${judgeProvider.model}` : null,
    fixtureResults,
    notes,
  }),
  judgeModelLoadReceipt,
  evaluationReceipts: {
    goldenSha256: sha256(goldenBytes),
    configSha256: sha256(
      JSON.stringify({ budgetTokens, judgeEnabled, startedAt, fixtureCount: fixtureResults.length })
    ),
    providerSha256: sha256(JSON.stringify({ provider: provider.name, model: provider.model })),
    judgeProviderSha256: judgeProvider
      ? sha256(JSON.stringify({ provider: judgeProvider.name, model: judgeProvider.model }))
      : null,
    negativeResults: fixtureResults
      .filter((entry) => entry.expectedCandidateCount === 0)
      .map((entry) => ({
        fixtureId: entry.fixtureId,
        candidateCount: entry.score.candidateCount,
        passed: entry.score.candidateCount === 0,
      })),
  },
};
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(path.join(outDir, 'report.md'), `${renderReportMarkdown(report)}\n`);
process.stdout.write(
  `[eval:mining] report → ${path.relative(repoRoot, outDir)}/report.{json,md}\n`
);
for (const entry of fixtureResults) {
  const s = entry.score;
  process.stdout.write(
    `[eval:mining] ${s.fixtureId}: candidates=${s.candidateCount} recall=${pct(s.recall)} precision(h)=${pct(s.heuristicPrecision)}${s.judgePrecision !== null ? ` precision(j)=${pct(s.judgePrecision)}` : ''} triviality=${pct(s.trivialityRate)} abandoned=${entry.observations.abandonedModules.length}\n`
  );
}

async function runFixture(fixture) {
  // 隔离：fixture 副本 + 临时 dataRoot + 内存 gateway —— 与真实 KB 零接触。
  const fixtureRoot = mkdtempSync(path.join(tmpdir(), `mining-eval-${fixture.id}-`));
  tempRoots.push(fixtureRoot);
  cpSync(path.resolve(path.dirname(goldenPath), fixture.fixturePath), fixtureRoot, {
    recursive: true,
  });
  const dataRoot = mkdtempSync(path.join(tmpdir(), `mining-eval-data-${fixture.id}-`));
  tempRoots.push(dataRoot);

  const strictEvaluation = fixture.expectedDisposition
    ? createStrictProductionSourceFixtureRuntimeV1({
        fixture,
        projectRoot: fixtureRoot,
        provider,
      })
    : null;

  const created = [];
  const gateway = createEvaluationRecipeGateway(created, fixture.id);

  const memoryCoordinator = new MemoryCoordinator();
  const scopeId = `eval-${fixture.id}:analyst`;
  memoryCoordinator.createDimensionScope(scopeId);
  const systemRunContext = createSystemRunContext({
    scopeId,
    memoryCoordinator,
    dimensionMeta: { id: `eval-${fixture.id}` },
    dimensionId: `eval-${fixture.id}`,
    dimId: `eval-${fixture.id}`,
    outputType: 'candidate',
    source: 'system',
  });
  const capabilityCatalog = new RuntimeCapabilityCatalog();
  const agentService = new AgentService({
    runtimeBuilder: new AgentRuntimeBuilder({
      aiProvider: provider,
      container: {
        get: (name) => (name === 'capabilityCatalog' ? capabilityCatalog : undefined),
      },
      projectRoot: fixtureRoot,
      dataRoot,
      // 与生产宿主 AgentModule 一致：目录只做 manifest 存储端口，router 显式经 toolRouter 传入。
      // W2a-02 起 AgentRuntime/AgentRuntimeBuilder 不再从目录取路由兜底，只挂在目录上的 router
      // 会让第一次 builder.build() 抛 'AgentRuntime requires ToolRouter'。
      toolRegistry: new UnifiedToolCatalog(),
      toolRouter: new ToolRouterAdapter({
        contextFactory: {
          // 生产宿主 ToolContextFactory 的职责：服务注入 + request.runtime 透传(台账/维度元)。
          create: (request) => ({
            projectRoot: fixtureRoot,
            tokenBudget: 8000,
            recipeGateway: gateway,
            memoryCoordinator: request.runtime?.memoryCoordinator ?? memoryCoordinator,
            runtime: request.runtime,
          }),
        },
      }),
    }),
  });

  const childContexts = {};
  const modules = fixture.modules.map((moduleInput) =>
    strictEvaluation
      ? {
          ...moduleInput,
          strategyContext: {
            ...(moduleInput.strategyContext || {}),
            strictProduction: strictEvaluation.runtimePort,
          },
        }
      : moduleInput
  );
  for (const moduleInput of modules) {
    childContexts[moduleInput.moduleId] = { systemRunContext };
  }
  const budget = fixture.budget || { analystTokens: 12_000, totalRecipeBudget: 6 };

  // 走生产入口 runScopedModuleMining 而非直呼 module-mining-session profile：
  // 生产链(coldstart/rescan)在该入口做 normalize/超大模块拆分/contextMap/预算附着，
  // 直呼 profile 会绕过它们——harness 量到的就不是真实链路(门0 实测发现的覆盖缺陷)。
  // shim 只把 harness 的隔离 childContexts 补进请求，其余请求形状由生产入口构造。
  const runResult = await runScopedModuleMining({
    agentService: {
      run: (request) =>
        agentService.run({
          ...request,
          context: { ...(request.context || {}), childContexts },
        }),
    },
    modules,
    projectFacts: fixture.projectFacts || { project: fixture.id },
    budget,
  });

  const observations = collectRunObservations(runResult);
  if (strictEvaluation) {
    created.push(...strictEvaluation.capturedCandidates);
  }
  let judgeVerdicts = null;
  if (judgeEnabled && created.length > 0) {
    judgeVerdicts = [];
    for (const [candidateIndex, candidate] of created.entries()) {
      try {
        const verdict = await judgeCandidate({
          candidate,
          projectRoot: fixtureRoot,
          chat: async (prompt) => {
            const result = await judgeProvider.chatWithTools(prompt, {
              temperature: 0,
              maxTokens: 800,
            });
            return String(result?.text ?? '');
          },
          // 逐条打印被跳过的来源、无可读切片与裁决解析失败，区分“缺证据的 reject”与真实 reject。
          onDiagnostic: (diagnostic) => {
            console.warn(
              `[eval:mining] judge ${fixture.id}#${candidateIndex} ${formatJudgeDiagnostic(diagnostic)}`
            );
          },
        });
        judgeVerdicts.push(verdict);
      } catch (err) {
        console.warn(
          `[eval:mining] judge error: ${err instanceof Error ? err.message : String(err)}`
        );
        judgeVerdicts.push(null);
      }
    }
  }

  return {
    fixtureId: fixture.id,
    expectedCandidateCount: strictEvaluation?.expectedCandidateCount ?? null,
    score: scoreFixture({ fixture, candidates: created, judgeVerdicts }),
    candidates: created,
    judgeVerdicts,
    observations,
    sourceEvidence: strictEvaluation
      ? {
          sourceRevisionVectorHash: strictEvaluation.sourceRevisionVectorHash,
          providerIdentity: strictEvaluation.providerIdentity,
          loadedSources: strictEvaluation.loadedSources.map(
            ({ content: _content, evidenceEntryId: _evidenceEntryId, ...source }) => source
          ),
          routeReceipts: Object.values(runResult.phases?.moduleResults || {}).map(
            (child) => child?.phases?._strictRoleRouteReceipt || null
          ),
        }
      : null,
  };
}

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      continue;
    }
    const key = arg.slice(2);
    const next = argv[index + 1];
    if (next && !next.startsWith('--')) {
      parsed[key] = next;
      index++;
    } else {
      parsed[key] = true;
    }
  }
  return parsed;
}

function pct(value) {
  return value === null || value === undefined ? 'n/a' : `${Math.round(value * 100)}%`;
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}
