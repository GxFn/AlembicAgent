import { readScale, relationLabel, sequenceSteps, splitEdgeLabel } from './guide';
import type { AtlasDocument } from './model';
import { icon } from './visuals';

let mermaidModule: Promise<typeof import('mermaid')['default']> | undefined;
function getMermaid() {
  mermaidModule ??= import('mermaid')
    .then(({ default: mermaid }) => {
      configureMermaid(mermaid);
      return mermaid;
    })
    .catch((error: unknown) => {
      mermaidModule = undefined;
      throw error;
    });
  return mermaidModule;
}

import {
  type Diagram,
  escapeHtml,
  type Inventory,
  type RenderReceipt,
  required,
  selectDependencyGraph,
} from './model';

function configureMermaid(mermaid: typeof import('mermaid')['default']) {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    sequence: {
      useMaxWidth: false,
      actorMargin: 18,
      mirrorActors: false,
      width: 116,
      height: 45,
      diagramMarginX: 15,
      messageMargin: 23,
    },
    fontFamily: 'Arial, PingFang SC, Microsoft YaHei, sans-serif',
    themeVariables: {
      primaryColor: '#e6f0ec',
      primaryTextColor: '#193b32',
      primaryBorderColor: '#75998b',
      lineColor: '#6b7d75',
      fontSize: '16px',
      actorBkg: '#e5f2ee',
      actorBorder: '#49816e',
      actorTextColor: '#193e37',
      actorLineColor: '#93b7ac',
      signalColor: '#386e62',
      signalTextColor: '#22483d',
      edgeLabelBackground: '#faf9f5',
    },
    flowchart: {
      htmlLabels: false,
      curve: 'linear',
      nodeSpacing: 20,
      rankSpacing: 20,
      padding: 12,
    },
    suppressErrorRendering: true,
  });
}
let serial = 0;
/** 一页所有图共享释放集合；generation 防止迟到渲染写入下一页。 */
export class DiagramScope {
  private active = true;
  private disposers: (() => void)[] = [];
  dispose() {
    this.active = false;
    for (const dispose of this.disposers) {
      dispose();
    }
    this.disposers = [];
  }
  async mermaid(
    host: HTMLElement,
    diagram: Diagram,
    select: (value: string) => void,
    doc: AtlasDocument,
    edgeKinds: ReadonlyMap<string, string>,
  ) {
    try {
      const mermaid = await getMermaid();
      if (!this.active || !host.isConnected) {
        return;
      }
      const result = await mermaid.render(`atlas-graph-${++serial}`, diagram.source);
      if (!this.active || !host.isConnected) {
        return;
      }

      const ids = diagram.source.match(/\bE-[A-Z0-9-]+-\d{2}\b/gu) ?? [];
      host.dataset.edges = ids.join(' ');
      const steps = sequenceSteps(diagram.source);
      const kind = steps.length
        ? '时序'
        : diagram.source.startsWith('stateDiagram')
          ? '状态'
          : '关系';
      const toggleButton = (action: string, title: string, content: string) =>
        `<button type="button" data-zoom="${action}" title="${title}" aria-label="${title}">${content}</button>`;
      host.innerHTML = `<div class="graph-toolbar"><div class="figure-label"><button type="button" class="list-toggle" aria-expanded="false">${steps.length ? '步骤列表' : '逐条读'}</button>${icon('tree', 16)}<span>${kind} · ${ids.length} 条</span></div>
      <div class="diagram-controls">
        ${toggleButton('ids', '显示或隐藏证据编号', `${icon('hash', 15)}编号`)}
        ${toggleButton('read', '阅读比例', '阅读') + toggleButton('reset', '适应全图', '全图') + toggleButton('out', '缩小图', icon('minus', 16))}
        <output aria-label="缩放比例"></output>
        ${toggleButton('in', '放大图', icon('plus', 16)) + toggleButton('full', '全屏查看', icon('expand', 16))}
      </div></div>
      <div class="edge-list" hidden></div>
      <div class="graph-viewport" tabindex="0" aria-label="${escapeHtml(diagram.title)}"><div class="graph-canvas">${result.svg}</div></div>
      <details class="graph-source"><summary>节点与图源</summary><div class="graph-index"></div><pre><code>${escapeHtml(diagram.source)}</code></pre></details>`;
      const viewport = required(host.querySelector<HTMLElement>('.graph-viewport'));
      const canvas = required(host.querySelector<HTMLElement>('.graph-canvas'));
      const svg = required(canvas.querySelector('svg'));
      const toolbar = required(host.querySelector('.diagram-controls'));
      const output = required(toolbar.querySelector('output'));
      const button = (name: string) =>
        required(toolbar.querySelector<HTMLButtonElement>(`[data-zoom="${name}"]`));
      const source = required(host.querySelector('.graph-source'));
      const list = required(host.querySelector<HTMLElement>('.edge-list'));
      const alternate = required(host.querySelector<HTMLButtonElement>('.list-toggle'));
      const { width, height } = svg.viewBox.baseVal;
      if (!width || !height) {
        throw new Error('图形未提供有效视口');
      }
      const goTo = (value: string) => {
        if (document.fullscreenElement === host) {
          void document.exitFullscreen().then(() => select(value));
        } else {
          host.classList.remove('expanded');
          select(value);
        }
      };
      // 图源和查证仍保留原始 E 编号。仅隐藏可视标签的前缀，正文中的引用编号不做改写。
      const labels = Array.from(svg.querySelectorAll<SVGElement>('.edgeLabel,.messageText'));
      const original = new Map<SVGElement, string>();
      for (const element of labels) {
        const text = element.textContent?.trim() ?? '';
        const pair = splitEdgeLabel(text, ids);
        if (!pair) {
          continue;
        }
        element.dataset.edgeId = pair.id;
        element.setAttribute('aria-label', text);
        original.set(element, `${pair.id} ${pair.text}`);
      }
      const setIds = (show: boolean) => {
        button('ids').setAttribute('aria-pressed', String(show));
        for (const [node, text] of original) {
          const id = node.dataset.edgeId;
          if (!id) {
            continue;
          }
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          for (let part = walker.nextNode(); part; part = walker.nextNode()) {
            const raw = part.textContent ?? '';
            if (!show && raw.includes(id)) {
              node.dataset.prefix = raw;
              part.textContent = raw.replace(id, '').trimStart();
              break;
            }
            if (
              show &&
              node.dataset.prefix !== undefined &&
              raw === node.dataset.prefix.replace(id, '').trimStart()
            ) {
              part.textContent = node.dataset.prefix;
              break;
            }
          }
          node.setAttribute('aria-label', text);
        }
      };
      setIds(false);
      button('ids').onclick = () => setIds(button('ids').getAttribute('aria-pressed') !== 'true');
      let mode: 'read' | 'fit' | 'manual' = 'read',
        scale = 1;
      const position = (el: SVGElement) => {
        const box = el.getBoundingClientRect(),
          frame = viewport.getBoundingClientRect();
        if (!box.width && !box.height) {
          return;
        }
        if (box.left < frame.left + 12 || box.right > frame.right - 12) {
          viewport.scrollLeft += box.left + box.width / 2 - frame.left - frame.width / 2;
        }
        if (box.top < frame.top + 12 || box.bottom > frame.bottom - 12) {
          viewport.scrollTop += box.top + box.height / 2 - frame.top - frame.height / 2;
        }
      };
      function layout(recenter = false) {
        if (viewport.hidden || !viewport.clientWidth) {
          return;
        }
        const available = Math.max(120, viewport.clientWidth - 40);
        const room =
          document.fullscreenElement === host || host.classList.contains('expanded')
            ? Math.max(240, window.innerHeight - 164)
            : Math.max(340, Math.min(680, window.innerHeight * 0.74));
        if (mode === 'read') {
          scale = readScale(width, available);
          // 主图可稍微缩小以完整展示分支，但不牺牲可读性去塞进固定高度。
          const contain = Math.min(available / width, (room - 32) / height);
          if (contain >= 0.84) {
            scale = Math.min(scale, contain);
          }
        } else if (mode === 'fit') {
          scale = Math.min(1.2, available / width, (room - 32) / height);
        }
        svg.style.maxWidth = 'none';
        svg.style.width = `${Math.round(width * scale)}px`;
        svg.style.height = `${Math.round(height * scale)}px`;
        viewport.style.maxHeight =
          mode === 'read' && !document.fullscreenElement && doc.metadata.viewType === 'architecture'
            ? 'none'
            : `${room}px`;
        output.textContent = `${Math.round(scale * 100)}%`;
        button('read').setAttribute('aria-pressed', String(mode === 'read'));
        button('reset').setAttribute('aria-pressed', String(mode === 'fit'));
        if (recenter) {
          viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
          viewport.scrollTop = 0;
        }
        const lit = svg.querySelector<SVGElement>('.edge-lit[data-edge-id]');
        if (lit) {
          position(lit);
        }
      }
      const switchView = (compact: boolean) => {
        list.hidden = !compact;
        viewport.hidden = compact;
        alternate.textContent = compact ? '看原图' : steps.length ? '步骤列表' : '逐条读';
        alternate.setAttribute('aria-expanded', String(compact));
        host.classList.toggle('compact', compact);
        layout(true);
      };
      alternate.onclick = () => switchView(list.hidden);
      const fitCanvas = (choice: 'read' | 'fit') => {
        mode = choice;
        switchView(false);
      };
      button('read').onclick = () => fitCanvas('read');
      button('reset').onclick = () => fitCanvas('fit');
      const zoom = (by: number) => {
        const x = (viewport.scrollLeft + viewport.clientWidth / 2) / scale;
        const y = (viewport.scrollTop + viewport.clientHeight / 2) / scale;
        mode = 'manual';
        scale = Math.max(0.15, Math.min(3.5, scale * by));
        layout();
        viewport.scrollLeft = x * scale - viewport.clientWidth / 2;
        viewport.scrollTop = y * scale - viewport.clientHeight / 2;
      };
      button('in').onclick = () => zoom(1.2);
      button('out').onclick = () => zoom(1 / 1.2);
      viewport.addEventListener(
        'wheel',
        (e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
          }
        },
        { passive: false },
      );
      viewport.addEventListener('keydown', (e) => {
        if (e.key === '+' || e.key === '=') {
          zoom(1.2);
        }
        if (e.key === '-') {
          zoom(1 / 1.2);
        }
        if (e.key === '0') {
          fitCanvas('fit');
        }
      });
      let drag: { left: number; top: number; x: number; y: number } | null = null,
        moved = false;
      viewport.onpointerdown = (e) => {
        moved = false;
        if (e.pointerType !== 'touch' && e.button === 0) {
          drag = { x: e.clientX, y: e.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
        }
      };
      viewport.onpointermove = (e) => {
        if (!drag) {
          return;
        }
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) < 4 && !moved) {
          return;
        }
        moved = true;
        viewport.setPointerCapture(e.pointerId);
        viewport.scrollLeft = drag.left - dx;
        viewport.scrollTop = drag.top - dy;
      };
      viewport.onpointerup = viewport.onpointercancel = () => {
        drag = null;
      };
      const syncFull = () => {
        const full = document.fullscreenElement === host || host.classList.contains('expanded');
        const label = full ? '退出全屏' : '全屏查看';
        button('full').title = label;
        button('full').setAttribute('aria-label', label);
        button('full').innerHTML = icon(full ? 'shrink' : 'expand', 16);
        layout(true);
      };
      button('full').onclick = () => {
        if (document.fullscreenElement === host) {
          void document.exitFullscreen();
          return;
        }
        if (viewport.hidden) {
          switchView(false);
        }
        const fallback = () => {
          host.classList.toggle('expanded');
          syncFull();
        };
        if (!host.requestFullscreen || host.classList.contains('expanded')) {
          fallback();
        } else {
          void host.requestFullscreen().catch(fallback);
        }
      };
      document.addEventListener('fullscreenchange', syncFull);
      const resize = new ResizeObserver(() => layout());
      resize.observe(host);
      this.disposers.push(() => {
        resize.disconnect();
        document.removeEventListener('fullscreenchange', syncFull);
      });
      const index = required(host.querySelector('.graph-index'));
      const seen = new Set<string>();
      for (const el of svg.querySelectorAll<SVGElement>(
        '.node,.edgeLabel,.actor,.messageText,.statediagram-state',
      )) {
        const value = original.get(el) ?? el.textContent?.trim();
        if (!value) {
          continue;
        }
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => {
          if (!moved) {
            goTo(value);
          }
        });
        if (!seen.has(value)) {
          const link = document.createElement('button');
          link.textContent = value;
          link.onclick = () => goTo(value);
          index.append(link);
          seen.add(value);
        }
      }
      const messages = Array.from(svg.querySelectorAll<SVGElement>('.messageText'));
      const arrows = Array.from(svg.querySelectorAll<SVGElement>('.messageLine0,.messageLine1'));
      const clear = () => {
        svg.querySelectorAll('.edge-lit,.actor-lit').forEach((el) => {
          el.classList.remove('edge-lit', 'actor-lit');
        });
        list.querySelectorAll('[aria-current]').forEach((el) => {
          el.removeAttribute('aria-current');
        });
        svg.classList.remove('stepping');
      };
      const byId = new Map(doc.rows.map((row) => [row.id, row]));
      for (const id of ids) {
        const row = byId.get(id);
        if (!row) {
          continue;
        }
        const step = steps.find((s) => s.edge === id);
        const title = step
          ? `${step.from} → ${step.to} · ${step.action}`
          : splitEdgeLabel([...original.values()].find((v) => v.startsWith(id)) ?? '')?.text;
        const entry = document.createElement('button');
        entry.dataset.entry = id;
        entry.innerHTML = `<strong>${escapeHtml(title ?? id)}</strong><span>${escapeHtml(row.claim.split('装配：')[0])}</span><small>${relationLabel(edgeKinds.get(id))} · 查看依据 · ${id} ↗</small>`;
        entry.onclick = () => goTo(id);
        list.append(entry);
      }
      let stepAt: ((i: number) => void) | undefined;
      if (
        steps.length &&
        steps.length === messages.length &&
        steps.length === arrows.length &&
        steps.every((step, i) => byId.has(step.edge) && messages[i].dataset.edgeId === step.edge)
      ) {
        const toggle = document.createElement('button');
        toggle.className = 'step-toggle';
        toggle.innerHTML = `${icon('route', 15)}分步讲解`;
        toggle.setAttribute('aria-expanded', 'false');
        toolbar.prepend(toggle);
        const panel = document.createElement('div');
        panel.className = 'step-panel';
        panel.hidden = true;
        panel.innerHTML = `<div class="step-progress"><button data-dir="-1" aria-label="上一步">${icon('left', 16)}</button><span></span><button data-dir="1" aria-label="下一步">${icon('right', 16)}</button></div>
        <div class="step-detail" aria-live="polite"></div><button class="step-proof">定位证据 ↓</button>
        <button class="step-close" aria-label="收起讲解">${icon('close', 15)}</button>`;
        source.before(panel);
        const prev = required(panel.querySelector<HTMLButtonElement>('[data-dir="-1"]'));
        const next = required(panel.querySelector<HTMLButtonElement>('[data-dir="1"]'));
        const proof = required(panel.querySelector<HTMLButtonElement>('.step-proof'));
        let current = 0;
        const change = (i: number) => {
          current = Math.max(0, Math.min(steps.length - 1, i));
          const step = steps[current];
          panel.hidden = false;
          toggle.setAttribute('aria-expanded', 'true');
          prev.disabled = current === 0;
          next.disabled = current === steps.length - 1;
          required(panel.querySelector('.step-progress span')).textContent =
            `${current + 1} / ${steps.length}`;
          required(panel.querySelector('.step-detail')).innerHTML =
            `<strong><span class="relation-kind">${relationLabel(edgeKinds.get(step.edge))}</span>${escapeHtml(step.from)} → ${escapeHtml(step.to)} · ${escapeHtml(step.action)}</strong><p>${escapeHtml(byId.get(step.edge)?.claim.split('装配：')[0] ?? '')}</p>`;
          proof.onclick = () => goTo(step.edge);
          proof.title = step.edge;
          clear();
          svg.classList.add('stepping');
          messages[current].classList.add('edge-lit');
          arrows[current].classList.add('edge-lit');
          for (const actor of svg.querySelectorAll<SVGElement>('text.actor,.actor text')) {
            if ([step.from, step.to].includes(actor.textContent?.trim() ?? '')) {
              actor.classList.add('actor-lit');
            }
          }
          const active = list.querySelector<HTMLElement>(`[data-entry="${step.edge}"]`);
          active?.setAttribute('aria-current', 'step');
          if (viewport.hidden && active) {
            list.scrollTop = active.offsetTop;
          } else {
            position(messages[current]);
          }
        };
        const close = () => {
          panel.hidden = true;
          toggle.setAttribute('aria-expanded', 'false');
          clear();
        };
        stepAt = change;
        prev.onclick = () => change(current - 1);
        next.onclick = () => change(current + 1);
        required(panel.querySelector<HTMLButtonElement>('.step-close')).onclick = close;
        toggle.onclick = () => {
          if (panel.hidden) {
            change(current);
            if (!document.fullscreenElement) {
              host.scrollIntoView({ block: 'start' });
            }
          } else {
            close();
          }
        };
        host.addEventListener('keydown', (e) => {
          if (!panel.hidden && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            change(current + (e.key === 'ArrowRight' ? 1 : -1));
          }
        });
      }
      host.addEventListener('atlas-focus', (event) => {
        const id = (event as CustomEvent<string>).detail;
        clear();
        fitCanvas('read');
        const i = steps.findIndex((s) => s.edge === id);
        if (stepAt && i >= 0) {
          stepAt(i);
          return;
        }
        const at = labels.findIndex((el) => el.dataset.edgeId === id);
        if (at < 0) {
          return;
        }
        const label = labels[at];
        label.classList.add('edge-lit');
        position(label);
        const ref = label.querySelector('[data-id]')?.getAttribute('data-id');
        const paths = Array.from(svg.querySelectorAll<SVGElement>('.flowchart-link,.transition'));
        const line = ref ? paths.find((p) => p.getAttribute('data-id') === ref) : paths[at];
        line?.classList.add('edge-lit');
      });
      switchView(host.clientWidth < 540 && list.children.length > 0);
      if (viewport.hidden && stepAt) {
        stepAt(0);
      }
      this.disposers.push(() => {
        host.replaceChildren();
      });
    } catch (error: unknown) {
      if (this.active) {
        host.innerHTML = `<div class="error-panel">图未能渲染：${escapeHtml(error instanceof Error ? error.message : error)}<pre>${escapeHtml(diagram.source)}</pre></div>`;
      }
    }
  }
  async dependency(
    host: HTMLElement,
    inventory: Inventory,
    focus: string,
    direction: 'both' | 'out' | 'in',
    types: boolean,
    external: boolean,
    select: (file: string) => void,
  ) {
    if (!this.active) {
      return;
    }
    const [{ default: cytoscape }, { default: ELK }] = await Promise.all([
      import('cytoscape'),
      import('elkjs/lib/elk.bundled.js'),
    ]);
    if (!this.active || !host.isConnected) {
      return;
    }
    const graph = selectDependencyGraph(inventory, focus, direction, types, external);
    const internal = new Set(inventory.files.map((f) => f.path));
    const elements = [
      ...graph.nodes.map((p) => ({
        data: {
          id: p,
          label: p.split('/').slice(-2).join('/'),
          kind: internal.has(p) ? 'internal' : 'external',
          focus: p === focus ? 'yes' : 'no',
        },
      })),
      ...graph.edges.map((e, i) => ({
        data: {
          id: `edge-${i}`,
          source: e.from,
          target: e.to,
          label: e.typeOnly ? '类型' : e.kind === 're-export' ? '再导出' : '导入',
          typeOnly: e.typeOnly ? 'yes' : 'no',
        },
      })),
    ];
    const cy = cytoscape({
      container: host,
      elements,
      layout: { name: 'preset' },
      minZoom: 0.15,
      maxZoom: 3.5,
      wheelSensitivity: 0.2,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            shape: 'roundrectangle',
            'background-color': '#e8f0ec',
            'border-width': 1,
            'border-color': '#b4cabf',
            color: '#234236',
            width: 180,
            height: 44,
            'font-size': 11,
            'text-wrap': 'wrap',
            'text-max-width': '165px',
            'text-valign': 'center',
            'text-halign': 'center',
          },
        },
        {
          selector: 'node[focus="yes"]',
          style: { 'background-color': '#234e40', color: '#ffffff', 'border-color': '#234e40' },
        },
        {
          selector: 'node[kind="external"]',
          style: { 'background-color': '#f5ead7', 'border-style': 'dashed' },
        },
        {
          selector: 'edge',
          style: {
            width: 1.4,
            'line-color': '#9cb2a6',
            'target-arrow-color': '#9cb2a6',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': 9,
            'text-background-color': '#faf9f5',
            'text-background-opacity': 1,
          },
        },
        { selector: 'edge[typeOnly="yes"]', style: { 'line-style': 'dashed' } },
        { selector: ':selected', style: { 'border-color': '#bc7747', 'border-width': 3 } },
      ],
    });
    cy.on('tap', 'node', (event) => select(event.target.id()));
    // 直接持有异步 ELK 计算；第三方 cy 插件的 stop 不取消 then 中的节点写入，快速切页会
    // 向已销毁的 canvas 写布局。这里先检查页面世代，再把纯坐标交给仍存活的 cy。
    const engine = new ELK();
    void engine
      .layout({
        id: 'dependency-root',
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'RIGHT',
          'elk.spacing.nodeNode': '30',
        },
        children: graph.nodes.map((id) => ({ id, width: 180, height: 44 })),
        edges: graph.edges.map((edge, i) => ({
          id: `edge-${i}`,
          sources: [edge.from],
          targets: [edge.to],
        })),
      })
      .then((layout) => {
        if (!this.active || cy.destroyed() || !host.isConnected) {
          return;
        }
        cy.batch(() => {
          for (const node of layout.children ?? []) {
            cy.getElementById(node.id).position({ x: (node.x ?? 0) + 90, y: (node.y ?? 0) + 22 });
          }
        });
        cy.fit(undefined, 24);
      })
      .catch((error: unknown) => {
        if (!this.active || !host.isConnected) {
          return;
        }
        host.insertAdjacentHTML(
          'beforeend',
          `<p class="error-panel">ELK 布局失败：${escapeHtml(error instanceof Error ? error.message : error)}</p>`,
        );
      });
    const resize = new ResizeObserver(() => {
      if (!this.active) {
        return;
      }
      cy.resize();
      cy.fit(undefined, 24);
    });
    resize.observe(host);
    this.disposers.push(() => {
      resize.disconnect();
      // bundled ELK 在此使用进程内的有限任务代理，没有原生 Worker.terminate。
      // 切页立即释放画布；尚未完成的最多32节点布局由上面的 active 检查丢弃。
      cy.destroy();
    });
    return { cy, graph };
  }
}
export async function verifyDiagrams(
  diagrams: Diagram[],
  version: string,
  host: HTMLElement,
  progress: (text: string) => void,
  signal?: AbortSignal,
): Promise<RenderReceipt> {
  const mermaid = await getMermaid();
  const receipt: RenderReceipt = {
    renderer: 'mermaid',
    rendererVersion: version,
    checkedAt: new Date().toISOString(),
    results: [],
  };
  for (const [index, diagram] of diagrams.entries()) {
    signal?.throwIfAborted();
    if (!host.isConnected) {
      throw new Error('验证页面已离开');
    }
    progress(`${index + 1} / ${diagrams.length} · ${diagram.title}`);
    try {
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(diagram.source),
      );
      const hex =
        'sha256:' +
        Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      if (hex !== diagram.digest) {
        throw new Error('图源摘要与采样不一致');
      }
      const rendered = await mermaid.render(`verify-${++serial}`, diagram.source);
      signal?.throwIfAborted();
      if (!host.isConnected) {
        throw new Error('验证页面已离开');
      }
      host.innerHTML = rendered.svg;
      const svg = host.querySelector('svg');
      if (!svg) {
        throw new Error('SVG missing');
      }
      const size = svg.getBoundingClientRect();
      if (size.width <= 0 || size.height <= 0 || !Number.isFinite(size.height)) {
        throw new Error('SVG dimensions invalid');
      }
      receipt.results.push({
        id: diagram.id,
        digest: hex,
        status: 'pass',
        width: size.width,
        height: size.height,
      });
    } catch (error: unknown) {
      receipt.results.push({
        id: diagram.id,
        digest: diagram.digest,
        status: 'fail',
        width: 0,
        height: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  signal?.throwIfAborted();
  return receipt;
}
