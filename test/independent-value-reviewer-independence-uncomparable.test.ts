import { createHash } from 'node:crypto';
import Logger from '@alembic/core/logging';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFrozenEvidenceProjection,
  type IndependentReviewAxisV1,
  IndependentValueReviewer,
  type IndependentValueReviewInputV1,
} from '../src/agent/evaluation/IndependentValueReviewer.js';

import {
  critic,
  identity,
  invocation,
  producerBinding,
  producerInvocation,
  reviewBinding,
  writer,
} from './helpers/strictModel.js';

const HEX64 = 'a1b2c3d4'.repeat(8);
const HEX40 = 'f0e1d2c3'.repeat(5);
const AXES: readonly IndependentReviewAxisV1['axis'][] = [
  'entailment',
  'contradiction-free',
  'project-specificity',
  'actionability',
  'scope-correctness',
  'retrieval-fitness',
];
const content = '1|export function handler() {\n2|  return wrapResult(run);\n3|}';
const contentHash = createHash('sha256').update(content).digest('hex');
const evidence = createFrozenEvidenceProjection({
  sourceRevisionVectorHash: 'vector-1',
  entries: [
    {
      evidenceEntryId: 'E-1',
      relativePath: 'src/handler.ts',
      blobHash: 'blob-1',
      contentHash,
      startLine: 1,
      endLine: 3,
      content,
    },
  ],
});

const authored = {
  title: 'Preserve Result envelopes at handler boundaries',
  kind: 'rule',
  doClause: 'Return Result<T> from every handler',
  dontClause: 'Do not leak raw exceptions',
  markdown: 'Use the project Result envelope.',
  usageGuide: 'Apply when adding a handler.',
  retrievalProfile: { intents: ['handler error contract'] },
  negativeIntent: ['internal helper'],
  scope: { moduleIds: ['handlers'], dimensionIds: ['error-resilience'] },
  evidenceEntryIds: ['E-1'],
};

const passingReview = JSON.stringify({
  axes: AXES.map((axis) => ({
    axis,
    verdict: 'pass',
    score: 2,
    reasonCode: 'supported',
    evidenceEntryIds: ['E-1'],
  })),
  noveltyDecision: 'novel-project-specific',
  duplicateDecision: 'no-match',
  citedLines: ['src/handler.ts:1'],
});

function baseInput(
  overrides: Partial<IndependentValueReviewInputV1> = {}
): IndependentValueReviewInputV1 {
  return {
    authored,
    evidence,
    expectedSourceRevisionVectorHash: 'vector-1',
    producerIdentity: 'producer/different',
    admissionReceiptId: 'admission-1',
    calibrationReceiptHash: 'calibration-1',
    repairAttempt: 0,
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('G2 身份边界与单模型复核', () => {
  it.each([
    '',
    'unknown',
    'name/',
    '/model',
    null,
    HEX64,
    `sha256:${HEX64}`,
    `producer/sha256:${HEX64}`,
    `producer/sha1:${HEX40}`,
    `producer/${HEX64}`,
    `${HEX64}/independent`,
    'reviewer/different',
    'openrouter/meta/llama-3',
    ' reviewer/independent ',
    'REVIEWER/independent',
  ])('仅有旧式坐标 %j 不能授予独立资格', async (producer) => {
    const chat = vi.fn(async () => passingReview);
    const result = await new IndependentValueReviewer({ identity, chat }).review(
      baseInput({ producerIdentity: producer as string })
    );
    expect(result).toMatchObject({
      verdict: 'reject',
      reasonCode: 'reviewer-independence-uncomparable',
      axes: [],
    });
    expect(chat).not.toHaveBeenCalled();
  });
  it('同一文字坐标仍直接否决，即使日志不可用', async () => {
    vi.spyOn(Logger.getInstance(), 'warn').mockImplementation(() => {
      throw new Error('observer failed');
    });
    const chat = vi.fn(async () => passingReview);
    const decision = await new IndependentValueReviewer({ identity, chat }).review(
      baseInput({ producerIdentity: 'reviewer/independent' })
    );
    expect(decision.reasonCode).toBe('reviewer-not-independent');
    expect(chat).not.toHaveBeenCalled();
  });
  it('显式同模型复核可运行但不能升级为独立裁决', async () => {
    const chat = vi.fn(async () => passingReview);
    const decision = await new IndependentValueReviewer({
      mode: 'advisory',
      identity,
      chat,
    }).review(baseInput({ producerIdentity: 'reviewer/independent' }));
    expect(chat).toHaveBeenCalledOnce();
    expect(decision).toMatchObject({ verdict: 'pass', reviewMode: 'advisory' });
    expect(() => IndependentValueReviewer.projectG2Review(decision, 0)).toThrow(
      'STRICT_REVIEW_ADVISORY_NOT_AUTHORITY'
    );
  });
  it('来源漂移与次数耗尽先于任何模型调用', async () => {
    const chat = vi.fn(async () => passingReview);
    const subject = new IndependentValueReviewer({ identity, chat });
    expect((await subject.review(baseInput({ repairAttempt: 3 }))).reasonCode).toBe(
      'semantic-repair-limit'
    );
    expect(
      (await subject.review(baseInput({ expectedSourceRevisionVectorHash: 'other' }))).reasonCode
    ).toBe('source-drift');
    expect(chat).not.toHaveBeenCalled();
  });
  it('声明冲突、别名指向相同模型或生产证据被改写时，调用前拒绝', async () => {
    const chat = vi.fn(async () => passingReview);
    for (const [route, producer] of [
      [critic, { ...producerInvocation, runId: 'changed' }],
      [{ ...critic, modelId: 'other' }, producerInvocation],
      [{ ...critic, canonicalModelId: writer.canonicalModelId }, producerInvocation],
      [{ ...critic, artifactHash: writer.artifactHash }, producerInvocation],
    ] as const) {
      const decision = await new IndependentValueReviewer({
        identity,
        ...reviewBinding(chat, route),
      }).review(baseInput({ ...producerBinding, producerInvocation: producer }));
      expect(decision.verdict).toBe('reject');
    }
    expect(chat).not.toHaveBeenCalled();
  });
  it.each([
    'missing',
    'fallback',
    'hot-switch',
    'prompt',
    'output',
    'wrong-run',
    'reused-call',
  ])('响应证据 %s 不匹配时不消费评审正文', async (fault) => {
    const chat = async (prompt: string) => {
      if (fault === 'missing') {
        return passingReview;
      }
      const route =
        fault === 'fallback'
          ? writer
          : fault === 'hot-switch'
            ? { ...critic, deploymentHash: writer.artifactHash }
            : critic;
      const call = invocation(
        'reviewer',
        route,
        fault === 'prompt' ? 'changed' : prompt,
        fault === 'output' ? 'changed' : passingReview
      );
      return {
        reply: passingReview,
        invocation:
          fault === 'wrong-run'
            ? { ...call, runId: 'other' }
            : fault === 'reused-call'
              ? { ...call, invocationId: producerInvocation.invocationId }
              : call,
      };
    };
    const decision = await new IndependentValueReviewer({
      identity,
      reviewerRoute: critic,
      chat,
    }).review(baseInput(producerBinding));
    expect(decision.verdict).toBe('reject');
    expect(decision.reasonCode).toBe(
      fault === 'missing' ? 'reviewer-independence-uncomparable' : 'reviewer-model-binding-mismatch'
    );
  });
  it('同一提供方的两个受信模型可以独立评审，证据改变必改变决策摘要', async () => {
    const review = async (modelVersion: string) => {
      const reviewerRoute = { ...critic, providerId: writer.providerId, modelVersion };
      return new IndependentValueReviewer({
        identity: { ...identity, provider: writer.providerId },
        ...reviewBinding(async () => passingReview, reviewerRoute),
      }).review(baseInput(producerBinding));
    };
    const first = await review('critic-2');
    const next = await review('critic-3');
    expect(first).toMatchObject({
      verdict: 'pass',
      reviewMode: 'independent',
      modelEvidence: { verdict: 'different' },
    });
    expect(next.decisionHash).not.toBe(first.decisionHash);
    expect(() =>
      IndependentValueReviewer.projectG2Review({ ...first, modelEvidence: next.modelEvidence }, 0)
    ).toThrow('STRICT_REVIEW_DECISION_BINDING_INVALID');
  });
});
