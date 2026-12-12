/** 将正文中的反例交给实际产品函数。只替换运行返回值，绝不调用真实模型或持久化端口。 */
import { describe, expect, it } from 'vitest';
import { DiagnosticsCollector } from '../../src/agent/runtime/DiagnosticsCollector.js';
import type { AgentRunInput, AgentRuntimeLike } from '../../src/agent/service/AgentRunContracts.js';
import { AgentService } from '../../src/agent/service/AgentService.js';
import { isPersistedSubmission } from '../../src/agent/utils/toolOutcomes.js';
import { classifyProductionOutcome } from '../../src/tools/runtime/handlers/knowledge/submissionResult.js';

const input: AgentRunInput = {
  profile: { preset: 'chat' },
  message: { content: '检查状态' },
  context: { source: 'internal' },
};
function dispatch(execute: AgentRuntimeLike['execute']) {
  return new AgentService({
    runtimeBuilder: { build: () => ({ id: 'controlled-runtime', execute }) },
  }).run(input);
}

describe('技术地图 · 单次运行的状态优先级', () => {
  // 这里刻意构造相互矛盾的返回值，验证服务如何裁决；不表示默认策略必然会产生这些组合。
  it.each([
    ['aborted', 'abort_signal', 'policy_rejected', 'partial', true, 'aborted'],
    ['failed', 'abort_signal', 'policy_rejected', 'partial', true, 'timeout'],
    ['failed', 'abort_signal', 'policy_rejected', 'partial', false, 'aborted'],
    ['failed', undefined, 'policy_rejected', 'partial', false, 'blocked'],
    ['failed', undefined, undefined, 'partial', false, 'error'],
    ['abandoned', undefined, undefined, '保存了部分发现', false, 'success'],
    ['abandoned', undefined, undefined, '  ', false, 'error'],
    ['completed', undefined, 'fallback_reply', '备用回答', false, 'error'],
  ] as const)('outcome=%s cancel=%s warning=%s reply=%s timedOut=%s → %s', async (outcome, cancel, warning, reply, timedOut, status) => {
    const diagnostics = new DiagnosticsCollector();
    if (cancel) {
      diagnostics.recordCancelReason(cancel);
    }
    if (timedOut) {
      diagnostics.recordTimedOutStage('analyze');
    }
    if (warning) {
      diagnostics.warn({ code: warning, message: 'fixture' });
    }
    const result = await dispatch(async () => ({
      reply,
      phases: { _pipelineOutcome: { outcome } },
      diagnostics: diagnostics.toJSON(),
    }));
    expect(result.status).toBe(status);
  });

  it.each([
    ['补跑完成', false, 'success'],
    [' ', false, 'timeout'],
    ['仍有输出', true, 'timeout'],
  ] as const)('两个阶段都曾超时，最后一个的回复为 %s、timedOut=%s → %s', async (reply, timedOut, status) => {
    const diagnostics = new DiagnosticsCollector();
    diagnostics.recordTimedOutStage('analyze');
    diagnostics.recordTimedOutStage('produce');
    diagnostics.recordCancelReason('stage_timeout');
    const original = diagnostics.toJSON();
    const result = await dispatch(async () => ({
      reply: '整次回复',
      diagnostics: original,
      phases: {
        _pipelineOutcome: { outcome: 'completed' },
        analyze: { reply: '有效' },
        produce: { reply, timedOut },
      },
    }));
    expect(result.status).toBe(status);
    const stages = ['analyze', 'produce'];
    expect(result.diagnostics?.timedOutStages).toEqual(status === 'success' ? [] : stages);
    expect(result.diagnostics?.recoveredTimedOutStages).toEqual(
      status === 'success' ? stages : undefined,
    );
    expect(original.timedOutStages).toEqual(stages);
    expect(original.efficiency?.cancelReason).toBe('stage_timeout');
  });
  it.each([
    [new Error('timeout while waiting'), 'error'],
    [new Error('abort requested'), 'error'],
    [new Error('permission denied'), 'blocked'],
    [Object.assign(new Error('denied'), { name: 'AbortError' }), 'aborted'],
    [
      Object.assign(new Error('denied'), { name: 'AbortError', code: 'AGENT_EXECUTION_TIMEOUT' }),
      'timeout',
    ],
  ] as const)('执行层异常 %s → %s', async (err, status) => {
    const result = await dispatch(async () => {
      throw err;
    });
    expect(result.status).toBe(status);
    expect(result.toolCalls).toEqual([]);
  });
});

describe('技术地图 · 提交去向和可统计的候选', () => {
  it.each([
    [['created', 'rejected'], 'created'],
    [['merged', 'duplicates'], 'duplicates'],
    [['blocked', 'merged'], 'merged'],
    [['blocked', 'rejected'], 'rejected'],
    [['blocked'], 'blocked'],
    [['pendingSemanticReview'], null],
    [[], null],
  ] as const)('非空列表 %j → %s', (keys, outcome) => {
    // 接口只看数组是否有成员。用占位对象演示优先级，不把它当作有效的 Core 实体。
    const stub = Object.fromEntries(keys.map((key) => [key, [{}]]));
    expect(
      classifyProductionOutcome(stub as unknown as Parameters<typeof classifyProductionOutcome>[0]),
    ).toBe(outcome);
  });
  it.each([
    ['success', true, 'created', 'abc', 'pending', true],
    ['partial', true, 'created', 'abc', 'staging', true],
    ['success', false, 'created', 'abc', 'pending', false],
    ['error', true, 'created', 'abc', 'pending', false],
    ['success', true, 'created', '  ', 'pending', false],
    ['success', true, 'created', 'abc', 'active', false],
    ['success', true, 'merged_into_proposal', 'abc', 'staging', false],
    ['success', true, 'processed', 'abc', 'pending', false],
  ] as const)('工具 %s ok=%s，业务 %s id=%s 生命周期 %s → %s', (status, ok, state, id, lifecycle, persisted) => {
    const payload = { status: state, id, lifecycle, readiness: { ready: false } };
    const call = {
      tool: 'knowledge',
      args: { action: 'submit' },
      envelope: { status, ok, structuredContent: payload },
    };
    expect(isPersistedSubmission(call)).toBe(persisted);
    expect(isPersistedSubmission({ ...call, result: { error: 'outer error' } })).toBe(false);
    expect(isPersistedSubmission({ ...call, args: { action: 'manage' } })).toBe(false);
  });
});
