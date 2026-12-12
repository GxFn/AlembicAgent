import { docRoute } from '../scripts/relations.mjs';
import { type Comparison, route } from './guide';
import { type AtlasDocument, type Catalog, escapeHtml as h, required } from './model';

const icons = {
  map: 'M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  trace: 'M4 5h6m5 0h5M4 12h16M4 19h4m6 0h6M8 9l-4 3 4 3M16 2l4 3-4 3',
  object: 'm12 3 9 5v9l-9 5-9-5V8Zm0 10 9-5M3 8l9 5v9M7.5 5.5l9 5',
  fork: 'M5 4v12q0 4 4 4h10M5 9h8q4 0 4-5m-3 13 3 3-3 3M14 4h3v3',
  moon: 'M20 14A8.6 8.6 0 0 1 10 3a9 9 0 1 0 10 11Z',
  sun: 'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  star: 'm12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 18l-5.8 2.9 1.1-6.5-4.7-4.6 6.5-.9Z',
  menu: 'M3 5h18v14H3ZM9 5v14',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
};
export const icon = (name: keyof typeof icons) =>
  `<svg class="atlas-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const readingIcons = ['map', 'trace', 'object', 'fork'] as const;

export function showDecision(host: HTMLElement, item: Comparison) {
  host.innerHTML = `<div class="choices" role="group" aria-label="选择条件">${item.choices.map((o, i) => `<button data-choice="${i}">${h(o.label)}</button>`).join('')}</div><div class="outcome" aria-live="polite"></div>`;
  const buttons = host.querySelectorAll<HTMLButtonElement>('button');
  const decide = (i: number) => {
    const choice = item.choices[i];
    buttons.forEach((btn, j) => {
      btn.setAttribute('aria-pressed', String(i === j));
    });
    required(host.querySelector('.outcome')).innerHTML =
      `<strong>${h(choice.outcome)}</strong><p>${h(choice.detail)}</p><a class="verify-link" href="${docRoute(choice.document, undefined, choice.edge)}">查证 ${h(choice.edge)} ↗</a>`;
  };
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => decide(index));
  });
  decide(0);
}

// 这是读者的四个探索入口，顺序表示阅读层次。运行时先后关系只在有边编号的时序图中表达。
function plates(docs: AtlasDocument[]) {
  const rows = [
    ['宿主与服务', 'AgentService', '01-overall-architecture-overview', '#effcc4'],
    ['任务与循环', 'AgentRuntime', '03-runtime-lifecycle-overview', '#68e6bc'],
    ['模型与工具', 'Provider · Tools', '05-tool-contracts-overview', '#6bbbc6'],
    ['记忆与证据', 'Memory · Evidence', '08-evidence-knowledge-overview', '#79a4d3'],
  ];
  return `<svg viewBox="0 0 485 335" class="plates" role="group" aria-label="四个架构入口，选择层面打开对应专题">
 <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1" fill="#abdeca" opacity=".23"/></pattern>
 <linearGradient id="facet" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#133e3b"/><stop offset="1" stop-color="#0a2526"/></linearGradient>
 <pattern id="mesh" width="28" height="14" patternUnits="userSpaceOnUse"><path d="m0 0 28 14M0 14 28 0" stroke="#ddfff0" stroke-width=".45" opacity=".34"/></pattern></defs>
 <rect width="100%" height="100%" fill="url(#dots)"/>
 <path d="M33 91v155M160 28v155M287 91v155" stroke="#a8ffee" stroke-dasharray="3 5" fill="none" opacity=".6"/>
 ${rows
   .map(([label, sub, id, color], i) => {
     const x = docs.find((d) => d.id === id);
     const y = 90 + i * 51;
     const points = '0,-61 127,0 0,61 -127,0';
     return `<a href="${x ? docRoute(id) : '#/files'}" aria-label="${label}" transform="translate(160 ${y})" style="color:${color}"><g class="slab">
   <path d="M-127 0 0 61 127 0v8L0 69 -127 8Z" stroke="currentColor" fill="#103331"/>
   <polygon points="${points}" fill="url(#facet)"/><polygon points="${points}" fill="currentColor" fill-opacity="${i === 0 ? '.42' : '.22'}" stroke="currentColor" stroke-width="1.6"/>
   <polygon points="${points}" fill="url(#mesh)"/>
   <path d="M-87 0 0-42 87 0 0 42Z M-47 0 0-23 47 0 0 23Z" fill="none" stroke="currentColor" opacity=".82"/>
   <path d="m-22 0 22-11 22 11L0 11Z" fill="currentColor" opacity=".84"/>
   <circle cx="89" cy="19" r="3.5" fill="currentColor"/></g>
   <path d="M129 0h17l15 -15h11" stroke="currentColor" fill="none"/><circle cx="172" cy="-15" r="3" fill="currentColor"/>
   <text x="186" y="-12" fill="currentColor" font-size="15" font-weight="600">${label}</text>
   <text x="186" y="6" fill="#b4cfc6" font-size="11" font-family="monospace">${sub}</text></a>`;
   })
   .reverse()
   .join('')}</svg>`;
}

export function overview(
  main: HTMLElement,
  docs: AtlasDocument[],
  topics: Catalog['config']['topics'],
  cases: Comparison[],
  sources: number,
  base: string,
) {
  const selected = route.filter(([id]) => docs.some((d) => d.id === id));
  const available = topics.flatMap((t) => {
    const doc = docs.find(
      (d) => d.metadata.topic === t.id && d.metadata.viewType === 'architecture',
    );
    return doc ? [{ ...t, doc }] : [];
  });
  main.classList.add('home-page');
  main.innerHTML = `<section class="cover">
 <div class="cover-text"><div class="atlas-caption"><i></i> ARCHITECTURE ATLAS <span>/</span> ${h(base.slice(0, 7))}</div>
 <h1>AlembicAgent<br><span>架构图谱</span></h1>
 <p>跟随一次文件问答，看看模型怎样提出请求，工具如何执行，哪些结果能被确认。</p>
 <div class="start-actions"><a class="start" href="${docRoute(selected[0]?.[0] ?? 'reading-index')}">开始阅读 ${icon('arrow')}</a><a href="#/files">查找源码 ↗</a></div>
 </div>${plates(docs)}
 <div class="cover-meta">${[
   [available.length, '专题'],
   [docs.length, '文档'],
   [docs.flatMap((d) => d.diagrams).length, '图表'],
   [sources, '源码文件'],
 ]
   .map(([n, label]) => `<span><b>${n}</b>${label}</span>`)
   .join('')}</div></section>
 ${
   selected.length
     ? `<section class="atlas-section"><div class="section-top"><h2>初次阅读</h2><a href="#/doc/reading-index">完整目录 ↗</a></div>
 <div class="reading-path">${selected.map(([id, title, desc], i) => `<a href="${docRoute(id)}"><div>${icon(readingIcons[i])}<span>0${i + 1}</span></div><strong>${h(title)}</strong><small>${h(desc)}</small></a>`).join('')}</div></section>`
     : ''
 }
 ${cases.length ? `<section class="atlas-section" id="explore"><div class="section-top"><h2>情境对照</h2><a href="#/scenarios">从故障出发 ↗</a></div><div class="lab"><div><label for="case-picker">${cases.length} 个问题 · 选择一个情境</label><select id="case-picker">${cases.map((c, i) => `<option value="${i}">${h(c.topic)} · ${h(c.question)}</option>`).join('')}</select><div id="case-question"></div></div><div id="decision" class="decision"></div></div></section>` : ''}
 <section class="atlas-section"><div class="section-top"><h2>探索专题</h2><button class="view-toggle" aria-pressed="false">列表视图</button></div>
 <div class="filters" role="group" aria-label="筛选专题">${['全部', '执行与编排', '模型与工具', '知识与记忆', '观察与交付'].map((name, i) => `<button aria-pressed="${!i}">${name}</button>`).join('')}</div>
 <div class="chapters">${available.map((t) => `<a href="${docRoute(t.doc.id)}" data-topic="${t.id}"><span>${t.id}</span><strong>${h(t.title)}</strong><small>${h(t.doc.body.match(/^> (.+)/mu)?.[1] ?? t.question)}</small></a>`).join('')}</div></section>
 <footer class="atlas-end"><a href="#/health">来源与维护</a><a href="#/doc/00-diagram-standard">图谱规范</a></footer>`;
  if (cases.length) {
    const picker = required(main.querySelector<HTMLSelectElement>('#case-picker'));
    const refresh = () => {
      const item = cases[picker.selectedIndex];
      required(main.querySelector('#case-question')).innerHTML =
        `<h3>${h(item.question)}</h3><a href="${docRoute(item.doc, item.id)}">进入专题 ↗</a>`;
      showDecision(required(main.querySelector<HTMLElement>('#decision')), item);
    };
    picker.addEventListener('change', refresh);
    refresh();
  }
  const view = required(main.querySelector<HTMLButtonElement>('.view-toggle'));
  view.onclick = () => {
    const list = required(main.querySelector('.chapters')).classList.toggle('as-list');
    view.setAttribute('aria-pressed', String(list));
    view.textContent = list ? '卡片视图' : '列表视图';
  };
  const buttons = main.querySelectorAll<HTMLButtonElement>('.filters button');
  buttons.forEach((button, i) => {
    button.onclick = () => {
      buttons.forEach((b) => {
        b.setAttribute('aria-pressed', String(b === button));
      });
      main.querySelectorAll<HTMLElement>('[data-topic]').forEach((card) => {
        const n = Number(card.dataset.topic);
        card.hidden = i > 0 && i !== (n === 13 || n <= 3 ? 1 : n <= 6 ? 2 : n <= 10 ? 3 : 4);
      });
    };
  });
}
