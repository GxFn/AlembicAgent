import { createHash } from 'node:crypto';
import {
  assertStrictG2ReceiptV1,
  createStrictAcceptedCorpusInspectionV1,
  createStrictAdmissionReceiptV1,
  createStrictG1ReceiptV1,
  createStrictG2ReceiptV1,
  STRICT_G1_HARD_AXES_V1,
  type StrictG2ReceiptV1,
} from '@alembic/core/knowledge';
import Logger from '@alembic/core/logging';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFrozenEvidenceProjection,
  type IndependentReviewAxisV1,
  type IndependentReviewDecisionV1,
  IndependentValueReviewer,
  type IndependentValueReviewInputV1,
} from '../src/agent/evaluation/IndependentValueReviewer.js';

// 使用宿主实际调用的投影与 Core 包入口。独立评审意见、准入查重是两份证据。
// 既要断言可编码，也要检查裁决、修复权限与回执重放，避免“没有抛错但错误放行”。
// C05 Core 侧现状：producer/sha256:<hash> 与 provider/model/method 两种坐标在 Core 的
//      identity 全等检查里同样恒不相等，同模型自评可被编码为独立 G2 回执；Agent 过渡期只发诊断。

const UNCOMPARABLE_LOG_MESSAGE = '[IndependentValueReviewer] reviewer independence uncomparable';
const AXES: readonly IndependentReviewAxisV1['axis'][] = [
  'entailment',
  'contradiction-free',
  'project-specificity',
  'actionability',
  'scope-correctness',
  'retrieval-fitness',
];
const REVIEWER_IDENTITY = { provider: 'reviewer', model: 'independent', method: 'review' };
const FINGERPRINT = `sha256:${'a'.repeat(64)}`;
const PRODUCER_MODEL_HASH = `sha256:${'d'.repeat(64)}`;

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

interface RawAxisOverride {
  readonly axis: IndependentReviewAxisV1['axis'];
  readonly verdict: IndependentReviewAxisV1['verdict'];
}

/** 构造六轴全 pass/2 的合法输出，再按需覆盖单轴（verdict/score 自动配对）或整体字段。 */
function rawReview(
  options: {
    readonly axisOverrides?: readonly RawAxisOverride[];
    readonly omitAxes?: readonly IndependentReviewAxisV1['axis'][];
    readonly noveltyDecision?: IndependentReviewDecisionV1['noveltyDecision'];
    readonly duplicateDecision?: IndependentReviewDecisionV1['duplicateDecision'];
    readonly citedLines?: readonly string[];
  } = {}
): string {
  const scoreByVerdict = { pass: 2, narrow: 1, fail: 0 } as const;
  const overrides = new Map((options.axisOverrides ?? []).map((row) => [row.axis, row]));
  const omitted = new Set(options.omitAxes ?? []);
  return JSON.stringify({
    axes: AXES.filter((axis) => !omitted.has(axis)).map((axis) => {
      const verdict = overrides.get(axis)?.verdict ?? 'pass';
      return {
        axis,
        verdict,
        score: scoreByVerdict[verdict],
        reasonCode: 'supported',
        evidenceEntryIds: ['E-1'],
      };
    }),
    noveltyDecision: options.noveltyDecision ?? 'novel-project-specific',
    duplicateDecision: options.duplicateDecision ?? 'no-match',
    citedLines: options.citedLines ?? ['src/handler.ts:1'],
  });
}

function baseInput(
  overrides: Partial<IndependentValueReviewInputV1> = {}
): IndependentValueReviewInputV1 {
  return {
    authored,
    evidence,
    expectedSourceRevisionVectorHash: 'vector-1',
    producerIdentity: `producer/${PRODUCER_MODEL_HASH}`,
    admissionReceiptId: 'admission-1',
    calibrationReceiptHash: 'calibration-1',
    repairAttempt: 0,
    ...overrides,
  };
}

async function review(
  raw: string,
  overrides: Partial<IndependentValueReviewInputV1> = {}
): Promise<IndependentReviewDecisionV1> {
  const reviewer = new IndependentValueReviewer({
    identity: REVIEWER_IDENTITY,
    chat: async () => raw,
  });
  return reviewer.review(baseInput(overrides));
}

// 经 @alembic/core 包子路径（宿主同样从 @alembic/core/knowledge 导入）构造合法的 G1/准入回执，
// 让 createStrictG2ReceiptV1 只因 Agent 裁决本身的可编码性而成功或失败。
const g1Receipt = createStrictG1ReceiptV1({
  candidateFingerprint: FINGERPRINT,
  retrievalReadinessHash: `sha256:${'b'.repeat(64)}`,
  rows: STRICT_G1_HARD_AXES_V1.map((axis) => ({
    axis,
    verdict: 'pass' as const,
    reasonCode: 'supported',
    evidenceRefs: ['E-1'],
  })),
});
const admissionReceipt = createStrictAdmissionReceiptV1({
  g1Receipt,
  corpusInspection: createStrictAcceptedCorpusInspectionV1({
    runId: 'run-1',
    analysisFixpointHash: 'fixpoint-1',
    privateCorpusRevision: 'revision-1',
    revisionRootManifestHash: `sha256:${'c'.repeat(64)}`,
    entries: [],
  }),
  inputFingerprint: FINGERPRINT,
  finalAdmittedFingerprint: FINGERPRINT,
  exactMatches: [],
  semanticMatches: [],
  consolidation: {
    action: 'create',
    reasonCode: 'new-candidate',
    targetRecipeId: null,
    targetFingerprint: null,
  },
  algorithmVersion: 'admission-algo-1',
});

/** 夹具只补宿主持有的身份和准入信息。评分、意见、权限与版本使用真实投影。 */
function encodeAsHostG2(
  decision: IndependentReviewDecisionV1,
  producerModelHash = PRODUCER_MODEL_HASH,
  repairAttempt = 0
): StrictG2ReceiptV1 {
  const projected = IndependentValueReviewer.projectG2Review(decision, repairAttempt);
  if (projected.kind !== 'scored') {
    throw new Error(projected.reasonCode);
  }
  const evidenceRefs = projected.fields.novelty.evidenceRefs;
  return createStrictG2ReceiptV1({
    g1Receipt,
    admissionReceipt,
    reviewedFingerprint: FINGERPRINT,
    producer: {
      identity: `producer/${producerModelHash}`,
      method: 'strict-producer-expression-v1',
      modelHash: producerModelHash,
      promptHash: 'reason-hash-1',
    },
    reviewer: {
      identity: `${decision.reviewerIdentity.provider}/${decision.reviewerIdentity.model}/${decision.reviewerIdentity.method}`,
      method: decision.reviewerIdentity.method,
      modelHash: sha256(JSON.stringify(decision.reviewerIdentity)),
      promptHash: decision.calibrationReceiptHash,
    },
    ...projected.fields,
    duplicate: {
      decision: 'no-match',
      reasonCode: 'core-admission-complete-corpus-no-match',
      evidenceRefs,
      admissionAlgorithmVersion: admissionReceipt.algorithmVersion,
      comparedPrivateCorpusRevision: admissionReceipt.privateCorpusRevision,
      matchedRecipeIds: [],
      matchedFingerprints: [],
      targetRecipeId: null,
      consolidationFingerprint: null,
    },
    calibrationReceiptHash: decision.calibrationReceiptHash,
  });
}

function thrownMessage(operation: () => unknown): string | null {
  try {
    operation();
    return null;
  } catch (err: unknown) {
    return err instanceof Error ? err.message : String(err);
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('IndependentValueReviewer × Core createStrictG2ReceiptV1 — 六轴裁决对照组', () => {
  it.each([
    ['六轴 pass + novel + no-match', rawReview(), 'pass', 'pass'],
    [
      '一轴 narrow + novel + no-match',
      rawReview({ axisOverrides: [{ axis: 'entailment', verdict: 'narrow' }] }),
      'narrow',
      'revise',
    ],
    [
      '一轴 fail',
      rawReview({ axisOverrides: [{ axis: 'actionability', verdict: 'fail' }] }),
      'reject',
      'reject',
    ],
    [
      '六轴 pass + known-general',
      rawReview({ noveltyDecision: 'known-general' }),
      'reject',
      'reject',
    ],
    ['六轴 pass + not-novel', rawReview({ noveltyDecision: 'not-novel' }), 'reject', 'reject'],
  ] as const)('%s → Agent %s → Core %s（带六轴，可编码）', async (_label, raw, agentVerdict, coreVerdict) => {
    const decision = await review(raw);
    expect(decision.verdict).toBe(agentVerdict);
    expect(decision.axes).toHaveLength(6);
    const g2 = encodeAsHostG2(decision);
    expect(g2.verdict).toBe(coreVerdict);
    expect(g2.permittedRepairFields).toEqual(
      agentVerdict === 'narrow' ? ['authored-projection'] : []
    );
  });
});

describe('IndependentValueReviewer × Core createStrictG2ReceiptV1 — 七种整体拒绝（方案 A 契约）', () => {
  const wholeRejections: readonly {
    readonly reasonCode: string;
    readonly raw: string;
    readonly overrides?: Partial<IndependentValueReviewInputV1>;
  }[] = [
    { reasonCode: 'semantic-repair-limit', raw: rawReview(), overrides: { repairAttempt: 3 } },
    {
      reasonCode: 'source-drift',
      raw: rawReview(),
      overrides: { expectedSourceRevisionVectorHash: 'vector-2' },
    },
    {
      reasonCode: 'reviewer-not-independent',
      raw: rawReview(),
      overrides: { producerIdentity: 'reviewer/independent' },
    },
    {
      reasonCode: 'authored-evidence-missing',
      raw: rawReview(),
      overrides: { authored: { ...authored, evidenceEntryIds: ['E-1', 'E-9'] } },
    },
    { reasonCode: 'review-output-invalid', raw: `${rawReview()}\nNote: see {details} above.` },
    { reasonCode: 'review-citation-invalid', raw: rawReview({ citedLines: ['src/handler.ts:9'] }) },
    { reasonCode: 'review-rubric-incomplete', raw: rawReview({ omitAxes: ['entailment'] }) },
  ];

  it('覆盖 review() 的全部七个整体拒绝出口', () => {
    expect(wholeRejections.map((row) => row.reasonCode)).toEqual([
      'semantic-repair-limit',
      'source-drift',
      'reviewer-not-independent',
      'authored-evidence-missing',
      'review-output-invalid',
      'review-citation-invalid',
      'review-rubric-incomplete',
    ]);
  });

  it.each(
    wholeRejections.map((row) => [row.reasonCode, row] as const)
  )('%s：reject 且 axes=[]，宿主必须在构造 G2 之前按 verdict/axes 终结', async (reasonCode, row) => {
    vi.spyOn(Logger.getInstance(), 'warn').mockImplementation(() => Logger.getInstance());
    const decision = await review(row.raw, row.overrides);
    // 宿主分支依据：整体拒绝的形状固定为 reject + 空轴 + 空 citation，reasonCode 带拒绝分类。
    expect(decision).toMatchObject({
      verdict: 'reject',
      reasonCode,
      axes: [],
      citedLines: [],
      noveltyDecision: 'not-novel',
      duplicateDecision: 'no-match',
    });
    expect(
      IndependentValueReviewer.projectG2Review(decision, row.overrides?.repairAttempt ?? 0)
    ).toEqual({
      kind: 'unscored',
      reasonCode,
      decisionHash: decision.decisionHash,
    });
    expect(() => encodeAsHostG2(decision)).toThrow(reasonCode);
  });
});

describe('IndependentValueReviewer × Core — 拒绝优先于收窄，查重意见独立留证', () => {
  const narrow = [{ axis: 'entailment', verdict: 'narrow' }] as const;
  it.each([
    ['一轴 narrow + not-novel', rawReview({ axisOverrides: narrow, noveltyDecision: 'not-novel' })],
    [
      '一轴 narrow + known-general',
      rawReview({ axisOverrides: narrow, noveltyDecision: 'known-general' }),
    ],
    ['六轴 pass + merge', rawReview({ duplicateDecision: 'merge' })],
    ['六轴 pass + duplicate', rawReview({ duplicateDecision: 'duplicate' })],
    [
      '一轴 narrow + duplicate',
      rawReview({ axisOverrides: narrow, duplicateDecision: 'duplicate' }),
    ],
    ['一轴 narrow + merge', rawReview({ axisOverrides: narrow, duplicateDecision: 'merge' })],
  ] as const)('%s → 两端均拒绝且不能改写候选', async (_label, raw) => {
    const decision = await review(raw);
    expect(decision.axes).toHaveLength(6);
    expect(decision.verdict).toBe('reject');
    const receipt = encodeAsHostG2(decision);
    expect(receipt).toMatchObject({
      verdict: 'reject',
      permittedRepairFields: [],
      duplicate: { decision: 'no-match' },
      independentReview: {
        decisionHash: decision.decisionHash,
        duplicateDecision: decision.duplicateDecision,
        verdict: 'reject',
      },
    });
    assertStrictG2ReceiptV1(receipt);
  });

  it('只给未耗尽的收窄授权；复验不能换绑决策或修复轮次', async () => {
    const raw = rawReview({ axisOverrides: narrow });
    const last = await review(raw, { repairAttempt: 1 });
    expect(encodeAsHostG2(last, PRODUCER_MODEL_HASH, 1)).toMatchObject({
      verdict: 'revise',
      permittedRepairFields: ['authored-projection'],
    });
    expect(() => IndependentValueReviewer.projectG2Review(last, 2)).toThrow(
      'STRICT_REVIEW_DECISION_VERDICT_MISMATCH'
    );
    expect(() =>
      IndependentValueReviewer.projectG2Review({ ...last, duplicateDecision: 'duplicate' }, 1)
    ).toThrow('STRICT_REVIEW_DECISION_BINDING_INVALID');
    const exhausted = await review(raw, { repairAttempt: 2 });
    expect(exhausted).toMatchObject({
      verdict: 'reject',
      reasonCode: 'independent-repair-exhausted',
    });
    expect(encodeAsHostG2(exhausted, PRODUCER_MODEL_HASH, 2)).toMatchObject({
      verdict: 'reject',
      permittedRepairFields: [],
    });
  });

  it('使用同一评分时三个独立意见生成三个不同回执', async () => {
    const receipts = await Promise.all(
      (['no-match', 'merge', 'duplicate'] as const).map(async (duplicateDecision) =>
        encodeAsHostG2(await review(rawReview({ axisOverrides: narrow, duplicateDecision })))
      )
    );
    expect(receipts.map((row) => row.verdict)).toEqual(['revise', 'reject', 'reject']);
    expect(new Set(receipts.map((row) => row.receiptHash)).size).toBe(3);
  });

  it('全量六轴排列跨过模型解析、实际投影及 Core 签发后无分歧或错误授权', async () => {
    vi.spyOn(Logger.getInstance(), 'warn').mockImplementation(() => Logger.getInstance());
    vi.spyOn(Logger.getInstance(), 'info').mockImplementation(() => Logger.getInstance());
    const states = ['pass', 'narrow', 'fail'] as const;
    const counts = { pass: 0, revise: 0, reject: 0 };
    for (let code = 0; code < 3 ** AXES.length; code++) {
      const axisOverrides = AXES.map((axis, index) => ({
        axis,
        verdict: states[Math.floor(code / 3 ** index) % 3],
      }));
      for (const noveltyDecision of [
        'novel-project-specific',
        'not-novel',
        'known-general',
      ] as const) {
        for (const duplicateDecision of ['no-match', 'merge', 'duplicate'] as const) {
          const decision = await review(
            rawReview({ axisOverrides, noveltyDecision, duplicateDecision })
          );
          const receipt = encodeAsHostG2(decision);
          assertStrictG2ReceiptV1(receipt);
          const blocked =
            duplicateDecision !== 'no-match' ||
            noveltyDecision !== 'novel-project-specific' ||
            axisOverrides.some((row) => row.verdict === 'fail');
          const expected = blocked ? 'reject' : code === 0 ? 'pass' : 'revise';
          const label = `axes=${code}, novelty=${noveltyDecision}, opinion=${duplicateDecision}`;
          expect(receipt.verdict, label).toBe(expected);
          expect(decision.verdict, label).toBe(expected === 'revise' ? 'narrow' : expected);
          expect(receipt.permittedRepairFields, label).toEqual(
            expected === 'revise' ? ['authored-projection'] : []
          );
          counts[receipt.verdict]++;
        }
      }
    }
    expect(counts).toEqual({ pass: 1, revise: 63, reject: 6497 });
  }, 60000);
});

describe('IndependentValueReviewer × Core createStrictG2ReceiptV1 — 独立性身份坐标（C05 Core 侧现状）', () => {
  it('同格式坐标全等时 Core 守卫有效：producer.identity === reviewer.identity → STRICT_G2_REVIEWER_NOT_INDEPENDENT', async () => {
    vi.spyOn(Logger.getInstance(), 'warn').mockImplementation(() => Logger.getInstance());
    const decision = await review(rawReview());
    const passing = encodeAsHostG2(decision);
    const message = thrownMessage(() =>
      createStrictG2ReceiptV1({
        ...passing,
        g1Receipt,
        admissionReceipt,
        producer: { ...passing.producer, identity: passing.reviewer.identity },
      })
    );
    expect(message).toBe('STRICT_G2_REVIEWER_NOT_INDEPENDENT');
  });

  it('宿主格式下同模型自评：Agent 只发不可比诊断（verdict 不变），Core 的 identity 全等检查同样放行并产出 pass 回执（现状）', async () => {
    const warnLog = vi
      .spyOn(Logger.getInstance(), 'warn')
      .mockImplementation(() => Logger.getInstance());
    // producerModelHash 取 reviewer 坐标自身的 sha256：语义上就是同一模型，但 `producer/sha256:…`
    // 与 `reviewer/independent/review` 两种坐标在 Agent 与 Core 的字符串全等里都恒不相等。
    const producerModelHash = `sha256:${sha256('reviewer/independent')}`;
    const decision = await review(rawReview(), {
      producerIdentity: `producer/${producerModelHash}`,
    });
    expect(decision.verdict).toBe('pass');
    const diagnostics = (warnLog.mock.calls as readonly (readonly unknown[])[])
      .filter((call) => call[0] === UNCOMPARABLE_LOG_MESSAGE)
      .map((call) => call[1] as Record<string, unknown>);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      reasonCode: 'reviewer-independence-uncomparable',
      coordinateIssue: 'model-hash-coordinate',
      verdictEffect: 'none',
    });
    // 现状断言（待跨仓结构化身份与共用规范化函数落地后改为期望 STRICT_G2_REVIEWER_NOT_INDEPENDENT）。
    const g2 = encodeAsHostG2(decision, producerModelHash);
    expect(g2.verdict).toBe('pass');
    expect(g2.producer.identity).not.toBe(g2.reviewer.identity);
  });
});
