import type { AtlasDocument, ImportEdge, Inventory } from './model';

export const groups = {
  service: ['宿主与服务', '#6097ec', '#25395d', '#e3edff'],
  runtime: ['编排与运行时', '#9684fa', '#312c56', '#eee9ff'],
  model: ['模型与协议', '#4eadca', '#163647', '#e1f5fb'],
  kernel: ['工具契约', '#729bd6', '#213959', '#dceafb'],
  catalog: ['能力目录', '#cc9956', '#453322', '#fff0db'],
  ledger: ['证据采集与台账', '#729fda', '#20375b', '#e4efff'],
  review: ['生产评审', '#bd82cd', '#432d50', '#fce7ff'],
  handlers: ['工具与处理器', '#43b68b', '#163b32', '#def5e9'],
  policy: ['权限与策略', '#a780e4', '#382b52', '#f0e7ff'],
  memory: ['上下文与记忆', '#da9259', '#462f24', '#fff1e0'],
  knowledge: ['知识生产', '#36b4b7', '#163739', '#def4f4'],
  shared: ['共享能力', '#599ba9', '#1d333c', '#e4f1f6'],
  core: ['Core 接口', '#ca7eb8', '#422c46', '#fbe9f7'],
  external: ['外部模块', '#99a5bc', '#293247', '#edf1fb'],
  checks: ['测试与构建', '#9498ac', '#272d3e', '#eff0f4'],
} as const;
export type Group = keyof typeof groups;
export type Mode = 'overview' | 'all' | 'near' | 'up' | 'down';
export type ScopeRef = { id: string; doc: string; topic: string; claim: string };
export interface Pair {
  key: string;
  from: string;
  to: string;
  declarations: ImportEdge[];
  refs: ScopeRef[];
  external: boolean;
}
export const pairKey = (from: string, to: string) => JSON.stringify([from, to]);
export const filename = (path: string) => path.split('/').at(-1) ?? path;
export function groupFor(path: string): Group {
  if (path.startsWith('@alembic/core')) {
    return 'core';
  }
  if (
    /^(test|scripts|config|docs|\.github)\//u.test(path) ||
    /^(package(-lock)?|tsconfig)\.json$/u.test(path)
  ) {
    return 'checks';
  }
  if (path.startsWith('src/tools/kernel/')) {
    return 'kernel';
  }
  if (
    path.startsWith('src/tools/catalog/') ||
    path === 'src/tools/runtime/registry.ts' ||
    path.endsWith('/RuntimeCapabilityCatalog.ts')
  ) {
    return 'catalog';
  }
  if (path.startsWith('src/agent/evidence/') || path.endsWith('/toolPipeline/observations.ts')) {
    return 'ledger';
  }
  if (path.startsWith('src/agent/evaluation/') || path === 'src/evaluation.ts') {
    return 'review';
  }
  if (!path.startsWith('src/')) {
    return 'external';
  }
  if (
    /\/(policies|security)\/|\/(?:accessGates|phaseGates|terminalSafety|admission)\./u.test(path)
  ) {
    return 'policy';
  }
  if (
    /\/production\/|\/handlers\/knowledge|\/(?:knowledge|evidence|submitEvidenceExpansion|recipeProductionAdapter|production)\./u.test(
      path,
    )
  ) {
    return 'knowledge';
  }
  if (/^src\/ai\//u.test(path)) {
    return 'model';
  }
  if (/^src\/shared\/|\/searchCacheGeneration\./u.test(path)) {
    return 'shared';
  }
  if (/\/(context|memory)\//u.test(path)) {
    return 'memory';
  }
  if (/\/submissionLedger\.ts$/u.test(path)) {
    return 'knowledge';
  }
  if (/\/utils\/(?:redaction\/|Redaction\.)/u.test(path)) {
    return 'policy';
  }
  if (path.startsWith('src/tools/')) {
    return 'handlers';
  }
  if (/\/(?:service|tasks|runs)\/|^src\/(?:index|runs)\./u.test(path)) {
    return 'service';
  }
  return 'runtime';
}

// 仅用路径做身份。标签用足以区分同名节点的最短后缀，不把两个 index.ts 当成同一文件。
export function displayNames(paths: string[]) {
  const names = new Map<string, string>();
  const distinct = [...new Set(paths)];
  for (const path of distinct) {
    const segments = path.split('/');
    let label = filename(path) === 'index.ts' ? segments.slice(-2).join('/') : filename(path);
    for (
      let i = 2;
      i <= segments.length &&
      distinct.some((p) => p !== path && (p === label || p.endsWith(`/${label}`)));
      i++
    ) {
      label = segments.slice(-i).join('/');
    }
    names.set(path, label);
  }
  return names;
}
// 正典术语表里加粗的文件是阅读起点。历史版本没有标记时使用第一条经 AST 校验的导入方。
export function topicEntry(doc: AtlasDocument) {
  const path = doc.body.match(/^\| \*\*[^|]+\*\* \| \x60([^\x60]+)\x60/mu)?.[1];
  if (path && doc.rows.some((r) => r.code.includes(`\x60${path}\x60`))) {
    return path;
  }
  return doc.rows[0]?.code.split('\x60')[1] ?? '';
}
function endpoints(row: AtlasDocument['rows'][number]) {
  const refs = [...row.code.matchAll(/\x60([^\x60]+)\x60/gu)].map((m) => m[1].split('#')[0]);
  return refs.length === 2 ? pairKey(refs[0], refs[1]) : '';
}
export function buildIndex(inventory: Inventory, docs: AtlasDocument[]) {
  const files = new Map(inventory.files.map((f) => [f.path, f]));
  const pairs = new Map<string, Pair>();
  const incident = new Map<string, Pair[]>();
  const companions = new Map<string, (ScopeRef & { symbols: string })[]>();
  const append = (entry: ImportEdge, external: boolean) => {
    const { from, to } = entry;
    const key = pairKey(from, to);
    const known = pairs.get(key);
    if (known) {
      known.declarations.push(entry);
      return;
    }
    const pair: Pair = { key, from, to, declarations: [entry], refs: [], external };
    pairs.set(key, pair);
    for (const path of new Set([from, to])) {
      const list = incident.get(path) ?? [];
      list.push(pair);
      incident.set(path, list);
    }
  };
  for (const e of inventory.edges) {
    append(e, false);
  }
  for (const e of inventory.externalEdges) {
    append(e, true);
  }
  for (const d of docs) {
    // 文件对相同只提供继续阅读的入口。调用页不参与画边，也不能把它的测试算给静态导入。
    if (d.metadata.viewType === 'call-flow') {
      for (const row of d.rows) {
        const key = endpoints(row);
        if (!pairs.has(key)) {
          continue;
        }
        const symbols = [...row.code.matchAll(/\x60[^\x60#]+#([^\x60]+)\x60/gu)].map(
          (hit) => hit[1],
        );
        if (symbols.length !== 2) {
          continue;
        }
        const rows = companions.get(key) ?? [];
        rows.push({
          id: row.id,
          doc: d.id,
          topic: d.metadata.topic,
          claim: row.claim,
          symbols: symbols.join(' → '),
        });
        companions.set(key, rows);
      }
    }
    if (d.metadata.viewType !== 'file-dependency') {
      continue;
    }
    for (const row of d.rows) {
      pairs
        .get(endpoints(row))
        ?.refs.push({ id: row.id, doc: d.id, topic: d.metadata.topic, claim: row.claim });
    }
  }
  return { files, pairs, incident, companions };
}
export type DepIndex = ReturnType<typeof buildIndex>;
export function topicPairs(index: DepIndex, doc: AtlasDocument) {
  const selected = new Map<string, Pair>();
  for (const row of doc.rows) {
    const pair = index.pairs.get(endpoints(row));
    if (!pair || pair.external) {
      throw new Error(`${row.id} 在本版本的直接依赖库存中不存在，已停止绘图，请核对证据表。`);
    }
    selected.set(pair.key, { ...pair, refs: pair.refs.filter((r) => r.doc === doc.id) });
  }
  return [...selected.values()];
}
export function declarationTitle(e: ImportEdge) {
  const label =
    e.binding === 'mixed'
      ? '混合'
      : e.typeOnly
        ? '类型'
        : e.binding === 'value'
          ? '值'
          : '非纯类型';
  if (e.kind === 're-export') {
    return `再导出 · ${label}`;
  }
  if (e.kind === 'type-query') {
    return '类型查询';
  }
  if (e.kind === 'dynamic-import') {
    return '动态导入';
  }
  if (e.kind === 'require') {
    return 'require';
  }
  if (e.kind === 'import-equals') {
    return `import = · ${label}`;
  }
  if (!e.typeOnly && e.members?.length === 0) {
    return '副作用导入';
  }
  return `${label}导入`;
}
export function edgeTitle(pair: Pair) {
  const rows = pair.declarations;
  const flavors = new Set(rows.map(declarationTitle));
  if (flavors.size === 1) {
    return declarationTitle(rows[0]);
  }
  const text =
    rows.some((e) => e.typeOnly || e.binding === 'mixed') && rows.some((e) => !e.typeOnly)
      ? '混合'
      : '多条声明';
  return rows.some((e) => e.kind === 're-export') ? `${text} · 含再导出` : `${text}导入`;
}
export function memberNames(e: ImportEdge) {
  if (!e.members) {
    return '此版本未记录导入成员';
  }
  if (!e.members.length) {
    return e.kind === 'import' ? '仅执行模块初始化' : '按模块加载，未指定静态成员';
  }
  return e.members
    .map((m) => `${m.typeOnly ? 'type ' : ''}${m.name}${m.alias ? ` as ${m.alias}` : ''}`)
    .join(', ');
}
export interface Match {
  path?: string;
  edge?: Pair;
  label: string;
  sub: string;
  ref?: ScopeRef;
}
export function findMatches(index: DepIndex, query: string, pairs?: Pair[], kind = 'all') {
  const term = query.trim().toLowerCase();
  const pool = pairs ?? [...index.pairs.values()];
  const allowed = pairs ? new Set(pairs.flatMap((p) => [p.from, p.to])) : null;
  const result: Match[] = [],
    exact: Match[] = [];
  for (const f of index.files.values()) {
    if ((allowed && !allowed.has(f.path)) || (kind !== 'all' && f.kind !== kind)) {
      continue;
    }
    const symbol = term ? f.symbols.find((s) => s.toLowerCase().includes(term)) : null;
    if (!symbol && !f.path.toLowerCase().includes(term)) {
      continue;
    }
    const name = filename(f.path);
    const hit = { path: f.path, label: name, sub: `${f.path}${symbol ? ` · ${symbol}` : ''}` };
    if (
      [f.path, name, name.replace(/\.\w+$/u, ''), symbol].some((v) => v?.toLowerCase() === term)
    ) {
      exact.push(hit);
    } else {
      result.push(hit);
    }
  }
  if (term) {
    for (const e of pool) {
      if (kind !== 'all' && index.files.get(e.from)?.kind !== kind) {
        continue;
      }
      const ref = e.refs.find((r) => r.id.toLowerCase().includes(term));
      const declaration = e.declarations.find((d) =>
        [d.specifier, ...(d.members ?? []).flatMap((m) => [m.name, m.alias ?? ''])].some((text) =>
          text.toLowerCase().includes(term),
        ),
      );
      if (!ref && !declaration) {
        continue;
      }
      const hit = {
        edge: e,
        ref,
        label: `${ref ? `${ref.id} · ` : ''}${filename(e.from)} → ${filename(e.to)}`,
        sub: `${e.from}:${(declaration ?? e.declarations[0]).line} · ${e.to}`,
      };
      if (ref) {
        exact.unshift(hit);
      } else {
        result.push(hit);
      }
    }
  }
  return [...exact, ...result];
}

// 初始只取能解释入口的少量引用；运行依赖优先于测试、类型与通用辅助文件。
// Builder 是服务的类型依赖，也是读者理解注入边界的关键，保留它和声明类型。
export const serviceEntry = 'src/agent/service/AgentService.ts';
const servicePath = [
  'src/agent/service/index.ts',
  'src/agent/runs/scan/ScanAgentRun.ts',
  'src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts',
  'src/agent/profiles/AgentProfileCompiler.ts',
  'src/agent/coordination/AgentRunCoordinator.ts',
  'src/agent/service/AgentRuntimeBuilder.ts',
  'src/agent/runtime/AgentMessage.ts',
];
const other = (e: Pair, root: string) => (e.from === root ? e.to : e.from);
function score(e: Pair, root: string) {
  const path = other(e, root);
  const fixed = root === serviceEntry ? servicePath.indexOf(path) : -1;
  if (fixed >= 0) {
    return 100 - fixed;
  }
  return (
    (e.refs.length ? 18 : 0) +
    (e.external ? -30 : 0) +
    (groupFor(path) === 'checks' ? -50 : 0) +
    (e.declarations.every((d) => d.typeOnly) ? -6 : 4) +
    (groupFor(path) === 'shared' ? -7 : 0)
  );
}
export interface ViewInput {
  root: string;
  mode: Mode;
  pairs?: Pair[];
  types?: boolean;
  external?: boolean;
  expanded?: string[];
  folded?: Group[];
  anchor?: string;
  shown?: string[];
  narrow?: boolean;
  binding?: string;
  solo?: string;
}
export function chooseView(index: DepIndex, options: ViewInput) {
  const {
    root,
    mode,
    pairs,
    expanded = [],
    folded = [],
    anchor = root,
    shown = [],
    narrow = false,
    types = true,
    external = false,
    binding = 'all',
  } = options;
  const local = ['near', 'up', 'down'].includes(mode);
  const pivot = local ? anchor : root;
  const roots = new Set([pivot, ...expanded]);
  const scope =
    pairs ??
    [...new Set([...roots].flatMap((path) => index.incident.get(path) ?? []))].filter(
      (e) => external || !e.external,
    );
  const universe = new Set([pivot, ...scope.flatMap((e) => [e.from, e.to])]);
  const filtered = scope.flatMap((e) => {
    if ([e.from, e.to].some((p) => p !== pivot && folded.includes(groupFor(p)))) {
      return [];
    }
    if (
      local &&
      e.from !== anchor &&
      e.to !== anchor &&
      !expanded.includes(e.from) &&
      !expanded.includes(e.to)
    ) {
      return [];
    }
    if (mode === 'up' && e.to !== anchor && !expanded.includes(e.to)) {
      return [];
    }
    if (mode === 'down' && e.from !== anchor && !expanded.includes(e.from)) {
      return [];
    }
    const declarations = e.declarations.filter(
      (d) =>
        (types || !d.typeOnly) &&
        (binding === 'all' ||
          (binding === 're-export'
            ? d.kind === 're-export'
            : d.kind !== 're-export' && binding === d.binding)),
    );
    return declarations.length ? [{ ...e, declarations }] : [];
  });
  let selected = filtered;
  if (mode === 'overview') {
    const incident = filtered
      .filter((e) => e.from === root || e.to === root)
      .sort((a, b) => score(b, root) - score(a, root));
    const inbound = incident.filter((e) => e.to === root),
      outbound = incident.filter((e) => e.from === root);
    const take = narrow
      ? ((pairs && inbound.length > outbound.length) || !outbound.length
          ? inbound
          : outbound
        ).slice(0, 4)
      : [...inbound.slice(0, 3), ...outbound.slice(0, 4)];
    const keep = new Set([root, ...take.map((e) => other(e, root)), ...shown, ...expanded]);
    selected = filtered.filter(
      (e) =>
        ((e.from === root || e.to === root) && keep.has(e.from) && keep.has(e.to)) ||
        expanded.includes(e.from) ||
        expanded.includes(e.to),
    );
  }
  // 只聚焦已经可见的有向文件对，禁止通过 URL 注入新的端点或越过筛选。
  const isolated = options.solo && selected.find((e) => e.key === options.solo);
  if (isolated) {
    selected = [isolated];
  }
  // 全图按真实边投影。过滤到其他独立组件时，不让入口以无关孤点的身份留在图中。
  const paths = selected.flatMap((e) => [e.from, e.to]);
  const nodes = [
    ...new Set(
      isolated || (mode === 'all' && pairs && paths.length && !paths.includes(pivot))
        ? paths
        : [pivot, ...paths],
    ),
  ];
  return {
    nodes,
    edges: selected,
    scope,
    pivot,
    hiddenNodes: universe.size - nodes.length,
    hiddenEdges: scope.length - selected.length,
    totalNodes: universe.size,
    totalEdges: scope.length,
  };
}
