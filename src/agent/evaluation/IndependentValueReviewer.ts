import { createHash } from 'node:crypto';
import Logger from '@alembic/core/logging';
import {
  assertStrictModelIndependenceV1,
  assertStrictModelInvocationV1,
  canonicalModelProviderV1,
  compareStrictModelsV1,
  createStrictModelIndependenceV1,
  normalizeStrictModelRouteV1,
  resolveStrictG2ReviewV1,
  STRICT_G2_INDEPENDENT_RULE_V3,
  type StrictG2AxisResultV1,
  type StrictG2NoveltyDecisionV1,
  type StrictModelIndependenceV1,
  type StrictModelInvocationV1,
  type StrictModelRouteV1,
} from '@alembic/core/production';
import { observeSafely } from '#shared/observers.js';
import type { FullAuthoredProjectionV1 } from '../production/StrictProductionPipeline.js';
import {
  canonicalizeStrictEvidenceProjection,
  type StrictEvidenceProjectionErrorCodesV1,
} from '../production/strict/lineage.js';
import { hashCanonical } from '../production/strict/primitives.js';

export type { JudgeCalibrationRecordV1 } from './MiningJudge.js';
export { computeJudgeCalibration } from './MiningJudge.js';

// 与 gateEvaluators 相同的惰性 logger：Core logger 单例在首次拒绝时才物化，模块导入无副作用。
const logger = () => Logger.getInstance();

/** 拒绝诊断统一消息；测试与宿主日志过滤都以这条消息定位独立评审的拒绝事件。 */
const REJECT_LOG_MESSAGE = '[IndependentValueReviewer] independent review rejected';

export interface FrozenEvidenceEntryV1 {
  readonly evidenceEntryId: string;
  readonly relativePath: string;
  readonly blobHash: string;
  /**
   * `content` 的 SHA-256 摘要，格式为裸 64 位小写 hex，不带 `sha256:` 前缀。
   *
   * 注意与 Core EvidenceEntry 台账的 `sha256:<hex>` 格式不同：从台账转入时调用方必须先剥掉
   * 前缀（宿主 StrictAnalysisRuntime 现行做法）。输入契约不放宽（L7-P27/C40 用户决定）：带
   * `sha256:` 前缀（大小写不敏感）的值由 createFrozenEvidenceProjection 按
   * STRICT_REVIEW_EVIDENCE_CONTENT_HASH_FORMAT_INVALID 拒绝，而不是误报 CONTENT_HASH_MISMATCH；
   * 裸 hex 与内容不一致仍报 STRICT_REVIEW_EVIDENCE_CONTENT_HASH_MISMATCH。
   */
  readonly contentHash: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly content: string;
}

export interface FrozenEvidenceProjectionV1 {
  readonly schemaVersion: 1;
  readonly sourceRevisionVectorHash: string;
  readonly entries: readonly FrozenEvidenceEntryV1[];
  readonly projectionHash: string;
}

export interface ReviewerIdentityV1 {
  readonly provider: string;
  readonly model: string;
  readonly method: string;
}

export interface IndependentReviewAxisV1 {
  readonly axis:
    | 'entailment'
    | 'contradiction-free'
    | 'project-specificity'
    | 'actionability'
    | 'scope-correctness'
    | 'retrieval-fitness';
  readonly verdict: 'pass' | 'narrow' | 'fail';
  readonly score: 0 | 1 | 2;
  readonly reasonCode: string;
  readonly evidenceEntryIds: readonly string[];
}

export interface IndependentReviewDecisionV1 {
  readonly schemaVersion: 1;
  readonly verdict: 'pass' | 'narrow' | 'reject';
  readonly reasonCode: string;
  readonly reviewerIdentity: ReviewerIdentityV1;
  readonly admissionReceiptId: string;
  readonly calibrationReceiptHash: string;
  readonly sourceRevisionVectorHash: string;
  /**
   * 模型评审后的六轴裁决。整体拒绝（repair limit、source drift、reviewer 不独立、authored
   * 证据缺失、输出/citation/rubric 无效）固定为空数组且 citedLines 为空：这些拒绝没有发生过逐轴
   * 评分，不伪造六轴 fail/0。Core createStrictG2ReceiptV1 要求恰好六行，宿主遇 verdict=reject 且
   * axes 为空时必须在构造 G2 之前直接终结并带上 reasonCode（P20 方案 A）；契约由
   * test/independent-value-reviewer-core-g2-contract.test.ts 记录。
   */
  readonly axes: readonly IndependentReviewAxisV1[];
  readonly noveltyDecision: 'novel-project-specific' | 'known-general' | 'not-novel';
  readonly duplicateDecision: 'no-match' | 'merge' | 'duplicate';
  readonly citedLines: readonly string[];
  /** 历史决策不带这些字段，仍可核对旧摘要，但不能作为新的严格放行证据。 */
  readonly reviewMode?: 'advisory' | 'independent';
  readonly modelEvidence?: StrictModelIndependenceV1;
  readonly decisionHash: string;
}

export interface IndependentValueReviewerOptionsV1 {
  readonly identity: ReviewerIdentityV1;
  /** 仅显式选择 advisory 才允许无第二模型的自查，结果不能进入严格 G2。 */
  readonly mode?: 'advisory' | 'independent';
  readonly reviewerRoute?: StrictModelRouteV1;
  readonly chat: (
    prompt: string
  ) => Promise<string | { readonly reply: string; readonly invocation: StrictModelInvocationV1 }>;
}

export interface IndependentValueReviewInputV1 {
  readonly authored: FullAuthoredProjectionV1;
  readonly evidence: FrozenEvidenceProjectionV1;
  readonly expectedSourceRevisionVectorHash: string;
  readonly producerIdentity: string;
  readonly producerInvocation?: StrictModelInvocationV1;
  readonly admissionReceiptId: string;
  readonly calibrationReceiptHash: string;
  readonly repairAttempt: number;
}

const REQUIRED_AXES: readonly IndependentReviewAxisV1['axis'][] = [
  'actionability',
  'contradiction-free',
  'entailment',
  'project-specificity',
  'retrieval-fitness',
  'scope-correctness',
];

const AXIS_VERDICTS: readonly IndependentReviewAxisV1['verdict'][] = ['pass', 'narrow', 'fail'];
const AXIS_SCORES: readonly IndependentReviewAxisV1['score'][] = [0, 1, 2];

/**
 * 轴 verdict 与 score 的唯一合法配对：pass↔2、narrow↔1、fail↔0。
 * 该规则与 Core `strictG2ScoreMatchesVerdict`（pass↔2、revise↔1、fail↔0，宿主把 narrow
 * 映射为 revise）一致；不配对的轴若进入 decision，宿主构造 G2 回执时会抛
 * STRICT_G2_AXIS_SET_INVALID 并中止整批运行。因此解析阶段不再对不配对的轴做任何兜底
 * 推断（例如不再把 score=1 当作 narrow），整份输出按 review-output-invalid 拒绝。
 */
const AXIS_SCORE_BY_VERDICT: Readonly<
  Record<IndependentReviewAxisV1['verdict'], IndependentReviewAxisV1['score']>
> = { pass: 2, narrow: 1, fail: 0 };

/**
 * 评审侧冻结证据投影的既有错误码。规范化本身由 strict lineage 的
 * canonicalizeStrictEvidenceProjection 单源实现，这里只保留评审侧的错误码口径。
 */
const REVIEW_EVIDENCE_PROJECTION_CODES: StrictEvidenceProjectionErrorCodesV1 = {
  fieldRequiredPrefix: 'STRICT_REVIEW_',
  rangeInvalid: 'STRICT_REVIEW_EVIDENCE_RANGE_INVALID',
  contentHashMismatch: 'STRICT_REVIEW_EVIDENCE_CONTENT_HASH_MISMATCH',
  rangeContentMismatch: 'STRICT_REVIEW_EVIDENCE_RANGE_CONTENT_MISMATCH',
  idDuplicate: 'STRICT_REVIEW_EVIDENCE_ID_DUPLICATE',
};

/** contentHash 带 Core 台账前缀时的专用错误码（C40）；与内容不一致的 MISMATCH 码区分。 */
const CONTENT_HASH_FORMAT_INVALID_CODE = 'STRICT_REVIEW_EVIDENCE_CONTENT_HASH_FORMAT_INVALID';

/** 格式拒绝的诊断消息，宿主日志过滤以此定位“台账格式哈希未剥前缀”的调用方。 */
const CONTENT_HASH_FORMAT_LOG_MESSAGE =
  '[IndependentValueReviewer] frozen evidence contentHash format invalid';

/** Core EvidenceEntry 台账的算法前缀；大小写不敏感，只识别 sha256 这一种台账格式。 */
const LEDGER_CONTENT_HASH_PREFIX_PATTERN = /^sha256:/iu;

/**
 * 在规范化之前识别 Core 台账格式（`sha256:<hex>`）的 contentHash 并按专用码拒绝。
 *
 * 不放宽输入（不在此剥前缀归一）：冻结投影的 projectionHash 由逐字节的条目参与计算，归一会
 * 让“同一证据两种写法”进入同一回执，属于公开输入契约变化，用户已决定不做。这里只把原本
 * 会被误报为 CONTENT_HASH_MISMATCH 的输入改成可定位的格式错误；裸 hex 的全部既有行为不变。
 *
 * 优先级：本检查在逐条规范化之前对全部条目执行，所以同一输入若还有别的缺陷（行范围非法等），
 * 先报格式错误。缺 evidenceEntryId 或 contentHash 不是字符串的条目跳过本检查，仍由规范化步骤
 * 按既有 *_REQUIRED 码拒绝，避免格式错误信息里出现无法定位的条目。
 */
function assertBareContentHashFormat(entries: readonly FrozenEvidenceEntryV1[]): void {
  for (const entry of entries) {
    if (
      typeof entry.contentHash !== 'string' ||
      typeof entry.evidenceEntryId !== 'string' ||
      entry.evidenceEntryId.trim().length === 0
    ) {
      continue;
    }
    const prefix = LEDGER_CONTENT_HASH_PREFIX_PATTERN.exec(entry.contentHash)?.[0];
    if (!prefix) {
      continue;
    }
    observeSafely(
      () =>
        logger().warn(CONTENT_HASH_FORMAT_LOG_MESSAGE, {
          reasonCode: CONTENT_HASH_FORMAT_INVALID_CODE,
          evidenceEntryId: entry.evidenceEntryId,
          relativePath: entry.relativePath,
          observedPrefix: prefix,
          expectedFormat: 'bare-64-lowercase-hex',
          resolution: 'reject',
        }),
      () => undefined
    );
    fail(
      CONTENT_HASH_FORMAT_INVALID_CODE,
      `${entry.evidenceEntryId} contentHash must be bare 64-char lowercase hex without the "${prefix}" prefix`
    );
  }
}

export function createFrozenEvidenceProjection(input: {
  readonly sourceRevisionVectorHash: string;
  readonly entries: readonly Omit<FrozenEvidenceEntryV1, never>[];
}): FrozenEvidenceProjectionV1 {
  requireText(input.sourceRevisionVectorHash, 'STRICT_REVIEW_SOURCE_VECTOR_REQUIRED');
  // 评审侧拒绝空投影；lineage 复核侧目前接受空投影，口径差异是登记的开放问题，不在此统一。
  if (input.entries.length === 0) {
    fail('STRICT_REVIEW_EVIDENCE_REQUIRED');
  }
  assertBareContentHashFormat(input.entries);
  // 规范化、en 固定排序与哈希和 Producer lineage 复核共用同一实现，保证这里冻结的
  // projectionHash 在 createStrictProducerLineageReceiptV1 中逐字节复核通过。
  const { semantic, projectionHash } = canonicalizeStrictEvidenceProjection(
    input,
    REVIEW_EVIDENCE_PROJECTION_CODES
  );
  return freeze({ ...semantic, projectionHash });
}

/**
 * Reviewer 只看完整 authoring projection 与冻结证据，不接收 Producer 轨迹、提示、
 * 隐藏推理或实时文件，避免同源上下文污染独立裁决。
 */
export function buildIndependentReviewPrompt(input: {
  readonly authored: FullAuthoredProjectionV1;
  readonly evidence: FrozenEvidenceProjectionV1;
  readonly advisory?: boolean;
}): string {
  const authored = JSON.stringify(input.authored, null, 2);
  const evidence = input.evidence.entries
    .map(
      (entry) =>
        `--- ${entry.evidenceEntryId} ${entry.relativePath}:${entry.startLine}-${entry.endLine} ` +
        `blob=${entry.blobHash} content=${entry.contentHash} ---\n${entry.content}`
    )
    .join('\n\n');
  return [
    input.advisory
      ? 'You are providing an advisory review only. This assessment cannot authorize publication.'
      : 'You are the independent production value reviewer.',
    'Use only the immutable evidence projection below. Refute first and fail closed on uncertainty.',
    'Review the COMPLETE authored projection: title, kind, doClause, dontClause, markdown, usageGuide, retrievalProfile, negativeIntent, scope, and evidenceEntryIds.',
    `Return JSON with exactly six axes (${REQUIRED_AXES.join(', ')}). Each axis has axis, verdict(pass|narrow|fail), score(0|1|2), reasonCode, evidenceEntryIds.`,
    'verdict and score must pair exactly: pass=2, narrow=1, fail=0. Any other pairing invalidates the whole review.',
    'Also return noveltyDecision(novel-project-specific|known-general|not-novel), duplicateDecision(no-match|merge|duplicate), and citedLines(path:line or path:start-end).',
    '',
    '=== COMPLETE AUTHORED PROJECTION ===',
    authored,
    '',
    `=== FROZEN EVIDENCE sourceRevisionVectorHash=${input.evidence.sourceRevisionVectorHash} projectionHash=${input.evidence.projectionHash} ===`,
    evidence,
  ].join('\n');
}

// 只做词汇转换。不可修复条件、收窄优先级和修复额度统一由 Core 决定。
const G2_AXES: Record<IndependentReviewAxisV1['axis'], StrictG2AxisResultV1['axis']> = {
  entailment: 'entailment',
  'contradiction-free': 'contradiction-free',
  'project-specificity': 'project-specificity-nontriviality',
  actionability: 'actionability',
  'scope-correctness': 'scope-generalization-correctness',
  'retrieval-fitness': 'retrieval-negative-intent-fitness',
};

function resolveReview(
  axes: readonly IndependentReviewAxisV1[],
  review: Pick<IndependentReviewDecisionV1, 'noveltyDecision' | 'duplicateDecision'>,
  repairAttempt: number
) {
  const novelty: StrictG2NoveltyDecisionV1['decision'] =
    review.noveltyDecision === 'novel-project-specific'
      ? 'novel-project-specific'
      : review.noveltyDecision === 'known-general'
        ? 'generic'
        : 'already-covered';
  const rows: StrictG2AxisResultV1[] = axes.map((row) => ({
    axis: G2_AXES[row.axis],
    axisVerdict: row.verdict === 'narrow' ? 'revise' : row.verdict,
    score: row.score,
    reasonCode: row.reasonCode,
    evidenceRefs: row.evidenceEntryIds,
    repairable: row.verdict === 'narrow',
  }));
  const resolution = resolveStrictG2ReviewV1({
    axisVerdicts: rows.map((row) => row.axisVerdict),
    novelty,
    reviewerDuplicate: review.duplicateDecision,
    repairAttempt,
  });
  const verdict = resolution.verdict === 'revise' ? 'narrow' : resolution.verdict;
  const reasonCode =
    resolution.reason === 'repair-limit'
      ? 'independent-repair-exhausted'
      : verdict === 'pass'
        ? 'all-value-axes-pass'
        : `independent-${verdict}`;
  return { rows, novelty, resolution, verdict, reasonCode } as const;
}

export class IndependentValueReviewer {
  readonly #identity: ReviewerIdentityV1;
  readonly #mode: 'advisory' | 'independent';
  readonly #route?: StrictModelRouteV1;
  readonly #chat: IndependentValueReviewerOptionsV1['chat'];

  constructor(options: IndependentValueReviewerOptionsV1) {
    validateIdentity(options.identity);
    this.#identity = freeze({ ...options.identity });
    this.#chat = options.chat;
    this.#mode = options.mode === 'advisory' ? 'advisory' : 'independent';
    this.#route = options.reviewerRoute
      ? normalizeStrictModelRouteV1(options.reviewerRoute)
      : undefined;
  }

  /** 仅为已完成的旧批次复验原摘要。此入口不产生 G2 字段或写入权限。 */
  static assertHistoricalDecision(
    decision: IndependentReviewDecisionV1,
    repairAttempt: number
  ): void {
    const { decisionHash, ...semantic } = decision;
    if (
      decision.schemaVersion !== 1 ||
      decision.modelEvidence !== undefined ||
      decision.reviewMode !== undefined ||
      decisionHash !== hashCanonical(semantic) ||
      !Number.isSafeInteger(repairAttempt) ||
      repairAttempt < 0
    ) {
      throw new Error('STRICT_REVIEW_DECISION_BINDING_INVALID');
    }
    if (decision.axes.length === 0) {
      if (
        decision.verdict !== 'reject' ||
        decision.citedLines.length !== 0 ||
        decision.duplicateDecision !== 'no-match' ||
        decision.noveltyDecision !== 'not-novel'
      ) {
        throw new Error('STRICT_REVIEW_EMPTY_AXES_INVALID');
      }
      return;
    }
    const resolved = resolveReview(decision.axes, decision, repairAttempt);
    if (resolved.verdict !== decision.verdict || resolved.reasonCode !== decision.reasonCode) {
      throw new Error('STRICT_REVIEW_DECISION_VERDICT_MISMATCH');
    }
  }

  /**
   * 宿主签发和恢复走同一投影。只提供评审侧证据，准入查重与候选指纹由持有真实回执的宿主绑定。
   * 无评分的整体拒绝单独返回，禁止为了凑齐六轴生成虚构的评分。
   */
  static projectG2Review(decision: IndependentReviewDecisionV1, repairAttempt: number) {
    const { decisionHash, ...semantic } = decision;
    if (
      decision.schemaVersion !== 1 ||
      hashCanonical(semantic) !== decisionHash ||
      !Number.isSafeInteger(repairAttempt) ||
      repairAttempt < 0
    ) {
      throw new Error('STRICT_REVIEW_DECISION_BINDING_INVALID');
    }
    if (decision.reviewMode === 'advisory') {
      throw new Error('STRICT_REVIEW_ADVISORY_NOT_AUTHORITY');
    }
    if (decision.axes.length === 0) {
      if (
        decision.verdict !== 'reject' ||
        decision.citedLines.length !== 0 ||
        decision.noveltyDecision !== 'not-novel' ||
        decision.duplicateDecision !== 'no-match'
      ) {
        throw new Error('STRICT_REVIEW_EMPTY_AXES_INVALID');
      }
      return { kind: 'unscored', reasonCode: decision.reasonCode, decisionHash } as const;
    }
    const proof = decision.modelEvidence;
    if (decision.reviewMode !== 'independent' || !proof) {
      throw new Error('STRICT_REVIEW_MODEL_EVIDENCE_REQUIRED');
    }
    assertStrictModelIndependenceV1(proof);
    if (
      proof.admissionId !== decision.admissionReceiptId ||
      proof.reviewer.route.providerId !==
        canonicalModelProviderV1(decision.reviewerIdentity.provider) ||
      proof.reviewer.route.modelId !== decision.reviewerIdentity.model
    ) {
      throw new Error('STRICT_REVIEW_MODEL_BINDING_INVALID');
    }
    const result = resolveReview(decision.axes, decision, repairAttempt);
    if (decision.verdict !== result.verdict || decision.reasonCode !== result.reasonCode) {
      throw new Error('STRICT_REVIEW_DECISION_VERDICT_MISMATCH');
    }
    return {
      kind: 'scored',
      fields: {
        ruleVersion: STRICT_G2_INDEPENDENT_RULE_V3,
        rows: result.rows,
        novelty: {
          decision: result.novelty,
          reasonCode: decision.reasonCode,
          evidenceRefs: result.rows.flatMap((row) => row.evidenceRefs),
        },
        independentReview: {
          schemaVersion: 1,
          modelEvidence: proof,
          decisionHash,
          duplicateDecision: decision.duplicateDecision,
          verdict: result.resolution.verdict,
        },
        repairAttempt,
        permittedRepairFields: result.resolution.permittedRepairFields,
      },
    } as const;
  }

  async review(input: IndependentValueReviewInputV1): Promise<IndependentReviewDecisionV1> {
    requireText(input.admissionReceiptId, 'STRICT_REVIEW_ADMISSION_REQUIRED');
    requireText(input.calibrationReceiptHash, 'STRICT_REVIEW_CALIBRATION_REQUIRED');
    if (!Number.isSafeInteger(input.repairAttempt) || input.repairAttempt < 0) {
      fail('STRICT_REVIEW_REPAIR_ATTEMPT_INVALID');
    }
    if (input.repairAttempt > 2) {
      return this.#reject(input, 'semantic-repair-limit', { repairAttemptLimit: 2 });
    }
    if (input.expectedSourceRevisionVectorHash !== input.evidence.sourceRevisionVectorHash) {
      return this.#reject(input, 'source-drift', {
        expectedSourceRevisionVectorHash: input.expectedSourceRevisionVectorHash,
        evidenceSourceRevisionVectorHash: input.evidence.sourceRevisionVectorHash,
      });
    }
    // 旧式字符串只能提供否决线索，绝不据“不相等”推断独立。调用前校验生产回执与授权路由。
    const producer = input.producerInvocation;
    const route = this.#route;
    if (this.#mode === 'independent') {
      if (input.producerIdentity === `${this.#identity.provider}/${this.#identity.model}`) {
        return this.#reject(input, 'reviewer-not-independent', {
          producerIdentity: input.producerIdentity,
        });
      }
      if (!producer || !route) {
        return this.#reject(input, 'reviewer-independence-uncomparable', {
          stage: 'preflight',
          missingProducer: !producer,
          missingReviewer: !route,
        });
      }
      try {
        assertStrictModelInvocationV1(producer);
      } catch (err: unknown) {
        return this.#reject(input, 'reviewer-independence-uncomparable', {
          stage: 'producer-proof',
          error: err instanceof Error ? err.name : 'invalid',
        });
      }
      if (
        producer.role !== 'producer' ||
        input.producerIdentity !== `producer/${producer.route.artifactHash}` ||
        route.providerId !== canonicalModelProviderV1(this.#identity.provider) ||
        route.modelId !== this.#identity.model
      ) {
        return this.#reject(input, 'reviewer-model-binding-mismatch', { stage: 'preflight' });
      }
      const comparison = compareStrictModelsV1(producer.route, route);
      if (comparison !== 'different') {
        return this.#reject(
          input,
          comparison === 'same' ? 'reviewer-not-independent' : 'reviewer-independence-uncomparable',
          { stage: 'preflight', comparison }
        );
      }
    }
    const authoredEvidenceIds = new Set(input.authored.evidenceEntryIds);
    const suppliedEvidenceIds = new Set(
      input.evidence.entries.map((entry) => entry.evidenceEntryId)
    );
    const missingAuthoredEvidenceIds = [...authoredEvidenceIds].filter(
      (entryId) => !suppliedEvidenceIds.has(entryId)
    );
    if (authoredEvidenceIds.size === 0 || missingAuthoredEvidenceIds.length > 0) {
      return this.#reject(input, 'authored-evidence-missing', {
        authoredEvidenceCount: authoredEvidenceIds.size,
        missingAuthoredEvidenceIds,
      });
    }

    const prompt = buildIndependentReviewPrompt({
      authored: input.authored,
      evidence: input.evidence,
      advisory: this.#mode === 'advisory',
    });
    const response = await this.#chat(prompt);
    if (typeof response !== 'string' && (!response || typeof response.reply !== 'string')) {
      return this.#reject(input, 'review-output-invalid', { stage: 'response-envelope' });
    }
    const raw = typeof response === 'string' ? response : response.reply;
    let modelEvidence: StrictModelIndependenceV1 | undefined;
    if (this.#mode === 'independent') {
      if (!producer || !route || typeof response === 'string' || !response.invocation) {
        return this.#reject(input, 'reviewer-independence-uncomparable', { stage: 'response' });
      }
      const actual = response.invocation;
      try {
        modelEvidence = createStrictModelIndependenceV1({
          producer,
          reviewer: actual,
          admissionId: input.admissionReceiptId,
        });
        if (
          hashCanonical(actual.route) !== hashCanonical(route) ||
          actual.promptHash !== `sha256:${sha256(prompt)}` ||
          actual.outputHash !== `sha256:${sha256(raw)}`
        ) {
          return this.#reject(input, 'reviewer-model-binding-mismatch', { stage: 'response' });
        }
      } catch (err: unknown) {
        return this.#reject(input, 'reviewer-model-binding-mismatch', {
          stage: 'response-proof',
          error: err instanceof Error ? err.name : 'invalid',
        });
      }
    }
    // chat 之后的拒绝都带 raw 的 sha256 与长度：能把拒绝对应回宿主侧保存的原始输出，
    // 又不把可能含证据原文的模型输出写进日志。
    const rawDigest = describeRawOutput(raw);
    const parsed = parseReview(raw);
    if (!parsed.ok) {
      return this.#reject(input, 'review-output-invalid', {
        ...rawDigest,
        parseFailure: parsed.reason,
        parseFailureDetail: parsed.detail ?? null,
        failedAxis: parsed.axis ?? null,
      });
    }
    const invalidCitations = findInvalidReviewCitations(
      parsed.review.citedLines,
      input.evidence.entries
    );
    if (parsed.review.citedLines.length === 0 || invalidCitations.length > 0) {
      return this.#reject(input, 'review-citation-invalid', {
        ...rawDigest,
        citedLineCount: parsed.review.citedLines.length,
        invalidCitations,
      });
    }
    const axesByName = new Map(parsed.review.axes.map((axis) => [axis.axis, axis]));
    const axes = REQUIRED_AXES.map((axis) => axesByName.get(axis)).filter(
      (axis): axis is IndependentReviewAxisV1 => Boolean(axis)
    );
    // parseReview 已保证轴名合法且不重复，所以“轴数不足六个”等价于“缺少某些必需轴”。
    const missingAxes = REQUIRED_AXES.filter((axis) => !axesByName.has(axis));
    const unknownEvidenceEntryIds = axes.flatMap((axis) =>
      axis.evidenceEntryIds
        .filter((entryId) => !suppliedEvidenceIds.has(entryId))
        .map((entryId) => `${axis.axis}:${entryId}`)
    );
    if (missingAxes.length > 0 || unknownEvidenceEntryIds.length > 0) {
      return this.#reject(input, 'review-rubric-incomplete', {
        ...rawDigest,
        missingAxes,
        unknownEvidenceEntryIds,
      });
    }
    const { verdict, reasonCode, resolution } = resolveReview(
      axes,
      parsed.review,
      input.repairAttempt
    );
    if (verdict !== 'pass') {
      observeSafely(
        () =>
          logger().info('[IndependentValueReviewer] G2 review did not pass', {
            verdict,
            reason: resolution.reason,
            repairAttempt: input.repairAttempt,
            novelty: parsed.review.noveltyDecision,
            duplicate: parsed.review.duplicateDecision,
            permittedRepairFields: resolution.permittedRepairFields,
          }),
        () => undefined
      );
    }
    return this.#decision(input, {
      verdict,
      reasonCode,
      axes,
      noveltyDecision: parsed.review.noveltyDecision,
      duplicateDecision: parsed.review.duplicateDecision,
      citedLines: parsed.review.citedLines,
      reviewMode: this.#mode,
      ...(modelEvidence ? { modelEvidence } : {}),
    });
  }

  /**
   * 整体拒绝的唯一出口。拒绝分类、admissionReceiptId、repairAttempt 与各分支的定位
   * 信息（缺失轴、越界证据引用、越界 citation、raw 摘要等）只进入 Core Logger，
   * 不写入 decision：decision 的字段集合与 decisionHash 与此前逐字节一致，宿主回放与
   * 历史回执不受影响。日志观察者自身失败只做吞咽（observeSafely），不改变拒绝裁决。
   */
  #reject(
    input: IndependentValueReviewInputV1,
    reasonCode: string,
    diagnostics: Record<string, unknown> = {}
  ): IndependentReviewDecisionV1 {
    observeSafely(
      () =>
        logger().warn(REJECT_LOG_MESSAGE, {
          reasonCode,
          admissionReceiptId: input.admissionReceiptId,
          repairAttempt: input.repairAttempt,
          reviewerIdentity: `${this.#identity.provider}/${this.#identity.model}`,
          sourceRevisionVectorHash: input.evidence.sourceRevisionVectorHash,
          ...diagnostics,
        }),
      () => undefined
    );
    return this.#decision(input, {
      verdict: 'reject',
      reasonCode,
      axes: [],
      noveltyDecision: 'not-novel',
      duplicateDecision: 'no-match',
      citedLines: [],
    });
  }

  #decision(
    input: IndependentValueReviewInputV1,
    result: Pick<
      IndependentReviewDecisionV1,
      | 'verdict'
      | 'reasonCode'
      | 'axes'
      | 'noveltyDecision'
      | 'duplicateDecision'
      | 'citedLines'
      | 'reviewMode'
      | 'modelEvidence'
    >
  ): IndependentReviewDecisionV1 {
    const semantic = {
      schemaVersion: 1 as const,
      ...result,
      reviewerIdentity: this.#identity,
      admissionReceiptId: input.admissionReceiptId,
      calibrationReceiptHash: input.calibrationReceiptHash,
      sourceRevisionVectorHash: input.evidence.sourceRevisionVectorHash,
    };
    // decisionHash 是裸 64 位 hex，直接取仓内唯一的规范哈希（primitives.hashCanonical）。原先这里有
    // 一份私有副本，W1-10 按事项⑥（只收敛副本、不改排序）收敛；逐字节等价由
    // test/strict-canonical-golden.test.ts 钉住，宿主回放与历史回执不受影响。
    return freeze({ ...semantic, decisionHash: hashCanonical(semantic) });
  }
}

interface ParsedReviewV1 {
  readonly axes: readonly IndependentReviewAxisV1[];
  readonly noveltyDecision: IndependentReviewDecisionV1['noveltyDecision'];
  readonly duplicateDecision: IndependentReviewDecisionV1['duplicateDecision'];
  readonly citedLines: readonly string[];
}

/**
 * parseReview 的结果：成功带归一化后的评审；失败带可定位的原因码（以及失败轴名、解析器
 * 细节）。原因只用于诊断日志，调用方对所有失败一律返回 review-output-invalid，
 * 失败形态与此前返回 null 时完全一致。
 */
type ParseReviewOutcomeV1 =
  | { readonly ok: true; readonly review: ParsedReviewV1 }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly axis?: string;
      readonly detail?: string;
    };

function parseReview(text: string): ParseReviewOutcomeV1 {
  const match = typeof text === 'string' ? text.match(/\{[\s\S]*\}/u) : null;
  if (!match) {
    return invalidReview('json-object-missing');
  }
  try {
    const value = readRecord(JSON.parse(match[0]));
    if (!Array.isArray(value.axes)) {
      return invalidReview('axes-not-array');
    }
    const axes: IndependentReviewAxisV1[] = [];
    for (const [index, raw] of value.axes.entries()) {
      const axis = readRecord(raw);
      // 轴名非法时用位置号代替轴名定位，避免把模型随意生成的字符串原样写进日志。
      if (!isAxisName(axis.axis)) {
        return invalidReview('axis-name-invalid', `#${index}`);
      }
      const axisName = axis.axis;
      if (!isAxisVerdict(axis.verdict)) {
        return invalidReview('axis-verdict-invalid', axisName);
      }
      if (!isAxisScore(axis.score)) {
        return invalidReview('axis-score-invalid', axisName);
      }
      // 配对校验：见 AXIS_SCORE_BY_VERDICT。不配对不做兜底推断，整份输出作废。
      if (AXIS_SCORE_BY_VERDICT[axis.verdict] !== axis.score) {
        return invalidReview('axis-verdict-score-unpaired', axisName);
      }
      if (typeof axis.reasonCode !== 'string' || !axis.reasonCode.trim()) {
        return invalidReview('axis-reason-code-invalid', axisName);
      }
      if (!isTextArray(axis.evidenceEntryIds) || axis.evidenceEntryIds.length === 0) {
        return invalidReview('axis-evidence-entry-ids-invalid', axisName);
      }
      axes.push({
        axis: axis.axis,
        verdict: axis.verdict,
        score: axis.score,
        reasonCode: axis.reasonCode,
        evidenceEntryIds: axis.evidenceEntryIds,
      });
    }
    if (new Set(axes.map((axis) => axis.axis)).size !== axes.length) {
      return invalidReview('axis-duplicate');
    }
    const noveltyDecision = value.noveltyDecision;
    const duplicateDecision = value.duplicateDecision;
    if (
      typeof noveltyDecision !== 'string' ||
      !['novel-project-specific', 'known-general', 'not-novel'].includes(noveltyDecision)
    ) {
      return invalidReview('novelty-decision-invalid');
    }
    if (
      typeof duplicateDecision !== 'string' ||
      !['no-match', 'merge', 'duplicate'].includes(duplicateDecision)
    ) {
      return invalidReview('duplicate-decision-invalid');
    }
    if (!isTextArray(value.citedLines)) {
      return invalidReview('cited-lines-invalid');
    }
    return {
      ok: true,
      review: {
        axes,
        noveltyDecision: noveltyDecision as ParsedReviewV1['noveltyDecision'],
        duplicateDecision: duplicateDecision as ParsedReviewV1['duplicateDecision'],
        citedLines: value.citedLines,
      },
    };
  } catch (err: unknown) {
    // try 块内只有 JSON.parse 会抛错；保留解析器的分类与位置信息供诊断，原文片段不进日志。
    return invalidReview('json-parse-error', undefined, describeParseError(err));
  }
}

function invalidReview(reason: string, axis?: string, detail?: string): ParseReviewOutcomeV1 {
  return { ok: false, reason, ...(axis ? { axis } : {}), ...(detail ? { detail } : {}) };
}

/**
 * V8 的 JSON SyntaxError 会把原始输入片段放在双引号里（`Unexpected token 'x', "..." is not
 * valid JSON`）。诊断只保留引号之前的错误类别与位置信息，不记录模型输出原文。
 */
function describeParseError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const quoteIndex = message.indexOf('"');
  const trimmed = (quoteIndex >= 0 ? message.slice(0, quoteIndex) : message).replace(
    /[,\s]+$/u,
    ''
  );
  return trimmed || (err instanceof Error ? err.name : 'unknown-parse-error');
}

/** raw 只以 sha256 与长度进入诊断；非字符串（违反 chat contract）时记录实际类型。 */
function describeRawOutput(raw: unknown): {
  readonly rawSha256: string | null;
  readonly rawLength: number | null;
  readonly rawType: string;
} {
  if (typeof raw !== 'string') {
    return { rawSha256: null, rawLength: null, rawType: typeof raw };
  }
  return { rawSha256: sha256(raw), rawLength: raw.length, rawType: 'string' };
}

/**
 * 返回越界或格式非法的 citation（原样字符串，供诊断定位）。空列表表示全部 citation 都落在
 * 冻结证据的 path:line 范围内；citedLines 本身为空的情况由调用方单独判定。
 */
function findInvalidReviewCitations(
  citations: readonly string[],
  evidence: readonly FrozenEvidenceEntryV1[]
): string[] {
  return citations.filter((citation) => {
    const match = /^(.+?):(\d+)(?:-(\d+))?$/u.exec(citation.trim());
    if (!match) {
      return true;
    }
    const [, relativePath, startRaw, endRaw] = match;
    const start = Number(startRaw);
    const end = endRaw ? Number(endRaw) : start;
    return !evidence.some(
      (entry) =>
        entry.relativePath === relativePath &&
        start >= entry.startLine &&
        end >= start &&
        end <= entry.endLine
    );
  });
}

function isAxisName(value: unknown): value is IndependentReviewAxisV1['axis'] {
  return typeof value === 'string' && (REQUIRED_AXES as readonly string[]).includes(value);
}

function isAxisVerdict(value: unknown): value is IndependentReviewAxisV1['verdict'] {
  return typeof value === 'string' && (AXIS_VERDICTS as readonly string[]).includes(value);
}

function isAxisScore(value: unknown): value is IndependentReviewAxisV1['score'] {
  return typeof value === 'number' && (AXIS_SCORES as readonly number[]).includes(value);
}

function validateIdentity(identity: ReviewerIdentityV1): void {
  requireText(identity.provider, 'STRICT_REVIEW_PROVIDER_REQUIRED');
  requireText(identity.model, 'STRICT_REVIEW_MODEL_REQUIRED');
  requireText(identity.method, 'STRICT_REVIEW_METHOD_REQUIRED');
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function requireText(value: unknown, code: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    fail(code);
  }
}

function fail(code: string, detail?: string): never {
  throw new Error(detail ? `${code}: ${detail}` : code);
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      freeze(child);
    }
  }
  return value;
}

/** 输出 schema 全量验证，不能过滤掉非法成员后把剩余数据升级为有效裁决。 */
function isTextArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string' && item.trim().length > 0)
  );
}
