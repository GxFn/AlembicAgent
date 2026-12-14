import { afterEach, expect, test, vi } from 'vitest';
import { bestOf, interleavedBest } from './helpers/redactionTiming.js';

afterEach(() => {
  vi.restoreAllMocks();
});

test('preserves sub-millisecond batch costs and ratios on a millisecond CPU clock', () => {
  let micros = 0;
  // 模拟按整毫秒更新的计数器，同时验证内核耗时也计入。
  vi.spyOn(process, 'threadCpuUsage').mockImplementation((previous) => ({
    user: 0,
    system: Math.floor(micros / 1000) * 1000 - (previous?.system ?? 0),
  }));
  const timing = interleavedBest(
    ['first', 'second'],
    () => {
      micros += 125;
    },
    () => {
      micros += 500;
    },
    3
  );
  expect(timing.baseline).toBe(0.25);
  expect(timing.candidate).toBe(1);
  expect(timing.candidate / timing.baseline).toBe(4);
});

test('fails explicitly when the CPU clock does not advance', () => {
  vi.spyOn(process, 'threadCpuUsage').mockReturnValue({ user: 0, system: 0 });
  expect(() => bestOf(['sample'], [() => undefined], 1)).toThrow('Insufficient thread CPU time');
});
