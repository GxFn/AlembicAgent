import { docRoute } from '../scripts/relations.mjs';
import {
  type Flow,
  type FlowCase,
  flows,
  flowURL,
  increment,
  type ProofTab,
  proofTabs,
  resolveFlow,
} from './flows';
import { digestText } from './loader';
import { type AssetRef, type Catalog, escapeHtml as h, required } from './model';
import { rememberPosition, resumeReading } from './reading-state';
import { icon } from './visuals';
import './flows.css';

type Clip = { file: string; symbol: string; start: number; end: number; lines: string[] };
type Proof = { schemaVersion: number; baseline: string; clips: Record<string, Clip> };
const cache = new Map<string, Promise<Proof>>();
// 只有查源码、用例或合同时才加载行段。内容与当前版本的目录引用一一对应。
export async function loadFlowProof(ref: AssetRef) {
  const key = ref.sha256;
  if (!/^sha256:[0-9a-f]{64}$/u.test(key) || ref.url !== `atlas-data/flows-${key.slice(7)}.json`) {
    throw new Error('推演证据的地址或签名不符');
  }
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }
  const result = (async () => {
    const res = await fetch(new URL(ref.url, document.baseURI));
    if (!res.ok) {
      throw new Error('无法读取本版行段');
    }
    const text = await res.text();
    if (new TextEncoder().encode(text).length !== ref.bytes || (await digestText(text)) !== key) {
      throw new Error('推演证据与当前采样不符');
    }
    const data: Proof = JSON.parse(text);
    if (data.schemaVersion !== 1 || !data.clips || !data.baseline) {
      throw new Error('推演证据不完整');
    }
    return data;
  })();
  cache.set(key, result);
  try {
    return await result;
  } catch (err: unknown) {
    cache.delete(key);
    throw err;
  }
}

const tabs: Record<ProofTab, string> = {
  messages: '本步交接',
  code: '本步源码',
  test: '对应测试',
  contract: '合同与边界',
};
const num = (n: number) => String(n + 1).padStart(2, '0');
function firstLink(g: Flow) {
  return `#/flows/${g.id}`;
}
function entry(g: Flow, c: FlowCase, against: FlowCase) {
  return `${firstLink(g)}/${c.id}?against=${against.id}`;
}
function linkStep(g: Flow, c: FlowCase, other: FlowCase, index: number, tab: ProofTab) {
  return flowURL(g, c, other, g.steps[index].id, tab);
}
function choiceOptions(group: Flow, active: FlowCase, omit?: FlowCase) {
  return group.cases
    .filter((c) => c !== omit)
    .map((c) => `<option value="${c.id}" ${c === active ? 'selected' : ''}>${h(c.name)}</option>`)
    .join('');
}
function codeBlock(clip: Clip) {
  const margin = Math.min(
    ...clip.lines
      .filter((line) => line.trim())
      .map((line) => line.length - line.trimStart().length),
  );
  return `<div class="fp-source"><div><b>${h(clip.symbol)}</b><span>L${clip.start}–${clip.end}</span></div><code>${h(clip.file)}</code></div><pre class="fp-code" tabindex="0" aria-label="带行号的证据片段">${clip.lines
    .map((raw, i) => {
      const line = raw.slice(margin);
      const html = line.trimStart().startsWith('//')
        ? `<i>${h(line)}</i>`
        : h(line)
            .replace(
              /\b(const|let|return|if|else|throw|export|typeof|async|function|new|await|true|false|null|undefined|interface|type)\b/gu,
              '<b>$1</b>',
            )
            .replace(
              /\b(expect|toHaveLength|toBe|toHaveBeenCalledTimes|toEqual|toContain|toMatchObject)\b/gu,
              '<em>$1</em>',
            );
      return `<span><small>${clip.start + i}</small><code>${html}</code></span>`;
    })
    .join('')}</pre>`;
}
function comparison(group: Flow, active: FlowCase, other: FlowCase) {
  const extra = (c: FlowCase): Record<string, string> =>
    group.id === 'round'
      ? {
          '阶段允许 code': c.id === 'denied' ? '否' : '是',
          取消时点: c.id === 'cancelled' ? '工具回调后' : c.id === 'before' ? '预检前' : '未取消',
          提议目标:
            c.values.proposed === '0' ? '未提出' : c.id === 'partial' ? '两个路径' : 'sample.ts',
        }
      : {};
  const fields: Record<string, string> = {
    ...Object.fromEntries(Object.keys(extra(active)).map((k) => [k, k])),
    ...group.fields,
  };
  const left: Record<string, string> = { ...extra(active), ...active.values };
  const right: Record<string, string> = { ...extra(other), ...other.values };
  const keys = Object.keys(fields);
  const changed = keys.filter((k) => left[k] !== right[k]);
  return `<section class="fp-fields"><h2>输入与结果 <small>${changed.length} 项不同</small></h2>
 <table><thead><tr><th>核对字段</th><th>${h(active.name)}</th><th>${h(other.name)}</th></tr></thead>
 <tbody>${keys.map((k) => `<tr class="${changed.includes(k) ? 'different' : ''}"><th scope="row">${h(fields[k])}</th><td>${h(left[k])}</td><td>${changed.includes(k) ? '<b aria-label="不同">≠</b> ' : ''}${h(right[k])}</td></tr>`).join('')}</tbody></table>
 <p>${h(group.boundary)}</p></section>`;
}
function messagePanel(g: Flow, c: FlowCase, b: FlowCase, i: number) {
  const first = c.path[i],
    second = b.path[i];
  const nextMessage = (item: FlowCase) => {
    const delta = increment(g, item, g.steps[i].id);
    const prefix = delta ? `<dt>本步新增或变化</dt><dd class="fp-delta">${h(delta)}</dd>` : '';
    if (g.id === 'round') {
      return `${prefix}<dt>下一轮</dt><dd>${h(item.values.next)} · ${item.values.turns === '2' ? `配对 ${h(item.values.pair)}` : '没有第二轮消息'}</dd><dt>保留结果</dt><dd>${h(item.values.records)} 条目 · ${h(item.values.envelopes)} 份信封</dd>`;
    }
    if (g.id === 'limit') {
      return `${prefix}<dt>下一轮</dt><dd>${h(item.values.next)}</dd><dt>第九项</dt><dd>${h(item.values.tail)}</dd>`;
    }
    return `${prefix}<dt>最终结局</dt><dd>${h(item.result)}</dd>`;
  };
  const side = (item: FlowCase, v: typeof first) =>
    `<div><h3>${h(item.name)}</h3><strong>${h(v?.title ?? '未发生')}</strong><p>${v ? h(v.text) : '该情境未进入这一步，没有可展示的新增交接。'}</p><dl>${nextMessage(item)}</dl></div>`;
  const pages =
    g.id === 'round'
      ? [
          ['proposal', 'M1 提议'],
          ['receipt', '工具回执'],
          ['second', 'M2 输入'],
        ]
      : g.id === 'limit'
        ? [
            ['receive', 'M1 提议'],
            ['dispatch', '工具回执'],
            ['next', 'M2 输入'],
          ]
        : [];
  const pager = pages.length
    ? `<div class="fp-turns" role="group" aria-label="逐轮翻阅">${pages
        .map(([name, title]) => {
          const index = g.steps.findIndex((s) => s.id === name);
          if (!c.path[index]) {
            return `<span aria-disabled="true">${title} · 未发生</span>`;
          }
          return `<a data-phase="${index}" data-turn="${name}" aria-current="${index === i ? 'step' : 'false'}" href="${linkStep(g, c, b, index, 'messages')}">${title}</a>`;
        })
        .join('')}</div>`
    : '';
  return `${pager}<div class="fp-messages">${side(c, first)}${side(b, second)}</div>`;
}
// “直接”只授予用例实际断言的字段。替换端口后的内部判断与调用顺序由实现解释。
const directChecks: Record<string, string[]> = {
  round: ['read', 'receipt', 'second', 'end'],
  limit: ['history', 'dispatch', 'next'],
  queue: ['preflight', 'handler', 'return'],
  terminal: ['end', 'exec'],
  children: ['consume', 'dispatch', 'parent'],
  retry: ['second', 'outcome'],
  recovery: ['project', 'status'],
  knowledge: ['kind', 'count'],
  quality: ['accept', 'produce', 'g2', 'exit'],
};
function coverage(g: Flow, c: FlowCase, stage: string) {
  if (g.id === 'quality') {
    return stage === 'exit' || stage === 'g2' || stage === 'produce'
      ? '产品断言 · 本轮未执行'
      : '源码与既有测试 · 本轮未执行';
  }
  if (g.id === 'round') {
    if (
      (c.id === 'before' && stage === 'start') ||
      (c.id === 'timeout' && stage === 'proposal') ||
      (c.id === 'denied' && stage === 'permit')
    ) {
      return '直接断言';
    }
    if (c.id === 'partial' && stage === 'read') {
      return '间接覆盖';
    }
  }
  if (g.id === 'queue' && stage === 'preflight' && c.id !== 'early') {
    return '间接覆盖';
  }
  if (g.id === 'knowledge' && stage === 'payload') {
    return '仅源码 · 未调网关';
  }
  return directChecks[g.id]?.includes(stage) ? '直接断言' : '间接覆盖 · 判据见源码';
}
type Hooks = {
  search: () => void;
  toast: (message: string) => void;
  copyFallback: (content: string) => void;
};
export function mountFlow(host: HTMLElement, catalog: Catalog, hooks: Hooks) {
  let revision = 0;
  function paint() {
    const currentRevision = ++revision;
    const {
      group: g,
      current: a,
      other: b,
      step: i,
      tab,
      divergence: d,
    } = resolveFlow(location.hash);
    const chosen = required(a.path[i]),
      phase = g.steps[i];
    const id = chosen.edge ?? phase.edge;
    const original = catalog.documents.find((doc) => doc.rows.some((row) => row.id === id));

    const index = flows.indexOf(g);
    const before = flows[index - 1],
      after = flows[index + 1];
    const available = g.steps.map((_, j) => j).filter((j) => a.path[j]);
    const pos = available.indexOf(i);
    const start = available[0],
      end = available[available.length - 1];
    const pills = g.cases
      .map(
        (c) =>
          `<a role="button" data-pick="${c.id}" aria-pressed="${a === c}" href="${entry(g, c, c === b ? a : b)}">${h(c.name)}</a>`,
      )
      .join('');
    const jumpGroup = (v: Flow | undefined, label: string) =>
      v ? `<a href="${firstLink(v)}">${label}</a>` : `<span aria-disabled="true">${label}</span>`;
    const diffTitle = `第 ${d + 1} 步 · ${g.steps[d].label}`;
    const proofTarget = original ? docRoute(original.id, undefined, id) : null;
    const hint = (c: FlowCase, j: number) => (c.path[j] ? h(c.path[j]?.title) : '未发生');
    const kind = g.id === 'round' || g.id === 'limit' ? '消息与回执' : '本步交接';
    const milestone = (j: number, label: string, aria: string) =>
      j !== undefined && a.path[j]
        ? `<a aria-label="${aria}" data-phase="${j}" href="${linkStep(g, a, b, j, tab)}">${label}</a>`
        : `<span aria-disabled="true">${label}</span>`;
    const primaryURL = flowURL(g, a, b, phase.id, tab);
    const nextTab = (key: ProofTab) =>
      `<a data-proof-tab="${key}" role="tab" aria-selected="${key === tab}" href="${flowURL(g, a, b, phase.id, key)}">${key === 'messages' ? kind : tabs[key]}</a>`;
    const evidenceBar = `<div class="fp-tabs" role="tablist" aria-label="步骤证据">${proofTabs.map(nextTab).join('')}</div>`;
    const intro = (c: FlowCase, side: string) =>
      `<div><div class="fp-situation"><small>${side}</small><strong>${h(c.name)}</strong></div><p>${h(c.input)}</p><b>${h(c.result)}</b></div>`;
    document.title = `${g.title} · 业务推演 · AlembicAgent`;
    host.innerHTML = `<div class="flow-page" data-group="${g.id}" data-case="${a.id}" data-against="${b.id}" data-phase-id="${phase.id}" data-first="${g.steps[d].id}" data-proof="${tab}" tabindex="-1">
    <nav class="fp-groups" aria-label="业务推演流程">${flows.map((x, j) => `<a data-flow-link="${x.id}" href="${firstLink(x)}" ${x === g ? 'aria-current="page"' : ''}><small>${num(j)}</small>${x.title}</a>`).join('')}</nav>
    <nav class="fp-mobile">${jumpGroup(before, '← 上一组')}<select aria-label="选择推演流程" data-group-select>${flows.map((x, j) => `<option value="${x.id}" ${g === x ? 'selected' : ''}>${num(j)} · ${x.title}</option>`).join('')}</select>${jumpGroup(after, '下一组 →')}</nav>
    <div class="fp-title"><div><div class="fp-trail">业务推演　/　${g.title} · ${g.cases.length} 种情境</div><h1>${h(g.question)}</h1></div>
      <div class="fp-tools"><button data-search>${icon('search', 15)} 查找 ${flows.reduce((n, y) => n + y.cases.length, 0)} 种情境</button><button data-copy>${icon('link', 15)} 复制链接</button></div>
    </div>
    <p class="fp-premise">${h(g.premise)}</p>
    <div class="fp-controls"><div class="fp-picks" role="group" aria-label="主情境">${pills}</div><div class="fp-compare"><label>对照 <select data-other aria-label="对照情境">${choiceOptions(g, b, a)}</select></label><button data-swap aria-label="互换" title="互换主情境与对照">⇄　互换</button></div></div>
    <section class="fp-outcome" aria-label="输入条件和最终结局"><div class="fp-verdicts">${intro(a, '主情境') + intro(b, '对照')}</div>
      <div class="fp-divergence">${icon('branch', 16)} <strong>首次分歧</strong> <button data-divergence>${diffTitle}</button><span>${hint(a, d)}　≠　${hint(b, d)}</span></div>
    </section>
    <section class="fp-map" aria-label="对齐两条路径">
     <div class="fp-map-head"><div><b>${g.id === 'round' ? '跨轮时间轴' : '执行路径'}</b><small>${d ? `前 ${d} 步相同` : '起点不同'} · 主情境经过 ${available.length} 步</small></div>
     <nav aria-label="逐步查看">${milestone(start, '起点', '回到起点') + milestone(available[pos - 1], icon('left', 14), '上一步')}<span>${i + 1} / ${g.steps.length}</span>${milestone(available[pos + 1], icon('right', 14), '下一步') + milestone(end, '结局', '查看最后一步')}</nav>
     </div>
     <div class="fp-track" style="--steps:${g.steps.length}">${g.steps
       .map((s, j) => {
         const label = `${num(j)} · ${s.label}`;
         const slot = `<small>${label}</small><strong>${hint(a, j)}</strong><span>${hint(b, j)}</span>`;
         const cls = `fp-stop ${a.path[j] && a.path[j + 1] ? 'joins' : ''} ${j < d ? 'same' : j === d ? 'fork' : ''}`;
         if (!a.path[j]) {
           return `<span class="${cls} absent" data-missing="${s.id}" aria-label="${label}，主情境未发生">${slot}</span>`;
         }
         return `<a class="${cls}" href="${linkStep(g, a, b, j, tab)}" data-phase="${j}" data-stage="${s.id}" aria-label="${label}，${hint(a, j)}，对照${hint(b, j)}" ${j === i ? 'aria-current="step"' : ''}>${slot}</a>`;
       })
       .join('')}</div>
     <div class="fp-rule"><span><b>第 ${i + 1} 步</b>　${h(phase.actor)}　${h(phase.rule)}</span>
     <a class="fp-jump" href="#step-proof" data-jump>查看本步证据 ↓</a></div>
    </section>
    <div class="fp-panels">${comparison(g, a, b)}
      <section class="flow-evidence" id="step-proof" aria-label="当前步骤证据" tabindex="-1">
        ${evidenceBar}
        <div class="fp-proof-body" role="tabpanel" aria-live="polite"></div>
        <div class="fp-origin"><small>${h(original?.metadata.title ?? '尚无原图依据')} · 仅定位机制，情境结论见本页测试</small>${proofTarget ? `<a href="${proofTarget}" data-original="${id}">${id} · 原图 ${icon('northeast', 13)}</a>` : ''}</div>
      </section>
    </div>
    <footer class="flow-related"><span>脱敏样例 · 源码基线 ${h(catalog.git.commit.slice(0, 8))}</span>
      ${g.id === 'round' ? '<a href="#/doc/13-complete-sequence">八角色时序 ↗</a>' : ''}
      ${catalog.documents
        .filter(
          (doc) =>
            doc.metadata.topic === g.topic &&
            ['architecture', 'file-dependency'].includes(doc.metadata.viewType),
        )
        .map(
          (doc) =>
            `<a href="${docRoute(doc.id)}">专题 ${g.topic} · ${doc.metadata.viewType === 'architecture' ? '设计与条件' : '文件依赖'} ↗</a>`,
        )
        .join('')}
      <a href="#/health">证据台账 ↗</a>
    </footer></div>`;
    const pane = required(host.querySelector<HTMLElement>('.fp-proof-body'));
    const code = chosen.source ?? phase.source;
    if (tab === 'messages') {
      pane.innerHTML = messagePanel(g, a, b, i);
    } else {
      pane.textContent = '正在核对行段…';
      const key = tab === 'contract' ? g.contract : tab === 'test' ? a.test : code;
      const show = async () => {
        try {
          const ref = required(catalog.flowAsset);
          const proof = await loadFlowProof(ref);
          if (!host.isConnected || revision !== currentRevision) {
            return;
          }
          const c = required(proof.clips[key]);
          const parameter =
            g.id === 'knowledge'
              ? `${a.values.list} / ${a.values.status} / ${a.values.lifecycle}`
              : a.id;
          const label = c.symbol.includes('%s') ? `${c.symbol}　·　${parameter}` : c.symbol;
          const test = tab === 'test';
          const level = test
            ? coverage(g, a, phase.id)
            : tab === 'contract'
              ? '合同与适用边界'
              : '源码依据';
          const scope = test ? a.scope : tab === 'contract' ? g.boundary : chosen.text;
          pane.innerHTML = `<div class="fp-scope"><b>${level} · ${h(a.name)}</b> ${h(scope)}</div>${codeBlock({ ...c, symbol: label })}`;
          pane.dataset.loaded = key;
        } catch (err: unknown) {
          if (host.isConnected && revision === currentRevision) {
            pane.innerHTML = `<p class="error-panel">没有可用的本版行段。${h(err instanceof Error ? err.message : '请核对输入')}。仍可查看原图。</p>`;
          }
        }
      };
      void show();
    }
    const select = (url: string, focus: string, showProof = false) => {
      rememberPosition();
      history.pushState({}, '', url);
      paint();
      const target = host.querySelector<HTMLElement>(focus);
      target?.focus({ preventScroll: true });
      if (showProof) {
        host.querySelector('.flow-evidence')?.scrollIntoView({ block: 'nearest' });
      } else if (focus.includes('stage') && target) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };
    host.onclick = (e) => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('a,button') : null;
      if (!target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const data = target.dataset;
      if (data.search !== undefined) {
        hooks.search();
        return;
      }
      if (data.copy !== undefined) {
        const url = new URL(location.href);
        url.hash = primaryURL;
        void navigator.clipboard.writeText(url.href).then(
          () => hooks.toast('已复制当前推演链接'),
          () => hooks.copyFallback(url.href),
        );
        return;
      }
      if (data.jump !== undefined) {
        e.preventDefault();
        const proof = required(host.querySelector<HTMLElement>('.flow-evidence'));
        proof.focus({ preventScroll: true });
        proof.scrollIntoView({ block: 'start' });
        return;
      }
      if (data.divergence !== undefined) {
        const current = a.path[d] ? a : b;
        select(
          linkStep(g, current, current === a ? b : a, d, tab),
          '[data-stage][aria-current=step]',
        );
        return;
      }
      if (data.swap !== undefined) {
        select(b.path[i] ? linkStep(g, b, a, i, tab) : entry(g, b, a), '[data-swap]');
        return;
      }
      if (!(target instanceof HTMLAnchorElement)) {
        return;
      }
      if (data.pick || data.phase || data.proofTab) {
        e.preventDefault();
        const focus = data.pick
          ? `[data-pick="${data.pick}"]`
          : data.proofTab
            ? `[data-proof-tab="${data.proofTab}"]`
            : '[data-stage][aria-current=step]';
        select(
          target.hash,
          data.turn ? `[data-turn="${data.turn}"]` : focus,
          !!data.proofTab || !!data.turn,
        );
      }
    };
    host.onchange = (e) => {
      const target = e.target;
      if (!(target instanceof HTMLSelectElement)) {
        return;
      }
      if (target.hasAttribute('data-group-select')) {
        const flow = flows.find((v) => v.id === target.value);
        if (flow) {
          location.hash = firstLink(flow);
        }
      } else {
        const other = g.cases.find((c) => c.id === target.value);
        if (other) {
          select(entry(g, a, other), '[data-other]');
        }
      }
    };
    host.onkeydown = (e) => {
      if (
        !(e.target instanceof HTMLElement) ||
        e.target.closest('select,input,textarea,pre') ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      ) {
        return;
      }
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        return;
      }
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      if (e.target.hasAttribute('data-proof-tab')) {
        const index = (proofTabs.indexOf(tab) + delta + proofTabs.length) % proofTabs.length;
        select(
          linkStep(g, a, b, i, proofTabs[index]),
          `[data-proof-tab="${proofTabs[index]}"]`,
          true,
        );
      } else if (e.target.hasAttribute('data-pick')) {
        const pick = g.cases[(g.cases.indexOf(a) + delta + g.cases.length) % g.cases.length];
        select(entry(g, pick, pick === b ? a : b), `[data-pick="${pick.id}"]`);
      } else if (available[pos + delta] !== undefined) {
        select(linkStep(g, a, b, available[pos + delta], tab), '[data-stage][aria-current=step]');
      }
    };
  }
  paint();
  const saved = resumeReading();
  const phase = host.querySelector<HTMLElement>('[data-stage][aria-current=step]');
  if (saved && phase) {
    const box = phase.getBoundingClientRect();
    if (box.top < 60 || box.bottom > innerHeight) {
      phase.scrollIntoView({ block: 'center' });
    }
  }
}
