import { describe, expect, it } from 'vitest';
import {
  buildIndex,
  chooseView,
  displayNames,
  edgeTitle,
  findMatches,
  groupFor,
  pairKey,
  topicPairs,
} from '../src/dependencies';
import { edgeSegments, layoutFiles } from '../src/dependency-layout';
import type { AtlasDocument, ImportEdge, Inventory } from '../src/model';

const a = 'src/agent/service/AgentService.ts',
  b = 'src/agent/service/AgentRuntimeBuilder.ts',
  c = 'src/agent/runtime/index.ts',
  d = 'src/agent/service/index.ts';
const edge = (from: string, to: string, line: number, typeOnly = false): ImportEdge => ({
  from,
  to,
  kind: 'import',
  specifier: `./${to.split('/').at(-1)}`,
  line,
  typeOnly,
  binding: typeOnly ? 'type' : 'value',
  members: [{ name: 'load', typeOnly }],
});
const edges = [
  edge(a, b, 1, true),
  edge(a, b, 2),
  edge(c, a, 3),
  { ...edge(d, a, 4), kind: 're-export' },
  edge(b, d, 5),
  ...Array.from({ length: 26 }, (_, i) => edge(`test/unit-${i}.ts`, a, i + 6)),
];
const files = [...new Set(edges.flatMap((e) => [e.from, e.to]))].map((path) => ({
  path,
  symbols: path === b ? ['Builder.build'] : [],
  kind: 'source',
  lines: 10,
  sha256: 'hash',
}));
const inv: Inventory = {
  edges,
  files,
  externalEdges: [edge(a, '@alembic/core', 7)],
  unresolved: [],
  fingerprint: '1',
};
const row = (id: string, from: string, to: string) => ({
  id,
  code: `\x60${from}\x60 → \x60${to}\x60`,
  claim: '',
  test: '',
});
const doc = {
  id: '02-map',
  metadata: { viewType: 'file-dependency' },
  rows: [row('E-DEMO-01', a, b), row('E-DEMO-02', c, a), row('E-DEMO-03', d, a)],
} as AtlasDocument;
const idx = buildIndex(inv, [doc]);
describe('直接依赖画布', () => {
  it('按仓库路径区分同名文件，声明按方向合并，缺边时禁止从文件名补边', () => {
    const pairs = topicPairs(idx, doc);
    expect(pairs.length).toBe(3);
    expect(pairs[0].declarations.map((e) => e.line)).toEqual([1, 2]);
    expect(edgeTitle(pairs[0])).toContain('混合');
    expect(edgeTitle(pairs[2])).toContain('再导出');
    const names = displayNames([c, d, 'src/index.ts']);
    expect(names.get(c)).toContain('runtime/');
    expect(new Set(names.values()).size).toBe(3);
    expect(() => topicPairs(idx, { ...doc, rows: [row('E-MISS-01', b, a)] })).toThrow('E-MISS-01');
  });
  it('概览优先展示实际装配文件，区分纳入、隐藏及仅类型声明', () => {
    const home = chooseView(idx, { root: a, mode: 'overview' });
    expect(home.nodes).toContain(b);
    expect(home.nodes.length).toBeLessThan(11);
    expect(home.hiddenNodes + home.nodes.length).toBe(30);
    expect(home.hiddenEdges + home.edges.length).toBe(29);
    const full = chooseView(idx, { root: a, mode: 'all', external: true });
    expect(full.nodes.length).toBe(31);
    expect(full.edges.length).toBe(30);
    const down = chooseView(idx, { root: a, mode: 'down', types: false });
    expect(down.edges.map((e) => e.to)).toEqual([b]);
    expect(down.edges[0].declarations).toHaveLength(1);
    expect(chooseView(idx, { root: a, mode: 'up' }).edges.every((e) => e.to === a)).toBe(true);
  });
  it('局部扩展仅在库存中生效，专题保持精选边界，折叠不会伪造聚合边', () => {
    expect(
      chooseView(idx, { root: a, mode: 'all', expanded: [b] }).edges.map((e) => e.key),
    ).toContain(pairKey(b, d));
    const pairs = topicPairs(idx, doc);
    const local = chooseView(idx, { root: a, mode: 'all', pairs, expanded: [b] });
    expect(local.nodes.length).toBe(4);
    expect(local.edges.length).toBe(3);
    const folded = chooseView(idx, { root: a, mode: 'all', folded: [groupFor('test/a.ts')] });
    expect(folded.nodes.every((n) => !n.startsWith('test/'))).toBe(true);
    expect(folded.hiddenNodes).toBe(26);
    expect(folded.edges.every((e) => idx.pairs.has(e.key))).toBe(true);
  });
  it('按路径、符号、编号和真实导入成员检索，旧历史缺成员时不借用当前版本', () => {
    expect(findMatches(idx, 'Builder.build').some((x) => x.path === b)).toBe(true);
    expect(findMatches(idx, 'agent/service/index').some((x) => x.path === d)).toBe(true);
    expect(findMatches(idx, 'E-DEMO-01')[0].edge?.key).toBe(pairKey(a, b));
    expect(findMatches(idx, 'load').some((x) => x.edge)).toBe(true);
    const old = buildIndex(
      { ...inv, edges: edges.map(({ members: _m, binding: _k, ...e }) => e), externalEdges: [] },
      [],
    );
    expect(findMatches(old, 'load')).toEqual([]);
  });
  it('ELK 真实布局无重复节点；直角拐点能还原为 Cytoscape 的线段', async () => {
    const pairs = topicPairs(idx, doc);
    const graph = chooseView(idx, { root: a, mode: 'all', pairs });
    const layout = await layoutFiles(graph.nodes, graph.edges, { width: 870, height: 440 });
    expect(layout.nodes.size).toBe(4);
    for (const e of pairs) {
      const points = layout.routes.get(e.key) ?? [];
      expect(points.length).toBeGreaterThanOrEqual(2);
      expect(
        points
          .slice(1)
          .every((p, i) => Math.abs(p.x - points[i].x) < 0.1 || Math.abs(p.y - points[i].y) < 0.1),
      ).toBe(true);
    }
    const result = edgeSegments([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 100 },
      { x: 100, y: 100 },
    ]);
    expect(result.weights).toEqual([0.25, 0.75]);
    expect(result.distances[0]).toBeCloseTo(-35.355);
  });
});

it('筛选值导入不混入再导出，且仅保留匹配的声明', () => {
  const value = chooseView(idx, { root: a, mode: 'all', binding: 'value' });
  expect(value.nodes).not.toContain(d);
  expect(value.edges.find((x) => x.to === b)?.declarations.map((x) => x.line)).toEqual([2]);
  expect(
    chooseView(idx, { root: a, mode: 'all', binding: 're-export' }).edges.map((x) => x.from),
  ).toEqual([d]);
});

it('Cytoscape 批量装载后保留 ELK 路由样式，避免隐式退回贝塞尔', async () => {
  const { default: cytoscape } = await import('cytoscape');
  const { routeStyles } = await import('../src/dependency-layout');
  const cy = cytoscape({
    headless: true,
    styleEnabled: true,
    layout: { name: 'preset' },
    style: routeStyles,
  });
  try {
    cy.batch(() => {
      cy.add([
        { data: { id: a } },
        { data: { id: b } },
        {
          data: {
            source: a,
            target: b,
            start: '100px 12px',
            end: '-100px 0px',
            weights: '0.25 0.75',
            distances: '-35 35',
          },
          classes: 'ported bends',
        },
      ]);
    });
    expect(cy.edges().style('curve-style')).toBe('segments');
    expect(cy.edges().style('segment-weights')).toBe('0.25 0.75');
    expect(cy.edges().style('source-endpoint')).toBe('100px 12px');
  } finally {
    cy.destroy();
  }
});

it('专题以术语表标记的完整路径为起点，入口视图不顺手画出邻居之间的其他依赖', async () => {
  const { topicEntry } = await import('../src/dependencies');
  const selected = { ...doc, body: `| **AgentService.ts** | \x60${a}\x60　编排。 |` };
  expect(topicEntry(selected)).toBe(a);
  const view = chooseView(idx, {
    root: a,
    mode: 'overview',
    pairs: topicPairs(idx, { ...doc, rows: [...doc.rows, row('E-DEMO-04', b, d)] }),
  });
  expect(view.edges.map((p) => p.key)).not.toContain(pairKey(b, d));
  expect(view.hiddenEdges).toBe(1);
  expect(displayNames([d]).get(d)).toBe('service/index.ts');
});

it('手机入口面对两侧引用优先展示更有内容的一侧，剩余通过全图和明细可达', () => {
  const deps = topicPairs(idx, doc);
  const view = chooseView(idx, { root: a, mode: 'overview', pairs: deps, narrow: true });
  expect(view.edges.map((e) => e.from).sort()).toEqual([c, d]);
  expect(view.hiddenEdges).toBe(1);
  expect(chooseView(idx, { root: a, mode: 'all', pairs: deps, narrow: true }).hiddenNodes).toBe(0);
});

it('执行、契约和目录以及台账与知识处理可独立折叠，入口不混计外部模块', () => {
  expect(
    new Set(
      [
        'src/tools/kernel/registry.ts',
        'src/tools/runtime/registry.ts',
        'src/tools/runtime/router.ts',
      ].map(groupFor),
    ).size,
  ).toBe(3);
  expect(groupFor('src/agent/evidence/EvidenceCapture.ts')).not.toBe(
    groupFor('src/tools/runtime/handlers/knowledge/submission.ts'),
  );
  expect(chooseView(idx, { root: a, mode: 'all' }).totalEdges + 1).toBe(
    chooseView(idx, { root: a, mode: 'all', external: true }).totalEdges,
  );
  expect(chooseView(idx, { root: a, mode: 'all', external: true }).nodes).toContain(
    '@alembic/core',
  );
});

it('独立扇出图的中心与叶节点纵向居中，在宽屏上留出可分辨的正交线道', async () => {
  const branches = Array.from({ length: 7 }, (_, i) => edge(a, `src/s${i}.ts`, 1 + i));
  const tree = buildIndex({ ...inv, edges: branches, externalEdges: [] }, []);
  const view = chooseView(tree, { root: a, mode: 'all' });
  const g = await layoutFiles(view.nodes, view.edges, { width: 905, height: 461 });
  expect(g.nodes.get(a)?.y).toBeCloseTo(g.box.height / 2, 0);
  expect(g.box.width).toBeGreaterThan(580);
  expect(g.box.height).toBeLessThan(500);
});

it('调用页关联只匹配同方向、同路径的文件对，不向依赖图增边或给静态声明算测试通过', () => {
  const calls = {
    ...doc,
    id: '02-calls',
    metadata: { ...doc.metadata, viewType: 'call-flow' },
    rows: [
      row('E-CALL-01', `${a}#AgentService.run`, `${b}#AgentRuntimeBuilder.build`),
      row('E-CALL-02', `${b}#AgentRuntimeBuilder.build`, `${a}#AgentService.run`),
      row('E-CALL-03', `${a}#AgentService.run`, 'src/else/AgentRuntimeBuilder.ts#build'),
    ],
  };
  const index = buildIndex(inv, [doc, calls]);
  const pair = topicPairs(index, doc)[0];
  expect(index.companions.get(pair.key)?.map((r) => r.id)).toEqual(['E-CALL-01']);
  expect(pair.refs.map((r) => r.id)).toEqual(['E-DEMO-01']);
  expect(index.pairs.size).toBe(idx.pairs.size);
});

it('几何检查只计真正穿越的直角线，不把相邻端点或自身拐点计为交叉', async () => {
  const { routeCrossings } = await import('../src/dependency-layout');
  const line = [
    { x: 0, y: 5 },
    { x: 10, y: 5 },
  ];
  const turn = [
    { x: 5, y: 0 },
    { x: 5, y: 10 },
    { x: 10, y: 10 },
  ];
  const end = [
    { x: 10, y: 10 },
    { x: 10, y: 5 },
  ];
  expect(routeCrossings([line, turn, end])).toBe(1);
  expect(routeCrossings([turn, end])).toBe(0);
});

it('目录、工具注册与执行之间只保留两组共同依赖产生的一处穿越', async () => {
  const { routeCrossings } = await import('../src/dependency-layout');
  const graph = [
    [1, 2],
    [3, 2],
    [3, 4],
    [5, 6],
    [5, 0],
    [4, 7],
    [0, 7],
    [0, 2],
    [0, 4],
  ];
  const path = (n: number) => `src/item-${n}.ts`;
  const index = buildIndex(
    { ...inv, edges: graph.map(([x, y], i) => edge(path(x), path(y), i + 1)), externalEdges: [] },
    [],
  );
  const nodes = Array.from({ length: 8 }, (_, i) => path(i));
  for (const width of [905, 770]) {
    const result = await layoutFiles(nodes, Array.from(index.pairs.values()), {
      width,
      height: width === 905 ? 461 : 525,
    });
    for (const points of result.routes.values()) {
      for (let i = 1; i < points.length; i++) {
        expect(
          Math.min(
            Math.abs(points[i].x - points[i - 1].x),
            Math.abs(points[i].y - points[i - 1].y),
          ),
        ).toBeLessThan(0.1);
      }
    }
    expect(routeCrossings([...result.routes.values()])).toBeLessThanOrEqual(1);
  }
});

it('交叉处可只看选中边，恢复后仍保留原有关系，拒绝伪造或越过专题的选择', () => {
  const pairs = topicPairs(idx, doc);
  const base = { root: a, mode: 'all' as const, pairs };
  const before = chooseView(idx, base);
  const focus = chooseView(idx, { ...base, solo: pairs[1].key });
  expect(focus.nodes.sort()).toEqual([a, c].sort());
  expect(focus.edges.map((e) => e.key)).toEqual([pairs[1].key]);
  expect(focus.hiddenEdges).toBe(before.edges.length - 1);
  expect(chooseView(idx, { ...base, solo: pairKey(b, d) }).edges).toEqual(before.edges);
  expect(chooseView(idx, base)).toEqual(before);
});
