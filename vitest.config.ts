import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
// 计时断言与长时间模糊测试争用 CPU 时，基线与候选的耗时会被不同比例放大。
// 两组按序执行，计时文件独占一个 worker，普通用例仍可并行，支持原有文件名和 -t 筛选。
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
    // 仅测试进程开放显式 GC，使内存回收断言在本地与 CI 都会执行。
    execArgv: ['--expose-gc'],
    projects: [
      {
        extends: true,
        test: {
          name: 'timing',
          include: timingSuites,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'agent',
          include: ['test/**/*.test.ts'],
          exclude: timingSuites,
          sequence: { groupOrder: 2 },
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
