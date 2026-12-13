/**
 * 单独验证“同一个读取提议”。原六场景的拒绝项提议的是另一种工具，不能借用其调用次数。
 * 目录和处理器用现有实现，模型只回放固定响应。文件只在 Atlas 临时目录内创建、读取和移除。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { AgentRuntimeBuilder } from '../../src/agent/service/AgentRuntimeBuilder.js';
import { AgentService } from '../../src/agent/service/AgentService.js';
import type { ToolCallRequest } from '../../src/tools/kernel/request.js';
import { RuntimeCapabilityCatalog } from '../../src/tools/runtime/adapter/RuntimeCapabilityCatalog.js';
import { ToolRouterAdapter } from '../../src/tools/runtime/adapter/ToolRouterAdapter.js';
import { TOOL_REGISTRY } from '../../src/tools/runtime/registry.js';

const usage = { inputTokens: 13, outputTokens: 5 };
type Pathway = 'success' | 'denied' | 'cancelled' | 'eight' | 'nine';
async function sample(id: Pathway) {
  const folder = join(import.meta.dirname, '../.cache/flows');
  mkdirSync(folder, { recursive: true });
  const projectRoot = mkdtempSync(join(folder, 'sample-'));
  const proposed = id === 'eight' ? 8 : id === 'nine' ? 9 : 1;
  const calls = Array.from({ length: proposed }, (_, i) => {
    const name = i ? `part-${i + 1}.ts` : 'sample.ts';
    writeFileSync(join(projectRoot, name), `export const answer = ${42 + i};\n`);
    return {
      id: `T${i + 1}`,
      name: 'code',
      args: { action: 'read', params: { filePaths: [name] } },
    };
  });
  const read = vi.spyOn(fs, 'readFile');
  try {
    const chat = vi
      .fn()
      .mockResolvedValueOnce({ text: null, functionCalls: calls, usage })
      .mockResolvedValue({ text: '已核对', functionCalls: [], usage });
    const catalog = new RuntimeCapabilityCatalog();
    const create = vi.fn((request: ToolCallRequest) => ({
      projectRoot,
      tokenBudget: 8000,
      runtime: request.runtime,
      abortSignal: request.abortSignal ?? undefined,
    }));
    const router = new ToolRouterAdapter({ contextFactory: { create } });
    const dispatch = vi.spyOn(router, 'execute');
    const builder = new AgentRuntimeBuilder({
      container: { get: (key: string) => (key === 'capabilityCatalog' ? catalog : undefined) },
      toolRegistry: {
        has: (key: string) => Object.hasOwn(TOOL_REGISTRY, key),
        getManifest: () => null,
      },
      toolRouter: router,
      aiProvider: { name: 'scripted-fixture', model: 'no-network', chatWithTools: chat },
      projectRoot,
      dataRoot: projectRoot,
    });
    const service = new AgentService({ runtimeBuilder: builder });
    const controller = new AbortController();
    const result = await service.run({
      profile: {
        basePreset: 'chat',
        skills: [],
        strategy: { type: 'single' },
        actionSpace: { mode: 'listed', toolIds: id === 'denied' ? ['memory'] : ['code'] },
        params: { maxIterations: 4 },
      },
      message: { content: '读取样例文件并确认工具结果。' },
      context: { source: 'http-chat' },
      execution: {
        timeoutMs: 5000,
        abortSignal: controller.signal,
        onToolCall: () => {
          if (id === 'cancelled') {
            controller.abort();
          }
        },
      },
    });
    const messages: {
      role: string;
      toolCallId?: string;
      content?: string;
      toolCalls?: { id: string }[];
    }[] = chat.mock.calls[1]?.[1]?.messages ?? [];
    const answers = messages.filter((m) => m.role === 'tool');
    const expected = id === 'denied' ? 0 : Math.min(proposed, 8);
    const actualReads = read.mock.calls.filter(([path]) =>
      String(path).startsWith(`${projectRoot}/`),
    );
    expect(actualReads).toHaveLength(expected);
    expect(dispatch).toHaveBeenCalledTimes(expected);
    expect(create).toHaveBeenCalledTimes(expected);
    expect(result.toolCalls).toHaveLength(Math.min(proposed, 8));
    expect(result.toolCalls.filter((r) => r.envelope?.status === 'success')).toHaveLength(expected);
    expect(chat).toHaveBeenCalledTimes(id === 'cancelled' ? 1 : 2);
    expect(result.status).toBe(id === 'cancelled' ? 'aborted' : 'success');
    if (id === 'cancelled') {
      expect(answers).toHaveLength(0);
      expect(JSON.stringify(result.toolCalls[0].envelope)).toContain('answer = 42');
    } else {
      expect(answers.map((m) => m.toolCallId)).toEqual(calls.slice(0, 8).map((fc) => fc.id));
      expect(
        messages.find((m) => m.role === 'assistant' && m.toolCalls)?.toolCalls?.map((c) => c.id),
      ).toEqual(calls.slice(0, 8).map((fc) => fc.id));
    }
    if (id === 'denied') {
      expect(result.diagnostics?.blockedTools.length).toBeGreaterThan(0);
      expect(result.toolCalls[0].envelope).toBeUndefined();
      expect(answers[0].content).toContain('code');
      expect(answers[0].content).not.toContain('answer = 42');
    } else {
      const routeIds = result.toolCalls.map((r) => r.envelope?.callId);
      expect(new Set(routeIds).size).toBe(expected);
      for (const [i, entry] of result.toolCalls.entries()) {
        expect(entry.envelope?.callId).toEqual(expect.any(String));
        expect(entry.envelope?.callId).not.toBe(calls[i].id);
        if (id !== 'cancelled') {
          expect(answers[i].content).toContain(`answer = ${42 + i}`);
        }
      }
      if (id === 'nine') {
        expect(answers.some((m) => m.toolCallId === 'T9')).toBe(false);
        expect(messages.some((m) => m.content?.includes('工具调用数量超限'))).toBe(true);
      }
    }
    // 仅保留计数和教学别名，不输出真实运行标识、绝对路径或信封全文。
    console.info(
      'ATLAS_FLOW ' +
        JSON.stringify({
          id,
          proposed,
          dispatches: dispatch.mock.calls.length,
          reads: actualReads.length,
          records: result.toolCalls.length,
          envelopes: result.toolCalls.filter((r) => !!r.envelope).length,
          turns: chat.mock.calls.length,
          paired: answers.map((m) => m.toolCallId),
          service: result.status,
        }),
    );
  } finally {
    read.mockRestore();
    rmSync(projectRoot, { recursive: true, force: true });
  }
}
it('same read reaches the second request', () => sample('success'));
it('same read is denied before dispatch but has a second request', () => sample('denied'));
it('same read is kept after callback cancellation without another request', () =>
  sample('cancelled'));
it('eight proposed reads have eight paired replies', () => sample('eight'));
it('nine proposed reads omit the ninth before dispatch', () => sample('nine'));

import { AgentRunCoordinator } from '../../src/agent/coordination/AgentRunCoordinator.js';
import { AgentMessage } from '../../src/agent/runtime/AgentMessage.js';
import type {
  AgentRunInput,
  CompiledAgentProfile,
} from '../../src/agent/service/AgentRunContracts.js';
import { PipelineStrategy } from '../../src/agent/strategies/PipelineStrategy.js';
import { isPersistedSubmission } from '../../src/agent/utils/toolOutcomes.js';
import { classifyProductionOutcome } from '../../src/tools/runtime/handlers/knowledge/submissionResult.js';

// A 占用调度位。只计 B 的上下文与端口调用，所有宿主方法均为内存桩。
it.each(['allowed', 'revoked', 'cancelled', 'early'] as const)('queued action %s', async (mode) => {
  const entered = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const operation = vi.fn(async () => undefined);
  const factory = vi.fn(() => ({
    projectRoot: import.meta.dirname,
    tokenBudget: 4000,
    knowledgeManagement: {
      update: async () => {
        entered.resolve();
        await resume.promise;
      },
      reject: operation,
    },
  }));
  const router = new ToolRouterAdapter({ contextFactory: { create: factory } });
  const req = (operation: string): ToolCallRequest => ({
    toolId: 'knowledge',
    surface: 'runtime',
    actor: { user: 'fixture' },
    source: { kind: 'runtime' },
    args: {
      action: 'manage',
      params: {
        id: 'fixture',
        operation,
        ...(operation === 'update' ? { data: { title: 'fixture' } } : {}),
      },
    },
  });
  const busy = router.execute(req('update'));
  await entered.promise;
  const controller = new AbortController();
  const allowedTools = { knowledge: mode === 'early' ? [] : ['manage'] };
  const pending = router.execute({
    ...req('reject'),
    abortSignal: controller.signal,
    runtime: { allowedTools },
  });
  expect(operation).not.toHaveBeenCalled();
  if (mode === 'revoked') {
    allowedTools.knowledge = [];
  }
  if (mode === 'cancelled') {
    controller.abort();
  }
  resume.resolve();
  expect((await busy).ok).toBe(true);
  const envelope = await pending;
  expect(factory.mock.calls.length - 1).toBe(mode === 'early' ? 0 : 1);
  expect(operation).toHaveBeenCalledTimes(mode === 'allowed' ? 1 : 0);
  expect(envelope.status).toBe(
    mode === 'allowed' ? 'success' : mode === 'cancelled' ? 'aborted' : 'blocked',
  );
  expect(envelope.callId).toEqual(expect.any(String));
  console.info(
    'ATLAS_FLOW ' +
      JSON.stringify({
        id: `queue-${mode}`,
        allocations: factory.mock.calls.length - 1,
        invocations: operation.mock.calls.length,
        status: envelope.status,
      }),
  );
});

it.each(['all', 'child', 'callback'] as const)('coordinator stage %s', async (mode) => {
  const started: string[] = [],
    consumed: string[] = [];
  const parent: AgentRunInput = {
    profile: { id: 'parent' },
    params: { dimensions: [{ id: 'A' }, { id: 'B' }] },
    message: { content: 'fixture' },
    context: {
      source: 'internal',
      coordination: {
        onChildResult: ({ result }) => {
          consumed.push(result.status);
          if (mode === 'callback') {
            throw new Error('fixture consumer');
          }
        },
      },
    },
  };
  const profile: CompiledAgentProfile = {
    kind: 'compiled-agent-profile',
    id: 'parent',
    title: 'fixture',
    serviceKind: 'system-analysis',
    lifecycle: 'active',
    basePreset: 'chat',
    actionSpace: { mode: 'listed', toolIds: [] },
    additionalTools: [],
    params: {},
    runtimeOverrides: {},
    concurrency: {
      mode: 'parallel',
      concurrency: 1,
      partitioner: 'generateSessionDimensions',
      childProfile: 'child',
    },
  };
  const result = await new AgentRunCoordinator()
    .run(parent, profile, async (child) => {
      const code = String(child.params?.dimId);
      started.push(code);
      if (mode === 'child' && code === 'A') {
        throw new Error('fixture child');
      }
      return {
        runId: code,
        profileId: 'child',
        reply: 'confirmed',
        status: 'success',
        phases: {},
        toolCalls: [],
        usage: { ...usage, iterations: 1, durationMs: 1 },
        diagnostics: null,
      };
    })
    .then(
      (value) => ({ kind: 'return', value }),
      (err: unknown) => {
        if (
          !(err instanceof Error) ||
          !('partialResult' in err) ||
          !('coordinationFailures' in err)
        ) {
          throw err;
        }
        expect(err.coordinationFailures).toEqual([
          expect.objectContaining({ hook: 'onChildResult' }),
        ]);
        return { kind: 'throw', value: err.partialResult };
      },
    );
  expect(started).toEqual(mode === 'callback' ? ['A'] : ['A', 'B']);
  expect(consumed).toEqual(
    mode === 'callback'
      ? ['success']
      : mode === 'child'
        ? ['error', 'success']
        : ['success', 'success'],
  );
  expect(result.kind).toBe(mode === 'callback' ? 'throw' : 'return');
  expect(result.value).toMatchObject({
    status: mode === 'all' ? 'success' : 'error',
    phases: {
      childResults: [
        expect.objectContaining({ status: mode === 'child' ? 'error' : 'success' }),
        expect.objectContaining({ status: mode === 'callback' ? 'aborted' : 'success' }),
      ],
    },
  });
  console.info(
    'ATLAS_FLOW ' +
      JSON.stringify({ id: `children-${mode}`, started, consumed, exit: result.kind }),
  );
});

it.each([
  ['zero', 0, 0, false],
  ['unknown', null, 0, false],
  ['completed', 0, 1, false],
  ['readback', 0, 0, true],
] as const)('fast retry %s', async (mode, startedToolCalls, completedToolCalls, requiresReadback) => {
  const partial = { startedToolCalls, completedToolCalls, requiresReadback };
  const reply = (text: string) => ({
    reply: text,
    toolCalls: [],
    tokenUsage: { input: 1, output: 1 },
    iterations: 1,
  });
  const reactLoop = vi
    .fn()
    .mockResolvedValueOnce({ ...reply(''), timedOut: true, partial })
    .mockResolvedValueOnce(reply('recovered'));
  const output = await new PipelineStrategy({
    stages: [{ name: 'analyze', retryBudget: { maxIterations: 1 } }],
  }).execute({ id: 'fixture', reactLoop }, new AgentMessage({ content: 'fixture' }));
  expect(reactLoop).toHaveBeenCalledTimes(mode === 'zero' ? 2 : 1);
  expect(output.toolCalls).toEqual([]);
  if (mode === 'zero') {
    expect(output.phases.analyze).toMatchObject({ reply: 'recovered' });
  } else {
    expect(output.phases.analyze).toMatchObject({ timedOut: true, partial });
  }
  expect(output.outcome).toBe(mode === 'zero' ? 'completed' : 'failed');
  console.info(
    'ATLAS_FLOW ' +
      JSON.stringify({
        id: `retry-${mode}`,
        attempts: reactLoop.mock.calls.length,
        outcome: output.outcome,
        partial,
      }),
  );
});

// 只向实际分类、统计函数传入不同去向的固定对象，不调用写口。
it.each([
  ['created', 'created', 'pending', true],
  ['duplicates', 'duplicate_blocked', 'pending', false],
  ['merged', 'merged_into_proposal', 'pending', false],
  ['unknown', 'processed', 'pending', false],
  ['created', 'created', 'active', false],
] as const)('persistence projection %s %s %s', (key, status, lifecycle, counted) => {
  const payload = {
    status,
    lifecycle,
    ...(key === 'created' ? { id: 'K1' } : key === 'merged' ? { proposalId: 'P1' } : {}),
    readiness: { ready: false },
  };
  const lists = key === 'unknown' ? {} : { [key]: [payload] };
  // 聚焦非空列表的优先级，不把测试投影当成可提交给 Core 的完整实体。
  const kind = classifyProductionOutcome(
    lists as unknown as Parameters<typeof classifyProductionOutcome>[0],
  );
  const call = {
    tool: 'knowledge',
    args: { action: 'submit' },
    envelope: { ok: true, status: 'success', structuredContent: payload },
  };
  expect(kind).toBe(key === 'unknown' ? null : key);
  expect(isPersistedSubmission(call)).toBe(counted);
  console.info(
    `ATLAS_FLOW ${JSON.stringify({ id: `save-${key}-${lifecycle}`, kind, status, counted })}`,
  );
});

// 只调用处理器。即使条件放行也使用返回常量的内存端口，不运行命令、不接触真实终端。
it.each(['stub', 'subdir', 'missing'] as const)('handler boundary %s', async (mode) => {
  const { handle } = await import('../../src/tools/runtime/handlers/terminal.js');
  const exec = vi.fn(async () => ({ exitCode: 0, stdout: 'fixture', stderr: '' }));
  const result = await handle(
    'exec',
    { command: 'git status', cwd: mode === 'subdir' ? 'src' : '.' },
    {
      projectRoot: join(import.meta.dirname, '..'),
      tokenBudget: 4000,
      commandAllowlist: { bins: ['git'] },
      allowUnsandboxedTerminal: false,
      ...(mode === 'missing' ? {} : { sandboxExecutor: { exec } }),
    },
  );
  expect(exec).toHaveBeenCalledTimes(mode === 'stub' ? 1 : 0);
  expect(result.ok).toBe(mode === 'stub');
  if (mode === 'subdir') {
    expect(result.error).toContain('allowlist-git-cwd');
  }
  if (mode === 'missing') {
    expect(result._meta?.resultStatus).toBe('blocked');
  }
  console.info(
    `ATLAS_FLOW ${JSON.stringify({ id: `terminal-${mode}`, ok: result.ok, port: exec.mock.calls.length, status: result._meta?.resultStatus ?? null })}`,
  );
});
