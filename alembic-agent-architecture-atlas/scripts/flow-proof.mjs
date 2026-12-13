import fs from 'node:fs';
import { atlasRoot, hash, repositoryRoot, safeFile } from './atlas-lib.mjs';

// 审阅过的短行段。每段还与审阅基线的文件摘要绑定，避免行号随源码变化而冒充旧证据。
const service = 'src/agent/service/AgentService.ts',
  runtime = 'src/agent/runtime/AgentRuntime.ts',
  pipe = 'src/agent/strategies/PipelineStrategy.ts',
  attemptFile = 'src/agent/strategies/pipeline/attempt.ts',
  coord = 'src/agent/coordination/AgentRunCoordinator.ts',
  router = 'src/tools/runtime/router.ts',
  adapter = 'src/tools/runtime/adapter/ToolRouterAdapter.ts',
  terminal = 'src/tools/runtime/handlers/terminal.ts',
  outcomes = 'src/tools/runtime/handlers/knowledge/submissionResult.ts',
  obs = 'src/agent/utils/toolOutcomes.ts',
  tests = 'alembic-agent-architecture-atlas/test/',
  fixture = `${tests}flow-pilot.test.ts`,
  pilot = `${tests}pilot.test.ts`,
  strict = 'test/pipeline-strategy-strict-timeout-terminal.test.ts';
export const segments = {
  start: [service, 'AgentService.run', 103, 111],
  proposal: [runtime, 'AgentRuntime.processToolCalls', 1850, 1862],
  permit: ['src/agent/runtime/toolPipeline/accessGates.ts', 'allowlistGate.before', 85, 100],
  read: ['src/tools/runtime/handlers/code.ts', 'readSingleFile', 1503, 1519],
  receipt: [runtime, 'AgentRuntime.processToolCalls', 2015, 2023],
  notify: [runtime, 'AgentRuntime.processToolCalls', 2015, 2029],
  pair: [runtime, 'AgentRuntime.processToolCalls', 2154, 2158],
  status: [service, 'inferRunStatus', 559, 576],
  deadline: [runtime, 'AgentRuntime.executeRun', 480, 493],
  message: ['src/agent/runtime/MessageAdapter.ts', 'SimpleArrayAdapter.appendToolResult', 348, 356],
  limit: ['src/agent/runtime/AgentRuntimeTypes.ts', 'MAX_TOOL_CALLS_PER_ITER', 320, 322],
  cap: [runtime, 'AgentRuntime.processToolCalls', 1852, 1862],
  continuation: [runtime, 'AgentRuntime.processToolCalls', 1887, 1897],
  dispatch: [runtime, 'AgentRuntime.processToolCalls', 1973, 1985],
  overflow: [runtime, 'AgentRuntime.processToolCalls', 2161, 2168],
  adapter: [adapter, 'ToolRouterAdapter.executeCall', 291, 306],
  preflight: [adapter, 'ToolRouterAdapter.executeCall', 331, 342],
  schedule: [router, 'ToolRouter.execute', 257, 266],
  recheck: [router, 'ToolRouter.execute', 272, 284],
  invoke: [router, 'ToolRouter.execute', 293, 301],
  routerEnd: [adapter, 'ToolRouterAdapter.executeCall', 364, 376],
  envelope: ['src/tools/kernel/result.ts', 'ToolResultEnvelope', 401, 412],
  cwd: [terminal, 'handleExec', 126, 132],
  safety: [terminal, 'handleExec', 140, 146],
  bins: [terminal, 'handleExec', 149, 161],
  sandbox: [terminal, 'handleExec', 166, 182],
  sandboxCall: [terminal, 'execInSandboxOrDirect', 448, 459],
  invalidate: [terminal, 'execAndInvalidateSearchCache', 416, 425],
  terminalPort: ['src/tools/kernel/registry.ts', 'ToolContext', 234, 241],
  plan: [coord, 'AgentRunCoordinator.run', 122, 135],
  child: [coord, 'runChildren · settleChild', 401, 412],
  consume: [coord, 'runChildren · settleChild', 427, 440],
  skip: [coord, 'runChildren · settleChild', 382, 393],
  aggregate: [coord, 'runChildren', 592, 605],
  merge: [coord, 'defaultMerge', 965, 977],
  coord: ['src/agent/service/AgentRunContracts.ts', 'onChildResult', 166, 174],
  attempt: [attemptFile, 'runStageAttempt', 158, 171],
  activity: [attemptFile, 'runStageAttempt', 165, 179],
  retry: [attemptFile, 'runStageAttempt', 220, 231],
  runAgain: [pipe, 'PipelineStrategy.executeStage', 2169, 2182],
  outcome: [pipe, 'PipelineStrategy.execute', 705, 721],
  partial: ['src/agent/strategies/pipeline/contracts.ts', 'StageResult.partial', 14, 28],
  recovery: [service, 'resolveTimeoutRecovery', 521, 531],
  finalStage: [service, 'resolveTimeoutRecovery', 527, 540],
  project: [service, 'AgentService.projectRecoveredTimeouts', 354, 367],
  runResult: ['src/agent/service/AgentRunContracts.ts', 'AgentRunResult', 244, 255],
  observed: [obs, 'readToolObservation', 15, 27],
  classify: [outcomes, 'classifyProductionOutcome', 62, 76],
  created: [outcomes, 'completeCreatedSubmission', 401, 412],
  duplicate: [outcomes, 'duplicateBlockedResult', 127, 136],
  merged: [outcomes, 'mergedIntoProposalResult', 157, 168],
  unknown: [outcomes, 'unrecognizedOutcomeResult', 236, 247],
  count: [obs, 'isPersistedSubmission', 67, 81],
  candidate: [obs, 'hasPersistedCandidate', 71, 81],
  qualityInput: [pipe, 'PipelineStrategy.timedOutGateSource', 1308, 1318],
  gate: [pipe, 'PipelineStrategy.processGate', 755, 768],
  timeoutGate: [pipe, 'PipelineStrategy.processGate', 774, 789],
  strictFail: [pipe, 'PipelineStrategy.processGate', 856, 863],
  producer: [pipe, 'PipelineStrategy.timedOutGateSource', 1316, 1332],
  strictPass: [pipe, 'PipelineStrategy.processGate', 794, 810],
  strictGate: ['src/agent/production/StrictProductionStages.ts', '严格生产阶段合同', 99, 115],
  success: [fixture, 'same read reaches the second request', 113, 121],
  denied: [fixture, 'same read is denied before dispatch but has a second request', 102, 111],
  cancelled: [
    fixture,
    'same read is kept after callback cancellation without another request',
    91,
    100,
  ],
  before: [pilot, 'cancel-before', 293, 304],
  timeout: [pilot, 'timeout', 327, 336],
  batch: [pilot, 'partial', 346, 354],
  eight: [fixture, 'eight proposed reads have eight paired replies', 91, 106],
  nine: [fixture, 'nine proposed reads omit the ninth before dispatch', 113, 125],
  queue: [fixture, 'queued action %s', 204, 219],
  children: [fixture, 'coordinator stage %s', 302, 319],
  retryCase: [fixture, 'fast retry %s', 340, 353],
  recoveryCase: [
    `${tests}reader-contracts.test.ts`,
    '两个阶段都曾超时，最后一个的回复为 %s、timedOut=%s → %s',
    62,
    78,
  ],
  persistence: [fixture, 'persistence projection %s %s %s', 375, 390],
  terminalCase: [fixture, 'handler boundary %s', 405, 418],
  strictAnalyst: [strict, '严格 analyst 超时 + G1 pass', 202, 218],
  strictDegrade: [strict, '严格 analyst 超时 + G1 degrade', 234, 244],
  strictProd: [strict, '严格 producer 超时 + G2 pass', 261, 277],
};
export function compileFlowProof() {
  const cache = new Map();
  const clips = {};
  const inputs = {};
  const scope = JSON.parse(
    fs.readFileSync(safeFile(atlasRoot, 'evidence/iterations/v10-flows-scope.json'), 'utf8'),
  );
  for (const [key, [file, symbol, start, end]] of Object.entries(segments)) {
    if (!cache.has(file)) {
      const raw = fs.readFileSync(safeFile(repositoryRoot, file), 'utf8');
      inputs[file] = hash(raw);
      if (scope.files[file] !== inputs[file]) {
        throw new Error(`业务推演需要重新审阅：${file}`);
      }
      cache.set(file, raw.split(/\r?\n/u));
    }
    const lines = cache.get(file).slice(start - 1, end);
    if (
      lines.length !== end - start + 1 ||
      lines.length > 18 ||
      !lines.some((line) => line.trim())
    ) {
      throw new Error(`无效的推演行段：${key}`);
    }
    clips[key] = { file, symbol, start, end, lines };
  }
  return { schemaVersion: 1, baseline: scope.baseline, clips };
}
export function buildFlowAsset() {
  const text = JSON.stringify(compileFlowProof());
  const sha256 = hash(text);
  return {
    ref: {
      url: `atlas-data/flows-${sha256.slice(7)}.json`,
      sha256,
      bytes: Buffer.byteLength(text),
    },
    text,
  };
}
