/**
 * D13 的倍数只比较同一线程内同步、无 I/O 的脱敏计算。进程被调度出去的时间会让较慢的一方
 * 更容易跨过时间片，尤其在多个仓库同时验证时。用执行线程的用户态 + 内核态 CPU 时间（微秒），
 * 保留原先的交错顺序、轮次、最小值与毫秒单位。实际超时和绝对延迟仍用墙钟单独约束。
 */
export function interleavedBest(
  inputs: readonly string[],
  baseline: (text: string) => unknown,
  candidate: (text: string) => unknown,
  rounds: number
): { baseline: number; candidate: number } {
  const [baselineBest = 0, candidateBest = 0] = bestOf(inputs, [baseline, candidate], rounds);
  return { baseline: baselineBest, candidate: candidateBest };
}

/** 交错测量多个实现（每轮依次各跑一遍），各取最小值（毫秒）。 */
export function bestOf(
  inputs: readonly string[],
  implementations: ReadonlyArray<(text: string) => unknown>,
  rounds: number
): number[] {
  const best = implementations.map(() => Number.POSITIVE_INFINITY);
  for (let round = 0; round < rounds; round++) {
    for (const [slot, implementation] of implementations.entries()) {
      const started = process.threadCpuUsage();
      for (const input of inputs) {
        implementation(input);
      }
      const { user, system } = process.threadCpuUsage(started);
      best[slot] = Math.min(best[slot] ?? Number.POSITIVE_INFINITY, (user + system) / 1000);
    }
  }
  return best;
}
