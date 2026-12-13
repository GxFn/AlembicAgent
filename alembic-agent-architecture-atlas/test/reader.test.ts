import { describe, expect, it } from 'vitest';
import { buildIndex, chooseView, groupFor } from '../src/dependencies';
import {
  type AtlasDocument,
  type Inventory,
  parseRoute,
  renderMatches,
  scopedEvidence,
  searchCatalog,
} from '../src/model';

const inventory: Inventory = {
  files: [
    {
      path: 'src/a/index.ts',
      kind: 'source',
      sha256: '1',
      lines: 1,
      symbols: ['Run'],
      references: [],
      typeReferences: [],
      testCases: [],
    },
    {
      path: 'src/b/index.ts',
      kind: 'source',
      sha256: '2',
      lines: 1,
      symbols: ['Stop'],
      references: [],
      typeReferences: [],
      testCases: [],
    },
  ],
  edges: [
    {
      from: 'src/a/index.ts',
      to: 'src/b/index.ts',
      typeOnly: true,
      kind: 'import',
      specifier: '../b/index.js',
      line: 1,
    },
  ],
  externalEdges: [
    {
      from: 'src/a/index.ts',
      to: '@alembic/core',
      typeOnly: false,
      kind: 'import',
      specifier: '@alembic/core',
      line: 2,
    },
  ],
  unresolved: [],
  fingerprint: 'sample',
};
const index = buildIndex(inventory, []);
describe('读者状态保持证据边界', () => {
  it('decodes full-path routes, rejects malformed routes, and preserves duplicate basenames', () => {
    expect(parseRoute('#/files/src%2Fa%2Findex.ts')).toEqual({
      kind: 'files',
      id: 'src/a/index.ts',
    });
    expect(parseRoute('#/files/%zz').kind).toBe('missing');
    expect(parseRoute('#/unknown').kind).toBe('missing');
    expect(chooseView(index, { root: 'src/a/index.ts', mode: 'near' }).nodes).toEqual([
      'src/a/index.ts',
      'src/b/index.ts',
    ]);
  });
  it('direction, type bridges, external boundaries and explicit folding use raw import data', () => {
    expect(
      chooseView(index, { root: 'src/a/index.ts', mode: 'down', types: false }).edges,
    ).toHaveLength(0);
    expect(chooseView(index, { root: 'src/b/index.ts', mode: 'up' }).edges).toHaveLength(1);
    expect(
      chooseView(index, {
        root: 'src/a/index.ts',
        mode: 'down',
        external: true,
        folded: [groupFor('@alembic/core')],
      }),
    ).toMatchObject({
      hiddenNodes: 1,
      hiddenEdges: 1,
    });
    expect(
      chooseView(index, { root: 'src/b/index.ts', mode: 'down', external: true }).edges,
    ).toHaveLength(0);
  });
  it('missing, zero-sized, duplicate or stale renderer observations never become current pass', () => {
    const d = { id: 'sample#1', source: 'graph', digest: 'sha256:new', title: '图' };
    const receipt = {
      renderer: 'mermaid',
      rendererVersion: '1',
      checkedAt: '2026-10-22T00:00:00Z',
      results: [{ id: d.id, digest: d.digest, status: 'pass', width: 2, height: 3 }],
    };
    expect(renderMatches(receipt, d, '1')).toBe(true);
    expect(renderMatches(null, d, '1')).toBe(false);
    expect(renderMatches(receipt, d, '2')).toBe(false);
    expect(
      renderMatches({ ...receipt, results: [...receipt.results, ...receipt.results] }, d, '1'),
    ).toBe(false);
    expect(
      renderMatches({ ...receipt, results: [{ ...receipt.results[0], width: 0 }] }, d, '1'),
    ).toBe(false);
  });
  it('search finds symbols without collapsing same-name files and has an honest empty state', () => {
    expect(
      searchCatalog([] as AtlasDocument[], inventory.files, 'Run').files.map((f) => f.path),
    ).toEqual(['src/a/index.ts']);
    expect(searchCatalog([], inventory.files, 'index.ts').files).toHaveLength(2);
    expect(searchCatalog([], inventory.files, 'no-such-symbol').files).toHaveLength(0);
  });
});

it('scoped execution summaries keep stale current inputs and absent historical evidence visible', () => {
  const report = {
    schemaVersion: 1,
    checkedAt: '2026-10-22',
    groups: [
      {
        id: 'domain',
        file: 'test/domain.test.ts',
        status: 'pass',
        passed: 3,
        failed: 0,
        skipped: 20,
        inputFreshness: 'matched',
        cases: [],
      },
    ],
  } as const;
  const mutable = JSON.parse(JSON.stringify(report));
  const frozen = JSON.parse(JSON.stringify(report));
  expect(scopedEvidence(mutable, false)).toMatchObject({ passed: 3, tone: 'good' });
  mutable.groups[0].inputFreshness = 'stale';
  expect(scopedEvidence(mutable, false).tone).toBe('warning');
  expect(scopedEvidence(mutable, true).tone).toBe('warning');
  expect(scopedEvidence(frozen, true).tone).toBe('neutral');
  expect(scopedEvidence(null, true)).toMatchObject({ passed: 0, tone: 'neutral' });
});

it('preserves stable section and edge routes and returns search snippets with honest limits', () => {
  expect(parseRoute('#/doc/topic?section=scenario-a&edge=E-A-01')).toEqual({
    kind: 'doc',
    id: 'topic',
    section: 'scenario-a',
    edge: 'E-A-01',
  });
  expect(parseRoute('#/health')).toEqual({ kind: 'health', id: '' });
  const docs = Array.from(
    { length: 14 },
    (_, i) =>
      ({
        id: `d${i}`,
        metadata: { title: `Doc ${i}` },
        body: '## 恢复责任\n已确认回执；取消不能回滚。',
      }) as AtlasDocument,
  );
  const result = searchCatalog(docs, [], '取消');
  expect(result.totalDocuments).toBe(14);
  expect(result.documents).toHaveLength(12);
  expect(result.documents[0].snippet).toContain('取消');
  expect(result.documents[0].section).toMatch(/^s-/);
});

it('duplicate subheadings resolve under their own parent and diagnostic underscores survive snippets', async () => {
  const { readerSections } = await import('../src/sections');
  const body =
    '## 第一张图\n### 本图术语说明\n旧内容\n## 第二张图\n### 本图术语说明\nTOOL_HOST_EXECUTION_FAILED 表示需要按阶段检查。';
  const sections = readerSections(body);
  expect(sections[1].id).not.toBe(sections[3].id);
  const doc = { id: 'd', metadata: { title: 'runtime' }, body } as AtlasDocument;
  const found = searchCatalog([doc], [], 'TOOL_HOST_EXECUTION_FAILED').documents[0];
  expect(found.section).toBe(sections[3].id);
  expect(found.snippet).toContain('TOOL_HOST_EXECUTION_FAILED');
});

describe('分步阅读与情境对照', () => {
  it('keeps the two actors and an exact edge, including self replies', async () => {
    const { sequenceSteps } = await import('../src/guide');
    const diagram =
      'sequenceDiagram\n participant a as 请求方\n participant b as 接收方\n a->>b: E-S-01 提问\n b-->>b: E-S-02 保存';
    expect(sequenceSteps(diagram)).toEqual([
      { from: '请求方', to: '接收方', edge: 'E-S-01', action: '提问' },
      { from: '接收方', to: '接收方', edge: 'E-S-02', action: '保存' },
    ]);
    expect(sequenceSteps(diagram.replace('E-S-02', 'unknown'))).toEqual([]);
    expect(sequenceSteps(diagram.replace('a->>b', 'x->>b'))).toEqual([]);
  });
  it('never borrows an edge from a different page, snapshot or unsupported table', async () => {
    const { comparisons } = await import('../src/guide');
    const doc = {
      id: 'trial',
      path: 'maps/trial.md',
      metadata: { topic: '01' },
      body: '## 情境对照 · 能继续吗？\n\n| 条件 | 结果 | 解释 | 依据 |\n| --- | --- | --- | --- |\n| 允许 | 继续 | 已检查 | [E-U-01](trial.md#evidence-E-U-01) |\n| 拒绝 | 停止 | 未开始 | [E-U-02](trial.md#evidence-E-U-02) |',
      rows: [{ id: 'E-U-01' }, { id: 'E-U-02' }],
    } as AtlasDocument;
    expect(comparisons([doc])[0].choices).toHaveLength(2);
    expect(comparisons([{ ...doc, rows: doc.rows.slice(0, 1) }])).toEqual([]);
    expect(comparisons([{ ...doc, body: doc.body.replace('trial.md', 'alien.md') }])).toEqual([]);
    expect(comparisons([])).toEqual([]);
  });
  it('binds every walkthrough and decision to the current maps', async () => {
    const { readFileSync } = await import('node:fs');
    const { comparisons, sequenceSteps } = await import('../src/guide');
    const { atlasRoot, walk, documentParts, diagrams, evidenceRows } = await import(
      '../scripts/atlas-lib.mjs'
    );
    const data = {
      documents: walk(atlasRoot, 'maps')
        .filter((name: string) => name.endsWith('.md'))
        .map((path: string) => {
          const { body, metadata } = documentParts(readFileSync(path, 'utf8'));
          return {
            path,
            id: metadata.diagramId,
            body,
            metadata,
            diagrams: diagrams(body, metadata.diagramId),
            rows: evidenceRows(body),
          };
        }) as AtlasDocument[],
    };
    const cases = comparisons(data.documents);
    expect(cases).toHaveLength(23);
    // 原 13 个专题仍各自有入口，另有阅读指南中的调用编号对照。
    expect([...new Set(cases.map((item) => item.topic))].sort()).toEqual(
      Array.from({ length: 14 }, (_, i) => String(i).padStart(2, '0')),
    );
    expect(cases.flatMap((item) => item.choices)).toHaveLength(51);
    const steps = data.documents.flatMap((doc) =>
      doc.diagrams
        .filter((g) => g.source.startsWith('sequenceDiagram'))
        .flatMap((g) => {
          const steps = sequenceSteps(g.source);
          expect(steps.length).toBeGreaterThan(0);
          for (const step of steps) {
            expect(doc.rows.find((r) => r.id === step.edge)?.claim).toBeTruthy();
          }
          return steps;
        }),
    );
    expect(steps).toHaveLength(57);
  });
});

describe('读者能从问题追到结果', () => {
  it('keeps the evidence identity when the visible action loses its prefix', async () => {
    const { splitEdgeLabel, readScale } = await import('../src/guide');
    expect(splitEdgeLabel('E-T13-C1-02  开始执行')).toEqual({
      id: 'E-T13-C1-02',
      text: '开始执行',
    });
    expect(splitEdgeLabel('E-KFLOW-05 E-3@9-12')).toEqual({ id: 'E-KFLOW-05', text: 'E-3@9-12' });
    // Mermaid 将换行拆成多个 tspan 时，textContent 可能丢失编号后的空格。
    expect(splitEdgeLabel('E-T11-A-05发出生命周期通知', ['E-T11-A-05'])).toEqual({
      id: 'E-T11-A-05',
      text: '发出生命周期通知',
    });
    expect(splitEdgeLabel('E-T11-A-05发出生命周期通知', ['E-T11-A-01'])).toBeNull();
    expect(splitEdgeLabel('根据 E-3 继续')).toBeNull();
    expect(splitEdgeLabel('E-T13-R1-03')).toBeNull();
    expect(readScale(2600, 620)).toBeGreaterThanOrEqual(0.9);
    expect(readScale(400, 800)).toBeLessThanOrEqual(1.1);
  });

  it('answers the question in a connected diagram on each of the thirteen opening pages', async () => {
    const { readFileSync } = await import('node:fs');
    const { atlasRoot, walk, documentParts, diagrams, evidenceRows } = await import(
      '../scripts/atlas-lib.mjs'
    );
    const all = walk(atlasRoot, 'maps').filter((p: string) => p.endsWith('/overview.md'));
    expect(all.length).toBe(13);
    for (const path of all) {
      const { body, metadata } = documentParts(readFileSync(path, 'utf8'));
      const graph = diagrams(body, metadata.diagramId)[0].source as string;
      const names = [...graph.matchAll(/^\s+(\w+)\["/gmu)].map((v) => v[1]);
      const edges = [...graph.matchAll(/^\s+(\w+) -->\|"[^"]+"\| (\w+)/gmu)];
      const reachable = new Set([names[0]]);
      for (let i = 0; i < names.length; i++) {
        for (const [, from, to] of edges) {
          if (reachable.has(from) || reachable.has(to)) {
            reachable.add(from);
            reachable.add(to);
          }
        }
      }
      expect(names.length, path).toBeGreaterThan(2);
      expect(
        names.filter((n) => !reachable.has(n)),
        path,
      ).toEqual([]);
      expect(body.trimStart().split('\n')[0], path).toMatch(/？$/u);
      expect(body.indexOf('## 情境对照'), path).toBeLessThan(body.indexOf('```mermaid'));
      if (metadata.topic === '02') {
        expect(graph).toContain('协调器');
        expect(
          evidenceRows(body).some((r: { code: string }) => r.code.includes('AgentRunCoordinator')),
        ).toBe(true);
      }
    }
  });

  it('reads the real file fixture in three short diagrams, with no loss of numbered steps', async () => {
    const { readFileSync } = await import('node:fs');
    const { documentParts, diagrams } = await import('../scripts/atlas-lib.mjs');
    const { sequenceSteps } = await import('../src/guide');
    const { body } = documentParts(readFileSync('maps/13-end-to-end/complete-sequence.md', 'utf8'));
    const sequences = diagrams(body).map((g: { source: string }) => sequenceSteps(g.source));
    expect(sequences.map((steps: unknown[]) => steps.length)).toEqual([5, 6, 7]);
    expect(sequences.flat().map((st: { edge: string }) => st.edge)).toEqual(
      Array.from({ length: 18 }, (_, i) => `E-SLICE-${String(i + 1).padStart(2, '0')}`),
    );
    expect(body).toContain('sample.ts');
    expect(body).toContain('answer = 42');
    expect(body).toContain('已核对工具回执。');
  });
});

describe('阅读证据的语义', () => {
  it('区分真实调用、数据回程和归属，未知类型不猜成调用', async () => {
    const { relationLabel } = await import('../src/guide');
    expect(relationLabel('call')).toBe('调用');
    expect(relationLabel('data-flow')).toBe('数据传递');
    expect(relationLabel('ownership')).toBe('职责归属');
    expect(relationLabel('state-transition')).toBe('状态转换');
    expect(relationLabel('import')).toBe('静态依赖');
    expect(relationLabel('unexpected')).toBe('说明关系');
    expect(relationLabel(undefined)).toBe('说明关系');
  });
  it('分类绑定精确页面与边，不借用已删除的编号', async () => {
    const { readFileSync } = await import('node:fs');
    const { atlasRoot, walk, documentParts, evidenceRows } = await import(
      '../scripts/atlas-lib.mjs'
    );
    const kinds = JSON.parse(readFileSync('evidence/scenarios.json', 'utf8')).relationKinds;
    const current = new Set<string>();
    for (const path of walk(atlasRoot, 'maps').filter((file: string) => file.endsWith('.md'))) {
      const { metadata, body } = documentParts(readFileSync(path, 'utf8'));
      for (const row of evidenceRows(body)) {
        const ref = `${metadata.diagramId}/${row.id}`;
        current.add(ref);
        if (metadata.viewType === 'architecture' || metadata.viewType === 'vertical-slice') {
          expect(kinds[ref], ref).toMatch(/^(call|data-flow|ownership|state-transition)$/u);
        }
      }
    }
    expect(Object.keys(kinds).filter((k) => !current.has(k))).toEqual([]);
    expect(kinds['13-complete-sequence/E-SLICE-02']).toBe('call');
    expect(kinds['13-complete-sequence/E-SLICE-03']).toBe('data-flow');
    expect(kinds['13-complete-sequence/E-SLICE-15']).toBe('data-flow');
  });
});

describe('从条件走到本次实际发生的交接', () => {
  it('六个分支均能定位实现，拒绝不进处理器，回执后取消不把内容送到下一轮', async () => {
    const { story, scenes } = await import('../src/journey');
    expect(Object.keys(scenes)).toHaveLength(6);
    const keys = (id: keyof typeof scenes) => story(id).map((s) => s.key);
    expect(keys('success')).toContain('second');
    expect(keys('denied')).not.toContain('read');
    expect(keys('denied')).toContain('refusal');
    expect(keys('denied')).toContain('second');
    expect(keys('cancel-after')).toContain('receipt');
    expect(keys('cancel-after')).not.toContain('second');
    expect(keys('cancel-before')).not.toContain('build');
    expect(keys('timeout')).not.toContain('proposal');
    expect(keys('partial')).toContain('read');
    for (const key of Object.keys(scenes) as (keyof typeof scenes)[]) {
      const rows = story(key);
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
      expect(rows.at(-1)?.to).toBe(7);
    }
  });
  it('深链接只接受可达步骤，切换条件不沿用另一条分支的结果', async () => {
    const { readScene } = await import('../src/journey');
    expect(readScene('scene=cancel-after&step=second')).toMatchObject({
      id: 'cancel-after',
      step: 'cancel',
    });
    expect(readScene('scene=constructor&step=unknown')).toMatchObject({
      id: 'success',
      step: 'second',
    });
    expect(readScene('scene=denied&step=refusal')).toMatchObject({ id: 'denied', step: 'refusal' });
  });
  it('返回路径限于阅读器，保留证据、情境和选中步骤，清理跨站及递归地址', async () => {
    const { returnRoute, withReturn } = await import('../src/reading-state');
    const origin = '#/doc/13-complete-sequence?scene=cancel-after&step=cancel';
    const next = withReturn('#/doc/03-runtime-lifecycle-calls?edge=E-T03-C2-02', origin);
    expect(returnRoute(next)).toBe(origin);
    expect(returnRoute(withReturn('#/files', next))).toBe(
      '#/doc/03-runtime-lifecycle-calls?edge=E-T03-C2-02',
    );
    expect(returnRoute('#/files?back=https%3A%2F%2Fexample.org')).toBeUndefined();
  });
});

it('每一条教学交接通向实际证据，六个终点按本场景的精确测试绑定', async () => {
  const { story, scenes, proofFor } = await import('../src/journey');
  const { readFileSync } = await import('node:fs');
  // @ts-expect-error 图谱维护命令不向产品提供类型入口。
  const { atlasRoot, walk, documentParts, evidenceRows } = await import('../scripts/atlas-lib.mjs');
  const records = walk(atlasRoot, 'maps')
    .filter((name: string) => name.endsWith('.md'))
    .flatMap((name: string) =>
      evidenceRows(documentParts(readFileSync(name, 'utf8')).body),
    ) as AtlasDocument['rows'];
  for (const id of Object.keys(scenes) as (keyof typeof scenes)[]) {
    for (const step of story(id)) {
      const evidence = proofFor(id, step);
      const row = records.find((r) => r.id === evidence);
      expect(row, evidence).toBeDefined();
      if (step.direct) {
        expect(row?.test).toContain(`case:${id}%3A`);
      }
    }
  }
});

describe('业务推演 · 条件与交接', () => {
  it('按相同读取提议对齐，拒绝的工具消息不算信封，取消后不产生下一轮', async () => {
    const { flows, splitAt, resolveFlow, flowURL } = await import('../src/flows');
    const g = flows[0],
      get = (key: string) => g.cases.find((v) => v.id === key);
    const denial = get('denied'),
      cancel = get('cancelled'),
      ok = get('success');
    if (!denial || !cancel || !ok) {
      throw new Error('缺少同请求对照');
    }
    expect(g.steps[splitAt(denial, cancel)].id).toBe('permit');
    expect(g.steps[splitAt(ok, cancel)].id).toBe('after');
    expect(denial.path[g.steps.findIndex((s) => s.id === 'read')]).toBeNull();
    expect(cancel.path[g.steps.findIndex((s) => s.id === 'second')]).toBeNull();
    expect(denial.values.envelopes).toBe('0');
    expect(cancel.values.envelopes).toBe('1');
    expect(denial.values.turns).toBe('2');
    expect(cancel.values.turns).toBe('1');
    const address = flowURL(g, denial, cancel, 'permit', 'test');
    expect(resolveFlow(address)).toMatchObject({
      current: denial,
      other: cancel,
      tab: 'test',
      step: splitAt(denial, cancel),
    });
  });
  it('每个可选步骤都能定位原图，不拿另一场景的事实填空。比较只允许同组不同情境', async () => {
    const { flows, resolveFlow, splitAt, flowURL, searchFlows } = await import('../src/flows');
    const { readFileSync } = await import('node:fs');
    // @ts-expect-error 仅在 Atlas 内核对 Markdown 的本地证据表。
    const { atlasRoot, walk, documentParts, evidenceRows } = await import(
      '../scripts/atlas-lib.mjs'
    );
    const ids = new Set(
      walk(atlasRoot, 'maps')
        .filter((f: string) => f.endsWith('.md'))
        .flatMap((f: string) =>
          evidenceRows(documentParts(readFileSync(f, 'utf8')).body).map(
            (r: { id: string }) => r.id,
          ),
        ),
    );
    for (const g of flows) {
      expect(new Set(g.steps.map((x) => x.id)).size).toBe(g.steps.length);
      for (const c of g.cases) {
        expect(c.path).toHaveLength(g.steps.length);
        expect(Object.keys(c.values)).toEqual(Object.keys(g.fields));
        for (const [i, cell] of c.path.entries()) {
          if (!cell) {
            continue;
          }
          expect(ids.has(cell.edge ?? g.steps[i].edge), `${g.id}:${g.steps[i].id}`).toBe(true);
          expect(cell.text.length).toBeGreaterThan(3);
          const { current, other, step } = resolveFlow(flowURL(g, c, c, g.steps[i].id, 'code'));
          expect(current.id).toBe(c.id);
          expect(other.id).not.toBe(c.id);
          expect(step).toBe(i);
        }
        for (const other of g.cases.filter((v) => v.id !== c.id)) {
          const i = splitAt(c, other);
          expect(i).toBeGreaterThanOrEqual(0);
          expect(c.path[i]?.title).not.toBe(other.path[i]?.title);
        }
      }
    }
    expect(searchFlows('E-FAST-04').some((m) => m.group.id === 'retry')).toBe(true);
    expect(searchFlows('toolCallId').length).toBeGreaterThan(0);
    expect(searchFlows('pipeline_timeout_terminal').length).toBeGreaterThan(0);
    expect(resolveFlow('#/flows/round/denied/read?against=denied&proof=bad').tab).toBe('messages');
  });
});

it('每一步都有受限行段与可定位的合同和测试；受控样板与产品历史分开标注', async () => {
  const { flows } = await import('../src/flows');
  // @ts-expect-error 仅在 Atlas 的本地构建时读取源码。
  const { compileFlowProof } = await import('../scripts/flow-proof.mjs');
  const excerpts = compileFlowProof().clips;
  for (const g of flows) {
    for (const c of g.cases) {
      for (const [i, item] of c.path.entries()) {
        if (!item) {
          continue;
        }
        for (const key of [item.source ?? g.steps[i].source, c.test, g.contract]) {
          const e = excerpts[key];
          expect(e, key).toBeDefined();
          expect(e.lines.length).toBeGreaterThan(0);
          expect(e.lines.length).toBeLessThanOrEqual(18);
          expect(e.start).toBeGreaterThan(0);
          expect(e.end - e.start + 1).toBe(e.lines.length);
          expect(e.lines.join(' ')).not.toMatch(/\/Users\/|127\.0\.0\.1/u);
        }
      }
      expect(excerpts[c.test].file).toMatch(/test\/.*\.test\.ts$/u);
    }
  }
});

it('未到达的轮次不产生工具消息，取消已保留的信封也不能补作 M2 输入', async () => {
  const { flows, increment } = await import('../src/flows');
  const g = flows[0];
  const message = (id: string, step: string) => increment(g, requiredCase(id), step);
  function requiredCase(id: string) {
    const c = g.cases.find((c) => c.id === id);
    if (!c) {
      throw new Error('缺少情境');
    }
    return c;
  }
  expect(message('cancelled', 'second')).toBeNull();
  expect(message('before', 'proposal')).toBeNull();
  expect(message('cancelled', 'receipt')).toContain('R1');
  expect(message('denied', 'receipt')).not.toContain('R1');
  expect(message('denied', 'second')).toContain('toolCallId=T1');
  expect(message('denied', 'read')).toBeNull();
});

it('按诊断码先给真实命中步骤，按流程名保留首选对照', async () => {
  const { searchFlows } = await import('../src/flows');
  const match = searchFlows('pipeline_timeout_terminal')[0];
  expect(match.href).toContain('/quality/analyst/accept');
  expect(searchFlows('跨轮读取')[0].item.id).toBe('denied');
});
