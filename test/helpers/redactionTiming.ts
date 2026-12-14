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

// Linux 上线程 CPU 计数可能按约 1ms 的粒度更新。单次测短输入会读到 0 或 1 个刻度，
// 取最小值后分母甚至为 0。每次采样都累积完整输入批次，取每批均值，不给耗时垫底。
const MIN_SAMPLE_MICROS = 20_000;
const SAMPLE_DEADLINE_MS = 5_000;

function measureBatch(
  inputs: readonly string[],
  implementation: (text: string) => unknown
): number {
  const deadline = performance.now() + SAMPLE_DEADLINE_MS;
  const started = process.threadCpuUsage();
  let batches = 0;
  let target = 1;
  do {
    for (; batches < target; batches++) {
      for (const input of inputs) {
        implementation(input);
      }
    }
    const { user, system } = process.threadCpuUsage(started);
    const micros = user + system;
    if (micros >= MIN_SAMPLE_MICROS) {
      return micros / batches / 1000;
    }
    // 预过滤命中时一批可能只用微秒。倍增到下一次读钟，仅限制两次读钟间的批数，
    // 不限制总批数。独立墙钟只负责识别计时异常，不参与倍率计算。
    target += Math.min(target, 4096);
  } while (performance.now() < deadline);
  throw new Error(`Insufficient thread CPU time after ${batches} redaction batches`);
}

/** 交错测量多个实现，各取多轮采样中最小的每批耗时（毫秒）。 */
export function bestOf(
  inputs: readonly string[],
  implementations: ReadonlyArray<(text: string) => unknown>,
  rounds: number
): number[] {
  const best = implementations.map(() => Number.POSITIVE_INFINITY);
  for (let round = 0; round < rounds; round++) {
    for (const [slot, implementation] of implementations.entries()) {
      const elapsed = measureBatch(inputs, implementation);
      best[slot] = Math.min(best[slot] ?? Number.POSITIVE_INFINITY, elapsed);
    }
  }
  return best;
}
