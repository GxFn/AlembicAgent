import type cytoscape from 'cytoscape';
import { docRoute } from '../scripts/relations.mjs';
import {
  buildIndex,
  chooseView,
  declarationTitle,
  displayNames,
  edgeTitle,
  filename,
  findMatches,
  type Group,
  groupFor,
  groups,
  type Mode,
  memberNames,
  type Pair,
  pairKey,
  topicEntry,
  topicPairs,
} from './dependencies';
import {
  edgeSegments,
  type FileLayout,
  layoutFiles,
  routeCrossings,
  routeStyles,
} from './dependency-layout';
import {
  type AtlasDocument,
  escapeHtml as h,
  type Inventory,
  type Reading,
  required,
} from './model';
import { paramsOf, replaceReading, resumeReading } from './reading-state';
import { type IconName, icon } from './visuals';
import './dependencies.css';

export interface ExplorerOptions {
  inventory: Inventory;
  documents: AtlasDocument[];
  doc?: AtlasDocument;
  readings: Reading[];
  root: string;
  source: (file: string) => void;
  evidence: (id: string) => void;
}
const views: Record<Mode, string> = {
  overview: '入口概览',
  all: '全图',
  near: '相邻',
  up: '上游',
  down: '下游',
};
const action = (name: string, svg: IconName, title: string) =>
  `<button type="button" data-action="${name}" title="${title}" aria-label="${title}">${icon(svg, 16)}</button>`;
const modes = Object.keys(views) as Mode[];
const currentTheme = () => document.documentElement.dataset.theme === 'dark';
function graphStyles(): cytoscape.StylesheetJson {
  const dark = currentTheme();
  const line = dark ? '#8095b4' : '#7486a2',
    fg = dark ? '#f2f4ff' : '#182038',
    hot = dark ? '#bdb5ff' : '#554ac6';
  return [
    {
      selector: 'node',
      style: {
        shape: 'round-rectangle',
        label: 'data(label)',
        width: 'data(w)',
        height: 'data(h)',
        padding: 'data(pad)',
        'border-color': 'data(accent)',
        'border-width': 1.75,
        'background-color': 'data(fill)',
        color: fg,
        'font-family': '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        'font-size': 'data(font)',
        'font-weight': 500,
        'text-valign': 'center',
        'text-halign': 'center',
        'text-wrap': 'wrap',
        'text-max-width': 'data(maxText)',
        'overlay-opacity': 0,
      },
    },
    {
      selector: 'node.focus',
      style: {
        'border-width': 3,
        'border-color': dark ? '#b1aaff' : '#6355c3',
        'underlay-color': 'data(accent)',
        'underlay-opacity': 0.15,
        'underlay-padding': 4,
        'underlay-shape': 'round-rectangle',
        'font-weight': 600,
      },
    },
    {
      selector: 'edge',
      style: {
        'curve-style': 'taxi',
        'taxi-direction': 'auto',
        'taxi-turn': '48%',
        'taxi-turn-min-distance': 9,
        'line-color': line,
        'target-arrow-color': line,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 0.9,
        width: 1.9,
        'overlay-opacity': 0,
        'font-size': 13,
        'font-weight': 500,
        'text-rotation': 'none',
        'text-background-padding': '4px',
        'text-background-color': dark ? '#181d30' : '#fff',
        'text-background-opacity': 1,
        color: fg,
      },
    },
    ...routeStyles,
    { selector: 'edge.types', style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] } },
    {
      selector: 'edge.exports',
      style: {
        'line-color': dark ? '#ae96e6' : '#6858be',
        'target-arrow-color': dark ? '#ae96e6' : '#6858be',
      },
    },
    { selector: '.muted-path', style: { opacity: 0.21 } },
    {
      selector: 'node.chosen',
      style: {
        'border-width': 3.2,
        'border-color': hot,
        'overlay-opacity': 0.09,
        'overlay-color': hot,
        'overlay-padding': 5,
        opacity: 1,
        'z-index': 5,
      },
    },
    {
      selector: 'edge.route',
      style: {
        'line-color': dark ? '#65dfc4' : '#137d74',
        'target-arrow-color': dark ? '#65dfc4' : '#137d74',
        width: 2.8,
        opacity: 1,
        'z-index': 6,
      },
    },
    {
      selector: 'edge.chosen,edge.hovered',
      style: { 'line-color': hot, 'target-arrow-color': hot, width: 2.7, opacity: 1, 'z-index': 6 },
    },
    {
      selector: 'edge.chosen.roomy,edge.hovered.roomy',
      style: { label: 'data(label)', width: 3, 'z-index': 8 },
    },
  ];
}
function wrapLabel(label: string, max: number, measure: (s: string) => number) {
  const lines: string[] = [];
  let line = '';
  // 路径段和驼峰优先换行，超长单词才逐字符分割。原路径仍是唯一 id。
  for (const word of label.split(/(?<=\/|[-_])|(?<=[a-z])(?=[A-Z])/u)) {
    if (line && measure(line + word) > max) {
      lines.push(line);
      line = '';
    }
    for (const ch of word) {
      if (line && measure(line + ch) > max) {
        lines.push(line);
        line = '';
      }
      line += ch;
    }
  }
  return [...lines, line].join('\n');
}
function elements(
  scene: ReturnType<typeof chooseView>,
  geo: FileLayout,
  showRoot: boolean,
): cytoscape.ElementDefinition[] {
  const result: cytoscape.ElementDefinition[] = [];
  const names = displayNames(scene.nodes);
  const ctx = required(document.createElement('canvas').getContext('2d'));
  ctx.font = `600 ${geo.font}px system-ui`;
  for (const path of scene.nodes) {
    const [, accent, dark, light] = groups[groupFor(path)];
    const maxText = geo.size.width - 2 * geo.padding;
    const label = wrapLabel(names.get(path) ?? path, maxText - 3, (s) => ctx.measureText(s).width);
    result.push({
      group: 'nodes',
      data: {
        id: path,
        label,
        accent,
        fill: currentTheme() ? dark : light,
        font: geo.font,
        pad: geo.padding,
        maxText,
        w: maxText,
        h: geo.size.height - 2 * geo.padding,
      },
      position: geo.nodes.get(path),
      classes: showRoot && path === scene.pivot ? 'focus' : '',
    });
  }
  for (const [i, edge] of scene.edges.entries()) {
    const { from, to } = edge;
    const points = required(geo.routes.get(edge.key));
    const offset = (node: string, point: (typeof points)[number]) => {
      const origin = required(geo.nodes.get(node));
      return `${point.x - origin.x}px ${point.y - origin.y}px`;
    };
    const { weights, distances } = edgeSegments(points);
    const end = required(points.at(-1));
    // 起止点也来自 ELK；不把已有正交路线重新连到节点中心。拖动期间切换实时 taxi。
    result.push({
      group: 'edges',
      data: {
        id: `dep${i}`,
        source: from,
        target: to,
        key: edge.key,
        label: edgeTitle(edge),
        start: offset(from, points[0]),
        end: offset(to, end),
        weights: weights.join(' '),
        distances: distances.join(' '),
      },
      classes: [
        weights.length ? 'ported bends' : 'ported',
        Math.abs(end.x - points[0].x) > 105 ? 'roomy' : '',
        edge.declarations.every((d) => d.typeOnly) ? 'types' : '',
        edge.declarations.some((d) => d.kind === 're-export') ? 'exports' : '',
      ].join(' '),
    });
  }
  return result;
}

const textButton = (id: string, title: string) =>
  `<button type="button" data-action="${id}">${title}</button>`;
function controlStrip(topic: boolean) {
  return `<header class="dep-header"><span>${icon('tree', 17)} 文件依赖</span><span class="dep-count" aria-live="polite"></span></header>
 <div class="dep-bar"><div class="dep-find"><label>${icon('search', 16)}<input type="search" autocomplete="off" aria-label="搜索依赖" placeholder="文件名、路径、符号或编号"></label><div class="dep-matches" hidden></div></div>
 <div class="dep-modes" role="group" aria-label="探索范围">${modes.map((m) => `<button data-mode="${m}" type="button" title="${{ overview: '入口及代表性依赖', all: topic ? '本专题全部精选文件' : '当前文件全部一跳及已展开关系', near: '当前节点的直接邻居', up: '直接引用当前文件的上游', down: '当前文件直接依赖的下游' }[m]}">${views[m]}</button>`).join('')}</div>
 <div class="dep-ops">${action('filters', 'layers', '筛选依赖') + action('less', 'minus', '缩小依赖图') + action('more', 'plus', '放大依赖图') + action('layout', 'sliders', '重新布局') + action('fit', 'target', '适配视图') + action('restore', 'restore', '恢复初始视图') + action('full', 'expand', '全屏')}</div></div>
 <div class="dep-filters" hidden>
 <label>声明 <select class="dep-flavor"><option value="all">全部声明</option><option value="value">值导入</option><option value="type">类型导入</option><option value="mixed">混合导入</option><option value="re-export">再导出</option></select></label>
 <label><input class="dep-type" type="checkbox" checked> 包含纯类型</label>
 <label ${topic ? 'hidden' : ''}><input class="dep-external" type="checkbox"> 显示外部包</label>
 <label ${topic ? 'hidden' : ''}>搜索范围 <select class="dep-kind"><option value="all">全部文件</option><option value="source">源码</option><option value="test">测试</option><option value="tooling">脚本</option><option value="support">配置与文档</option></select></label>
 ${textButton('reset', '重置筛选')}</div>
 <div class="dep-stage"><div class="dep-canvas" tabindex="0" role="group" aria-label="文件直接依赖图，可用下方列表选择节点和关系"></div>
 <div class="dep-loading" role="status">正在排列文件与导入关系…</div>
 <div class="dep-hint"><span class="dep-scale"></span> · <span class="dep-instruction">拖动平移 · 点选文件或连线</span></div></div>
 <section class="dep-detail" aria-live="polite" hidden></section>
 <div class="dep-footer"><div class="dep-groups" role="group" aria-label="按职责折叠或展开"></div>
 <div class="dep-caption"></div></div>
 <details class="dep-relations"><summary>文件与导入明细</summary><div class="dep-chips"></div><div class="dep-rows"></div></details>`;
}
export async function launchExplorer(
  host: HTMLElement,
  options: ExplorerOptions,
  own: (cleanup: () => void) => void,
) {
  const { inventory, doc, documents, readings } = options;
  const topic = !!doc;
  const index = buildIndex(inventory, documents);
  const pairs = doc ? topicPairs(index, doc) : undefined;
  const roles = new Map(readings.map((r) => [r.path, r.role]));
  // 优先读此版专题的人工职责说明。旧快照没有新表格时，保留该版逐文件审阅结果。
  for (const page of [...documents, ...(doc ? [doc] : [])]) {
    if (page.metadata.viewType === 'file-dependency') {
      for (const hit of page.body.matchAll(/^\| [^|]+ \| \x60([^\x60]+)\x60　([^|]+) \|$/gmu)) {
        roles.set(hit[1], hit[2].replaceAll('\x60', ''));
      }
    }
  }
  let root = doc ? topicEntry(doc) : options.root;
  let autoView = topic;
  let solo: string | undefined;
  let mode: Mode = topic ? 'all' : 'overview';
  let focus = root,
    selected: string | undefined,
    selectedPair: Pair | undefined;
  let expanded: string[] = [],
    shown: string[] = [],
    folded: Group[] = [];
  let ticket = 0,
    closed = false;
  const derive = () =>
    chooseView(index, {
      root,
      mode,
      pairs,
      expanded,
      shown,
      folded,
      anchor: focus,
      solo,
      narrow: host.clientWidth < 540,
      types: types.checked,
      external: external.checked,
      binding: flavor.value,
    });
  host.classList.add('dep-explorer');
  host.innerHTML = controlStrip(topic);
  if (doc?.diagrams[0]) {
    host.insertAdjacentHTML(
      'beforeend',
      `<details class="dep-source"><summary>查看静态图源</summary><pre><code>${h(doc.diagrams[0].source)}</code></pre></details>`,
    );
  }
  host.dataset.edges = doc?.rows.map((row) => row.id).join(' ') ?? '';
  const el = <T extends HTMLElement = HTMLElement>(s: string) => required(host.querySelector<T>(s));
  const control = (s: string) => el<HTMLButtonElement>(`[data-action="${s}"]`);
  const field = el<HTMLInputElement>('.dep-find input'),
    results = el('.dep-matches'),
    detail = el('.dep-detail'),
    loading = el('.dep-loading'),
    canvas = el('.dep-canvas'),
    types = el<HTMLInputElement>('.dep-type'),
    external = el<HTMLInputElement>('.dep-external'),
    flavor = el<HTMLSelectElement>('.dep-flavor'),
    kind = el<HTMLSelectElement>('.dep-kind');
  const initial = paramsOf();
  // 聚焦一条边只改变显示范围。展开时还给读者进入局部图之前的缩放和中心。
  let prior = initial.has('solo') ? (initial.get('prior') ?? undefined) : undefined;
  let restorePrior = false;
  const camera = () => {
    const { x1, x2, y1, y2 } = cy.extent();
    return [
      cy.zoom().toFixed(4),
      String(Math.round((x1 + x2) / 2)),
      String(Math.round((y1 + y2) / 2)),
    ];
  };
  const allowed = pairs ? new Set(pairs.flatMap((e) => [e.from, e.to])) : undefined;
  const pathOK = (p: string) =>
    allowed ? allowed.has(p) : index.files.has(p) || (external.checked && index.incident.has(p));
  const paths = (s: string) => (initial.get(s) ?? '').split('|').filter(pathOK);
  const initialRoot = root;
  let starting = true;
  const view = initial.get('view');
  const rel = initial.get('rel');
  if (!initial.has('edge') && (view || rel || initial.has('node'))) {
    external.checked = !topic && initial.has('external');
    types.checked = !initial.has('values');
    const kind = initial.get('binding');
    if (kind && Array.from(flavor.options).some((o) => o.value === kind)) {
      flavor.value = kind;
    }
    if (view && modes.includes(view as Mode)) {
      mode = view as Mode;
    }
    focus = paths('pivot')[0] ?? root;
    selected = paths('node')[0];
    expanded = paths('expand');
    shown = paths('show');
    folded = (Object.keys(groups) as Group[]).filter((g) =>
      initial.get('fold')?.split('|').includes(g),
    );
    selectedPair = rel
      ? (pairs ?? [...index.pairs.values()]).find(
          (e) => e.refs.some((r) => r.id === rel) || e.key === rel,
        )
      : undefined;
    if (selectedPair && !view && topic && host.clientWidth < 540) {
      selectPairScope(selectedPair);
    }
    solo = initial.has('solo') ? selectedPair?.key : undefined;
    autoView = false;
  }
  let scene = derive();
  const { default: cytoscape } = await import('cytoscape');
  if (!host.isConnected) {
    return;
  }
  const cy = cytoscape({
    container: canvas,
    elements: [],
    layout: { name: 'preset' },
    style: graphStyles(),
    minZoom: 0.06,
    maxZoom: 3.6,
    // 指针滚轮交给正文。触控设备额外支持双指缩放。
    userZoomingEnabled: matchMedia('(pointer:coarse)').matches,
    autounselectify: true,
    boxSelectionEnabled: false,
    selectionType: 'single',
    pixelRatio: 'auto',
  });
  let pendingSave = 0;
  function recordCanvas() {
    if (closed || starting || host.dataset.ready !== 'true' || !host.isConnected) {
      return;
    }
    const [z, cx, cyCenter] = camera();
    const locationOfPair = selectedPair?.refs[0]?.id ?? selectedPair?.key;
    replaceReading(
      {
        view: mode,
        solo: solo ? '1' : undefined,
        rel: locationOfPair,
        node: selected,
        pivot: focus === root ? undefined : focus,
        expand: expanded.join('|'),
        show: shown.join('|'),
        fold: folded.join('|'),
        external: external.checked ? '1' : undefined,
        values: types.checked ? undefined : '1',
        binding: flavor.value === 'all' ? undefined : flavor.value,
        z,
        cx,
        cy: cyCenter,
        prior: solo ? prior : undefined,
        edge: undefined,
        at: undefined,
        section: undefined,
      },
      topic ? undefined : `#/files/${encodeURIComponent(root)}`,
    );
  }
  // 不在每次平移时生成新的浏览历史。缩放、选择、局部展开都属于同一次阅读。
  function scheduleView() {
    if (starting || closed || host.dataset.ready !== 'true' || pendingSave) {
      return;
    }
    pendingSave = requestAnimationFrame(() => {
      pendingSave = 0;
      recordCanvas();
    });
  }
  function restoreCamera() {
    const [z, x, y] =
      restorePrior && prior
        ? prior.split(',').map(Number)
        : ['z', 'cx', 'cy'].map((k) => Number(initial.get(k)));
    if (
      !Number.isFinite(z) ||
      z < cy.minZoom() ||
      z > cy.maxZoom() ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }
    const b = cy.elements().boundingBox({ includeLabels: false, includeOverlays: false });
    const safeX = Math.min(b.x2, Math.max(b.x1, x)),
      safeY = Math.min(b.y2, Math.max(b.y1, y));
    cy.viewport({
      zoom: z,
      pan: { x: cy.width() / 2 - safeX * z, y: cy.height() / 2 - safeY * z },
    });
  }
  let lastHeight = canvas.clientHeight;
  const resize = new ResizeObserver(() => {
    if (!closed && host.isConnected) {
      const w = host.clientWidth,
        h = canvas.clientHeight;
      const changedWidth = Math.abs(w - lastWidth) > 12;
      if (changedWidth || Math.abs(h - lastHeight) > 12) {
        lastWidth = w;
        lastHeight = h;
        if (changedWidth) {
          void refresh();
        } else if (host.dataset.ready === 'true') {
          // 全屏查看详情、收放筛选栏时画布高度会变化，不能沿用旧视口的边界。
          adapt();
        }
      }
    }
  });
  let lastWidth = host.clientWidth;
  const themeWatch = new MutationObserver(() => {
    if (!closed) {
      cy.style(graphStyles());
      cy.nodes().forEach((n) => {
        const [, , dark, light] = groups[groupFor(n.id())];
        n.data('fill', currentTheme() ? dark : light);
      });
    }
  });
  themeWatch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  resize.observe(canvas);
  const abort = new AbortController();
  own(() => {
    closed = true;
    ticket++;
    abort.abort();
    cancelAnimationFrame(pendingSave);
    themeWatch.disconnect();
    resize.disconnect();
    cy.destroy();
  });
  const lookup = (key: string) => scene.edges.find((e) => e.key === key);
  const inspect = (path: string) => {
    if (index.files.has(path.split('#')[0])) {
      options.source(path);
    }
  };
  function zoom(by: number) {
    cy.zoom({ level: cy.zoom() * by, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }
  function indicator() {
    const pct = Math.round(cy.zoom() * 100);
    el('.dep-scale').textContent = `${pct}%`;
    host.dataset.zoom = String(pct);
  }
  cy.on('zoom', indicator);
  let frame = 0;
  // 「隐藏」针对当前筛选范围；另报屏内完整可见量，避免把已加载但需平移的文件算作已读。
  function countVisible() {
    frame = 0;
    if (closed || !host.isConnected) {
      return;
    }
    const visible = cy.nodes().filter((n) => {
      const b = n.renderedBoundingBox({ includeLabels: false, includeOverlays: false });
      return b.x1 >= 0 && b.y1 >= 0 && b.x2 <= cy.width() && b.y2 <= cy.height();
    });
    const clipped = cy.nodes().length - visible.length;
    const line = el('.dep-instruction');
    if (!clipped) {
      line.textContent = '拖动平移 · 点选文件或连线';
      return;
    }
    const ids = new Set(visible.map((n) => n.id()));
    const seen = cy
      .edges()
      .filter((e) => ids.has(e.source().id()) && ids.has(e.target().id())).length;
    line.textContent = visible.length
      ? `完整显示 ${visible.length} 文件 · ${seen} 关系 · 拖动或适配`
      : '节点超出视口 · 拖动或适配';
  }
  function whenMoved() {
    if (!frame && !closed) {
      frame = requestAnimationFrame(countVisible);
    }
  }
  cy.on('viewport dragfree', whenMoved);
  own(() => cancelAnimationFrame(frame));
  function adapt(fitAll = false) {
    if (!cy.nodes().length) {
      return;
    }
    cy.resize();
    host.style.setProperty('--canvas-h', `${canvas.clientHeight}px`);
    const bounds = cy.elements().boundingBox({ includeLabels: false, includeOverlays: false });
    const margin = host.clientWidth < 540 ? 10 : 14;
    const fit = Math.min(
      (cy.width() - margin * 2) / Math.max(bounds.w, 1),
      (cy.height() - margin * 2 - 24) / Math.max(bounds.h, 1),
    );
    const lower = fitAll ? 0.065 : host.clientWidth < 540 ? 0.89 : 0.8;
    const z = fit >= lower - 0.022 ? Math.min(1.08, fit) : lower;
    const selectedNode = cy.getElementById(selected ?? scene.pivot);
    const clampCenter = (min: number, max: number, focus: number, extent: number) => {
      const radius = (extent / 2 - margin) / z;
      return max - min <= 2 * radius
        ? (min + max) / 2
        : Math.max(min + radius, Math.min(max - radius, focus));
    };
    const center = {
      x: clampCenter(bounds.x1, bounds.x2, selectedNode.position()?.x ?? bounds.x1, cy.width()),
      y: clampCenter(
        bounds.y1,
        bounds.y2,
        selectedNode.position()?.y ?? bounds.y1,
        cy.height() - 24,
      ),
    };
    cy.viewport({
      zoom: z,
      pan: { x: cy.width() / 2 - center.x * z, y: (cy.height() - 22) / 2 - center.y * z },
    });
    indicator();
    whenMoved();
  }
  function revealFile(path: string) {
    const n = cy.getElementById(path);
    if (!n.length) {
      return;
    }
    const box = n.renderedBoundingBox({ includeLabels: false, includeOverlays: false });
    if (box.x1 < 4 || box.x2 > cy.width() - 4 || box.y1 < 4 || box.y2 > cy.height() - 4) {
      cy.center(n);
    }
  }
  function controls() {
    const totalFiles = scene.totalNodes,
      totalEdges = scene.totalEdges;
    const count = el('.dep-count');
    count.innerHTML = `<span>${scene.nodes.length} 个文件 · ${scene.edges.length} 条关系</span><span>隐藏 ${scene.hiddenNodes} 个文件 · ${scene.hiddenEdges} 条关系</span>`;
    count.title = `范围内共 ${totalFiles} 个文件、${totalEdges} 条直接关系。隐藏 ${scene.hiddenNodes} 个文件、${scene.hiddenEdges} 条关系。`;
    host.dataset.files = String(scene.nodes.length);
    host.dataset.relations = String(scene.edges.length);
    host.dataset.mode = mode;
    host.dataset.relation = selectedPair?.refs[0]?.id ?? '';
    const global =
      pairs ?? (index.incident.get(focus) ?? []).filter((e) => external.checked || !e.external);
    host.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      const m = btn.dataset.mode;
      btn.setAttribute('aria-pressed', String(m === mode));
      btn.disabled = !!(
        (m === 'up' && !global.some((e) => e.to === focus)) ||
        (m === 'down' && !global.some((e) => e.from === focus))
      );
    });
    const names = displayNames(scene.nodes);
    const paths = new Set([scene.pivot, ...scene.scope.flatMap((p) => [p.from, p.to])]);
    const categories = [...new Set([...paths].map(groupFor))];
    el('.dep-groups').innerHTML = categories
      .map((g) => {
        const [name, color] = groups[g];
        const available = [...paths].filter((p) => groupFor(p) === g);
        const drawn = scene.nodes.filter((p) => groupFor(p) === g).length;
        const dormant =
          mode === 'overview' &&
          !drawn &&
          !folded.includes(g) &&
          flavor.value === 'all' &&
          types.checked &&
          scene.scope.some(
            (e) => [e.to, e.from].includes(root) && groupFor(otherEnd(e, root)) === g,
          );
        const off = folded.includes(g) || dormant;
        const n = [...paths].filter((p) => groupFor(p) === g && p !== scene.pivot).length;
        return `<button data-group="${g}" data-reveal="${dormant}" type="button" title="${n ? (off ? '展开这一组' : '折叠这一组，保留焦点文件') : '当前焦点'}" aria-pressed="${!off}" ${!n ? 'disabled' : ''}><i style="--tone:${color}"></i>${name}${!topic ? `<small aria-hidden="true">${drawn}/${available.length}</small>` : ''}</button>`;
      })
      .join('');
    const remaining = scene.scope.filter(
      (p) =>
        !scene.edges.some((x) => x.key === p.key) &&
        [p.from, p.to].includes(root) &&
        !folded.includes(groupFor(otherEnd(p, root))),
    );
    const msg = topic
      ? mode === 'overview' && scene.hiddenNodes
        ? `从 ${h(names.get(root) ?? filename(root))} 开始，切换「全图」查看全部精选关系。`
        : '箭头指向被依赖的文件，虚线只含类型。点击图例折叠分组。'
      : `中心 · ${h(scene.pivot)} ｜ 虚线只含类型，紫线含再导出。`;
    el('.dep-caption').innerHTML =
      `<span>${msg}</span>${mode === 'overview' && remaining.length && !folded.length && types.checked && flavor.value === 'all' ? textButton('more-neighbors', '再展开一组') : ''}${expanded.length || shown.length || folded.length ? textButton('restart', '收起展开项') : ''}`;
    el('.dep-chips').innerHTML = scene.nodes
      .map((p, i) => `<button data-node="${i}">${h(names.get(p))}</button>`)
      .join('');
    el('.dep-rows').innerHTML =
      scene.edges
        .map(
          (edge, i) =>
            `<button class="dep-row" type="button" data-edge="${i}"><span>${h(edge.from)}</span>${icon('arrow', 14)}<span>${h(edge.to)}</span><small>${edgeTitle(edge)} · L${edge.declarations.map((e) => e.line).join(', ')} ${edge.refs.map((r) => r.id).join(' ')}</small></button>`,
        )
        .join('') || '<p>当前筛选没有可展示的直接依赖。可重置筛选或选择其他文件。</p>';
  }
  function otherEnd(e: Pair, path: string) {
    return e.to === path ? e.from : e.to;
  }
  function actionButtons() {
    return `<div class="dep-detail-actions">${action('close', 'close', '关闭详情')}</div>`;
  }
  function nodeDetail(path: string) {
    detail.scrollTop = 0;
    const file = index.files.get(path);
    const links = (pairs ?? index.incident.get(path) ?? []).filter(
      (e) => (e.from === path || e.to === path) && (external.checked || !e.external),
    );
    const matches = documents
      .filter(
        (d) => d.metadata.viewType !== 'file-dependency' && d.metadata.sourcePaths.includes(path),
      )
      .sort((a, b) => {
        const score = (d: AtlasDocument) =>
          Number(d.metadata.topic === doc?.metadata.topic) * 10 +
          Number(d.metadata.viewType === 'call-flow') * 4 +
          Number(d.body.includes(path)) * 2 +
          Number(d.path.includes('call-flow'));
        return score(b) - score(a);
      });
    const linksByPath = new Set(
      links.flatMap((e) =>
        e.declarations.flatMap((d) =>
          (d.members ?? []).filter((_m) => e.to === path).map((m) => m.name),
        ),
      ),
    );
    const self = filename(path).replace(/\.ts$/u, '');
    const symbols = [
      ...new Set([
        ...(file?.symbols ?? []).filter(
          (n) =>
            n === self ||
            (n.startsWith(`${self}.`) && /\.(run|build|execute|chatWithTools|compile)$/u.test(n)),
        ),
        ...(file?.symbols ?? []).filter((n) =>
          /^(?:handle|create|execute|run|check|resolve)[A-Z]/u.test(n),
        ),
        ...(file?.symbols ?? []).filter((n) => linksByPath.has(n)),
        ...(file?.symbols ?? []).filter((n) => n.includes('.') || /^[A-Z]/u.test(n)),
        ...(file?.symbols ?? []),
      ]),
    ];
    const role = file
      ? (roles.get(path) ??
        (file.kind === 'test'
          ? '测试文件。选择源码定位查看本版记录的断言。'
          : '当前采样只有文件信息，未登记职责。'))
      : '只展示外部包的导入边界，不推断该包内部实现。';
    detail.innerHTML = `${actionButtons()}<small>${groups[groupFor(path)][0]} · ${topic ? '专题内' : external.checked ? '含外部' : '仓内'}上游 ${links.filter((e) => e.to === path).length} / 下游 ${links.filter((e) => e.from === path).length}</small>
   <h3>${h(filename(path))}</h3><code>${h(path)}</code><p>${h(role)}</p>
   ${
     symbols.length
       ? `<div><b>主要符号</b> ${symbols
           .slice(0, 6)
           .map((s) => `<code>${h(s)}</code>`)
           .join(' ')}</div>`
       : ''
   }
   <div class="dep-detail-links">${file ? textButton('source', '源码定位') : ''}${!topic && file ? textButton('expand', '展开此文件') : ''}
   ${file ? `<a href="#/files/${encodeURIComponent(path)}">以此为中心 ↗</a>` : ''}
   ${matches
     .slice(0, 3)
     .map((d) => `<a href="${docRoute(d.id)}">${h(d.metadata.title)} ↗</a>`)
     .join('')}</div>
    <details class="dep-linked"><summary>关联文件 · ${links.length}</summary>${links.map((e) => `<button type="button" data-key="${h(e.key)}">${e.from === path ? '→' : '←'} ${h(otherEnd(e, path))}</button>`).join('') || '没有直接关系'}</details>`;
    detail.hidden = false;
  }
  function edgeDetail(edge: Pair) {
    detail.scrollTop = 0;
    const names = displayNames([...new Set([edge.from, edge.to, ...scene.nodes])]);
    const reverse = index.pairs.get(pairKey(edge.to, edge.from));
    const inbound = reverse
      ? `<a href="#/files/${encodeURIComponent(reverse.from)}?view=down&rel=${encodeURIComponent(reverse.key)}">核对反向引用 · L${reverse.declarations[0].line} ↗</a>`
      : '本版库存未解析到反向直接引用。';
    const related = [...(index.companions.get(edge.key) ?? [])].sort(
      (a, b) => Number(b.topic === doc?.metadata.topic) - Number(a.topic === doc?.metadata.topic),
    );
    detail.innerHTML = `${actionButtons()}<small>直接依赖 · ${edgeTitle(edge)} · ${edge.declarations.length} 处声明</small><h3>${h(names.get(edge.from))} → ${h(names.get(edge.to))}</h3>
    <div class="dep-paths"><button data-end="from">${h(edge.from)}</button> → <button data-end="to">${h(edge.to)}</button></div>
    ${edge.declarations.map((e) => `<div class="dep-declaration"><button data-ref="${h(e.from)}#L${e.line}" title="查看来源并复制行号">L${e.line}${e.endLine && e.endLine !== e.line ? `–${e.endLine}` : ''}${e.column ? ` · 列 ${e.column}` : ''}</button> <b>${declarationTitle(e)}</b> <code>${h(e.specifier)}</code><p>${h(memberNames(e))}</p></div>`).join('')}
    <div class="dep-detail-links">${edge.refs.map((r) => (doc && doc.id === r.doc ? `<button data-proof="${h(r.id)}">定位证据 · ${h(r.id)} ↓</button>` : `<a href="${docRoute(r.doc, undefined, r.id)}">专题 ${h(r.topic)} · ${h(r.id)} ↗</a>`)).join('') || '<span>库存直接导入，未收录为专题关系。</span>'}
    ${textButton('isolate', solo ? '恢复其他关系' : '只看这条边')}${textButton('row', '定位导入明细')}</div>
    ${related.length ? `<div class="dep-follow"><b>同一文件对的调用页依据</b>${related.map((r) => `<a title="${h(r.claim)}" href="${docRoute(r.doc, undefined, r.id)}">${h(r.id)} · ${h(r.symbols)} ↗</a>`).join('')}</div>` : ''}<div class="dep-follow"><span>${inbound}</span><span>引用方消费目标模块的声明。通过宿主注入的协作需另看调用页。</span></div>`;
    detail.hidden = false;
  }
  function highlight() {
    cy.elements().removeClass('muted-path chosen route');
    if (selectedPair) {
      const edge = cy.edges().filter((e) => e.data('key') === selectedPair?.key);
      if (edge.length) {
        const neighborhood = edge.union(edge.connectedNodes());
        cy.elements().difference(neighborhood).addClass('muted-path');
        edge.addClass('chosen');
        edge.connectedNodes().addClass('chosen');
        if (
          edge.renderedBoundingBox().x1 < 0 ||
          edge.renderedBoundingBox().x2 > cy.width() ||
          edge.renderedBoundingBox().y1 < 0 ||
          edge.renderedBoundingBox().y2 > cy.height()
        ) {
          cy.center(neighborhood);
        }
      }
      edgeDetail(selectedPair);
    } else if (selected) {
      const n = cy.getElementById(selected);
      cy.elements().difference(n.closedNeighborhood()).addClass('muted-path');
      n.connectedEdges().addClass('route');
      n.addClass('chosen');
      revealFile(selected);
      nodeDetail(selected);
    } else {
      detail.hidden = true;
      detail.replaceChildren();
    }
    host.querySelectorAll<HTMLElement>('.dep-row').forEach((item, i) => {
      item.classList.toggle('picked', scene.edges[i]?.key === selectedPair?.key);
    });
  }
  function pickNode(path: string) {
    autoView = false;
    selected = path;
    focus = path;
    selectedPair = undefined;
    if (solo) {
      solo = undefined;
      void refresh();
      return;
    }
    controls();
    highlight();
    detail.scrollIntoView({ block: 'nearest' });
    recordCanvas();
  }
  function pickEdge(e: Pair) {
    autoView = false;
    selectedPair = e;
    selected = undefined;
    controls();
    highlight();
    detail.scrollIntoView({ block: 'nearest' });
    recordCanvas();
  }
  function clearSelection() {
    const isolated = solo;
    solo = undefined;
    selected = undefined;
    selectedPair = undefined;
    focus = scene.pivot;
    if (isolated) {
      void refresh();
      return;
    }
    highlight();
    controls();
    recordCanvas();
  }
  async function refresh() {
    const active = ++ticket;
    if (autoView) {
      mode = 'all';
    }
    if (!external.checked && !index.files.has(focus)) {
      focus = root;
      selected = undefined;
    }
    scene = derive();
    if (selected && !scene.nodes.includes(selected)) {
      selected = undefined;
      focus = scene.pivot;
    }
    if (selectedPair) {
      selectedPair = lookup(selectedPair.key);
      if (!selectedPair) {
        solo = undefined;
      }
    }
    controls();
    loading.hidden = false;
    host.dataset.ready = 'pending';
    try {
      const view = { width: canvas.clientWidth, height: canvas.clientHeight };
      let geo = await layoutFiles(scene.nodes, scene.edges, view);
      if (closed || active !== ticket || !host.isConnected) {
        return;
      }
      const small = view.width < 540;
      const fit = Math.min(
        (view.width - (small ? 26 : 34)) / geo.box.width,
        (view.height - (small ? 50 : 58)) / geo.box.height,
      );
      if (autoView && fit < (small ? 0.91 : 0.797)) {
        // 先排完整专题，确实无法按可读字号放下时才从入口阅读。全图和证据表始终保留全部关系。
        mode = 'overview';
        scene = derive();
        controls();
        geo = await layoutFiles(scene.nodes, scene.edges, view);
      }
      if (closed || active !== ticket || !host.isConnected) {
        return;
      }
      cy.batch(() => {
        cy.elements().remove();
        cy.add(elements(scene, geo, !topic || mode !== 'all'));
      });
      cy.resize();
      adapt();
      if (starting || restorePrior) {
        restoreCamera();
        if (restorePrior) {
          prior = undefined;
          restorePrior = false;
        }
      }
      highlight();
      host.dataset.font = String(geo.font);
      host.dataset.relation = selectedPair?.refs[0]?.id ?? '';
      // 将实际绘制的几何结果与 ELK 输出分开记录，捕获批量装载、缩放或样式引入的偏差。
      host.dataset.clipped = String(
        cy.nodes().filter((n) => {
          const b = n.renderedBoundingBox({ includeLabels: true, includeOverlays: false });
          return b.x1 < 0 || b.x2 > cy.width() || b.y1 < 0 || b.y2 > cy.height();
        }).length,
      );
      host.dataset.bends = String(cy.edges('.bends').length);
      const routes = cy
        .edges()
        .map((e) => [e.sourceEndpoint(), ...(e.segmentPoints() ?? []), e.targetEndpoint()]);
      host.dataset.crossings = String(routeCrossings(routes));
      host.dataset.textOverflow = String(
        cy.nodes().filter((n) => {
          const box = n.boundingBox({ includeLabels: false, includeOverlays: false });
          const labeled = n.boundingBox({ includeLabels: true, includeOverlays: false });
          return labeled.w > box.w + 2 || labeled.h > box.h + 2;
        }).length,
      );
      host.dataset.diagonal = String(
        routes.filter((points) => {
          return points
            .slice(1)
            .some(
              (p, i) => Math.min(Math.abs(points[i].x - p.x), Math.abs(points[i].y - p.y)) > 0.5,
            );
        }).length,
      );
      host.dataset.ready = 'true';
      if (!starting) {
        recordCanvas();
      }
      loading.hidden = true;
    } catch (err: unknown) {
      if (closed || active !== ticket) {
        return;
      }
      cy.elements().remove();
      host.dataset.ready = 'error';
      loading.textContent = `布局未完成，可使用下方导入明细。${err instanceof Error ? h(err.message) : '请重新布局'}`;
    }
  }

  function resetFilters() {
    folded = [];
    types.checked = true;
    flavor.value = 'all';
    kind.value = 'all';
    external.checked = false;
  }
  function clean() {
    solo = undefined;
    selectedPair = undefined;
    selected = undefined;
    focus = root;
    expanded = [];
    shown = [];
    folded = [];
  }
  // 手机不能把五层全图缩成微缩图。证据命中时只看较小一侧的直接引用，始终包含所选的真实边。
  function selectPairScope(pair: Pair) {
    if (pairs && host.clientWidth < 540) {
      const outgoing = pairs.filter((e) => e.from === pair.from).length;
      const incoming = pairs.filter((e) => e.to === pair.to).length;
      mode = outgoing <= incoming ? 'down' : 'up';
      focus = mode === 'down' ? pair.from : pair.to;
    } else {
      mode = topic ? 'all' : 'overview';
      focus = root;
    }
    selectedPair = pair;
    shown = topic ? [] : [pair.from, pair.to];
  }
  function search() {
    const hits = findMatches(index, field.value, pairs, kind.value);
    results.hidden = false;
    results.innerHTML =
      `<small>${hits.length} 项匹配${hits.length > 30 ? '，请继续输入以缩小范围' : ''}</small>` +
      hits
        .slice(0, 30)
        .map(
          (item, i) =>
            `<button type="button" data-hit="${i}"><b>${h(item.label)}</b><small>${h(item.sub)}</small></button>`,
        )
        .join('');
    results.querySelectorAll<HTMLButtonElement>('[data-hit]').forEach((btn, i) => {
      btn.onclick = () => {
        autoView = false;
        const hit = hits[i];
        field.value = '';
        results.hidden = true;
        resetFilters();
        clean();
        if (hit.path) {
          if (!topic) {
            root = hit.path;
            mode = 'overview';
          } else {
            mode = host.clientWidth < 540 ? 'near' : 'all';
          }
          focus = hit.path;
          selected = hit.path;
        } else if (hit.edge) {
          if (!topic) {
            root = hit.edge.from;
            external.checked = hit.edge.external;
          }
          if (topic && lookup(hit.edge.key) && mode === 'all') {
            selectedPair = hit.edge;
          } else {
            selectPairScope(hit.edge);
          }
        }
        void refresh().then(() => {
          if (!closed && !detail.hidden) {
            detail.scrollIntoView({ block: 'nearest' });
          }
        });
      };
    });
  }
  field.oninput = search;
  field.onfocus = search;
  field.onclick = () => {
    if (results.hidden) {
      search();
    }
  };
  host.querySelector('.dep-find')?.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    if (e.key === 'Escape') {
      results.hidden = true;
      field.blur();
      e.stopPropagation();
      return;
    }
    const entries = Array.from(results.querySelectorAll('button'));
    if (e.key === 'Enter' && e.target === field) {
      e.preventDefault();
      entries[0]?.click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const position =
        (e.target instanceof HTMLButtonElement ? entries.indexOf(e.target) : -1) +
        (e.key === 'ArrowDown' ? 1 : -1);
      (entries[position] ?? field).focus();
    }
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target instanceof Element && !e.target.closest('.dep-find')) {
        results.hidden = true;
      }
    },
    { signal: abort.signal },
  );
  host.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Element && !e.relatedTarget.closest('.dep-find')) {
      results.hidden = true;
    }
  });
  kind.onchange = () => {
    field.focus();
    search();
  };
  types.onchange =
    external.onchange =
    flavor.onchange =
      () => {
        void refresh();
      };
  const showPair = async (pair: Pair) => {
    autoView = false;
    if (!lookup(pair.key)) {
      clean();
      resetFilters();
      if (!topic) {
        root = pair.from;
        focus = root;
        external.checked = pair.external;
      }
      selectPairScope(pair);
      await refresh();
      if (!closed) {
        detail.scrollIntoView({ block: 'nearest' });
      }
    } else {
      pickEdge(lookup(pair.key) ?? pair);
    }
  };
  const changeFull = () => {
    const full = document.fullscreenElement === host || host.classList.contains('dep-expanded');
    const btn = control('full');
    btn.title = full ? '退出全屏' : '全屏';
    btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = icon(full ? 'shrink' : 'expand', 16);
    cy.resize();
    adapt();
  };
  document.addEventListener('fullscreenchange', changeFull, { signal: abort.signal });
  async function exitFull() {
    if (document.fullscreenElement === host) {
      await document.exitFullscreen();
    }
    if (host.classList.contains('dep-expanded')) {
      host.classList.remove('dep-expanded');
      changeFull();
    }
  }
  host.addEventListener('atlas-focus', (event) => {
    const id = (event as CustomEvent<string>).detail;
    const e = pairs?.find((edge) => edge.refs.some((ref) => ref.id === id));
    if (e) {
      void showPair(e);
    }
  });
  const focusMode = (target: Mode) => {
    if (target === 'all' || target === 'overview') {
      focus = root;
      shown = [];
      if (target === 'overview') {
        expanded = [];
      }
      folded = [];
      selected = undefined;
    } else {
      expanded = [];
      selected = focus;
    }
    mode = target;
    selectedPair = undefined;
    void refresh();
  };
  const filters = el('.dep-filters');
  control('filters').setAttribute('aria-expanded', 'false');
  host.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const btn = event.target.closest<HTMLButtonElement>('button');
    if (!btn) {
      return;
    }
    const data = btn.dataset;
    if (data.mode || data.group) {
      solo = undefined;
    }
    if (data.mode || data.group || data.action === 'expand' || data.action === 'more-neighbors') {
      autoView = false;
    }
    if (data.mode) {
      focusMode(data.mode as Mode);
      return;
    }
    if (data.node) {
      pickNode(scene.nodes[Number(data.node)]);
      return;
    }
    if (data.edge) {
      pickEdge(scene.edges[Number(data.edge)]);
      return;
    }
    if (data.end && selectedPair) {
      pickNode(data.end === 'from' ? selectedPair.from : selectedPair.to);
      return;
    }
    if (data.ref) {
      void exitFull().then(() => inspect(data.ref ?? ''));
      return;
    }
    if (data.key) {
      const e = pairs?.find((p) => p.key === data.key) ?? index.pairs.get(data.key);
      if (e) {
        void showPair(e);
      }
      return;
    }
    if (data.proof) {
      recordCanvas();
      void exitFull().then(() => options.evidence(data.proof ?? ''));
      return;
    }
    if (data.group) {
      const group = data.group as Group;
      if (data.reveal === 'true') {
        const add = scene.scope.filter(
          (e) => [e.from, e.to].includes(root) && groupFor(otherEnd(e, root)) === group,
        );
        shown.push(...add.slice(0, 4).map((e) => otherEnd(e, root)));
      } else {
        folded = folded.includes(group) ? folded.filter((g) => g !== group) : [...folded, group];
      }
      void refresh();
      return;
    }
    switch (data.action) {
      case 'less':
        zoom(1 / 1.2);
        break;
      case 'more':
        zoom(1.2);
        break;
      case 'fit':
        adapt(true);
        break;
      case 'isolate':
        if (!solo) {
          prior = camera().join(',');
        } else {
          restorePrior = !!prior;
        }
        solo = solo ? undefined : selectedPair?.key;
        void refresh().then(() => {
          if (!closed) {
            canvas.scrollIntoView({ block: 'center' });
          }
        });
        break;
      case 'restore':
        root = initialRoot;
        clean();
        resetFilters();
        autoView = topic;
        mode = topic ? 'all' : 'overview';
        field.value = '';
        results.hidden = true;
        filters.hidden = true;
        control('filters').setAttribute('aria-expanded', 'false');
        void refresh().then(() => {
          if (!closed) {
            host.scrollIntoView({ block: 'start' });
          }
        });
        break;
      case 'layout':
        void refresh();
        break;
      case 'close':
        clearSelection();
        break;
      case 'source':
        void exitFull().then(() => inspect(focus));
        break;
      case 'filters':
        filters.hidden = !filters.hidden;
        btn.setAttribute('aria-expanded', String(!filters.hidden));
        break;
      case 'reset':
        resetFilters();
        void refresh();
        break;
      case 'restart':
        clean();
        mode = topic ? 'all' : 'overview';
        void refresh();
        break;
      case 'full': {
        if (host.classList.contains('dep-expanded') || document.fullscreenElement === host) {
          void exitFull();
          break;
        }
        const fallback = () => {
          host.classList.add('dep-expanded');
          changeFull();
        };
        if (!host.requestFullscreen) {
          fallback();
        } else {
          void host.requestFullscreen().catch(fallback);
        }
        break;
      }
      case 'expand': {
        if (!expanded.includes(focus)) {
          expanded.push(focus);
        }
        void refresh().then(() => {
          if (!closed) {
            host.scrollIntoView({ block: 'start' });
          }
        });
        break;
      }
      case 'more-neighbors': {
        const next = scene.scope
          .filter((e) => [e.from, e.to].includes(root) && !scene.nodes.includes(otherEnd(e, root)))
          .slice(0, 4);
        shown.push(...next.map((e) => otherEnd(e, root)));
        void refresh().then(() => {
          if (!closed) {
            host.scrollIntoView({ block: 'start' });
          }
        });
        break;
      }
      case 'row': {
        el<HTMLDetailsElement>('.dep-relations').open = true;
        el('.dep-row.picked').scrollIntoView({ block: 'center' });
        break;
      }
    }
  });
  cy.on('tap', 'node', (e) => {
    pickNode(e.target.id());
  });
  cy.on('tap', 'edge', (e) => {
    const pair = lookup(e.target.data('key'));
    if (pair) {
      pickEdge(pair);
    }
  });
  cy.on('tap', (e) => {
    if (e.target === cy) {
      clearSelection();
    }
  });
  cy.on('mouseover', 'edge', (e) => {
    e.target.addClass('hovered');
    const pair = lookup(e.target.data('key'));
    if (pair) {
      const marker = pair.refs[0]?.id ?? `L${pair.declarations[0].line}`;
      el('.dep-instruction').textContent = `${edgeTitle(pair)} · ${marker}`;
    }
  });
  cy.on('mouseout', 'edge', (e) => {
    e.target.removeClass('hovered');
    whenMoved();
  });
  cy.on('mouseover', 'node,edge', () => {
    canvas.style.cursor = 'pointer';
  });
  cy.on('mouseout', 'node,edge', () => {
    canvas.style.cursor = 'grab';
  });
  cy.on('drag', 'node', (e) => {
    // 拖动使 ELK 原始端口失效，仅对相邻边切回可随动的折线，重新布局时恢复真实端口。
    e.target.connectedEdges().removeClass('ported bends');
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      cy.zoom({
        level: cy.zoom() * Math.exp(-Math.max(-110, Math.min(110, event.deltaY)) * 0.003),
        renderedPosition: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      });
    },
    { passive: false, signal: abort.signal },
  );
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && host.classList.contains('dep-expanded')) {
      void exitFull();
      return;
    }
    if (e.target !== canvas) {
      return;
    }
    if (e.key === '+' || e.key === '=') {
      zoom(1.2);
    }
    if (e.key === '-') {
      zoom(1 / 1.2);
    }
    if (e.key === '0') {
      adapt(true);
    }
    if (e.key === 'Escape') {
      clearSelection();
    }
  });
  await refresh();
  if (closed || !host.isConnected) {
    return;
  }
  starting = false;
  cy.on('viewport dragfree', scheduleView);
  if (!initial.has('edge') && !initial.has('section')) {
    const returned = resumeReading();
    if (!returned && (selectedPair || selected || view)) {
      host.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    if (returned && (selectedPair || selected)) {
      const y = canvas.getBoundingClientRect().top;
      const marker = cy.elements('.chosen').renderedBoundingBox();
      if (y + marker.y1 < 72 || y + marker.y2 > innerHeight - 16) {
        canvas.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    }
  }
}
