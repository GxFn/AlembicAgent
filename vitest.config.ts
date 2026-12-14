import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
// 沿公开契约 → 宿主装配 → 运行循环 → 协议与工具 → 结果消费选取日常回归。
// 每个文件只归一组。新文件默认进入 agent，全量与覆盖率命令不依赖手工维护的白名单。
const quickSuites = [
  'contract-surface',
  'layer-contract',
  'agent-surface-floor',
  'agent-lifecycle',
  'AgentRuntime',
  'forced-summary',
  'LLMGateway',
  'transport-protocols',
  'tool-system',
  'tool-runtime-contract',
  'runtime-terminal-safety',
  'memory-context',
  'evidence-collector-fidelity',
  'strict-production-chain',
  'independent-value-reviewer-core-g2-contract',
  'Redaction',
].map((name) => `test/${name}.test.ts`);

// 计时文件继续串行独占一个 worker，避免与随机语料争用 CPU。
const timingSuites = [
  'test/redaction-*-performance.test.ts',
  'test/redaction-detectors.test.ts',
  'test/redaction-source-policy.test.ts',
];

export default defineConfig({
  resolve: {
    conditions: ['alembic-dev'],
    alias: [
      { find: /^#agent\/(.*)$/u, replacement: `${projectRoot}src/agent/$1` },
      { find: /^#ai\/(.*)$/u, replacement: `${projectRoot}src/ai/$1` },
      { find: /^#shared\/(.*)$/u, replacement: `${projectRoot}src/shared/$1` },
      { find: /^#tools\/(.*)$/u, replacement: `${projectRoot}src/tools/$1` },
    ],
  },
  test: {
    maxWorkers: 2,
    // 正常运行保留失败用例的上下文。调查成功路径时用 npm test -- --silent=false。
    silent: 'passed-only',
    // 仅测试进程开放显式 GC，使内存回收断言在本地与 CI 都会执行。
    execArgv: ['--expose-gc'],
    projects: [
      {
        extends: true,
        test: {
          name: 'quick',
          include: quickSuites,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'agent',
          include: ['test/**/*.test.ts'],
          exclude: [...quickSuites, ...timingSuites],
          sequence: { groupOrder: 2 },
        },
      },
      {
        extends: true,
        test: {
          name: 'timing',
          include: timingSuites,
          fileParallelism: false,
          sequence: { groupOrder: 3 },
        },
      },
    ],
    testTimeout: 30000,
    hookTimeout: 30000,
    teardownTimeout: 10000,
    coverage: {
      provider: 'v8',
      // Ratchet floor, pinned just below the 2026-06-19 baseline measured over the
      // files the suite imports (statements 52.89 / branches 43.21 / functions 57.3
      // / lines 52.94). Coverage may only climb from here: raise these as suites are
      // added, and never lower a threshold without a recorded reason. Enable with
      // `vitest run --coverage` (requires the @vitest/coverage-v8 devDep).
      thresholds: {
        statements: 52,
        branches: 42,
        functions: 56,
        lines: 52,
      },
    },
  },
});
