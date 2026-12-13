import { docRoute } from '../scripts/relations.mjs';
import { type Comparison, pageName, route } from './guide';
import { type AtlasDocument, type Catalog, escapeHtml as h, required } from './model';
import { paramsOf, replaceReading } from './reading-state';
import { icon, layerIllustration, topicIcons } from './visuals';

// 交互和表格共用同一份 Markdown。条件变化不会改变工具、模型或测试的运行状态。
export function showDecision(host: HTMLElement, item: Comparison, table: HTMLTableElement) {
  host.className = 'case-study';
  host.innerHTML = `<header>${icon('branch', 16)}切换情境<button type="button" aria-pressed="false">${icon('list', 16)} 全部对照</button></header>
    <div class="case-body"><div class="case-options" role="radiogroup" aria-label="${h(item.question)}">${item.choices
      .map(
        (choice, i) => `<label>
      <input type="radio" name="choice-${h(item.id)}" value="${i}" ${i === 0 ? 'checked' : ''}><span>${String(i + 1).padStart(2, '0')}</span>${h(choice.label)}${icon('right', 15)}
    </label>`,
      )
      .join('')}</div><div class="case-answer" aria-live="polite"></div></div>`;
  const answer = required(host.querySelector<HTMLElement>('.case-answer'));
  const decide = (i: number) => {
    const choice = item.choices[i];
    answer.innerHTML = `<div><small>已知条件</small>${h(choice.label)}</div><div class="case-result"><small>可以确定什么</small><strong>${h(choice.outcome)}</strong>。${h(choice.detail)}</div>
    <div class="case-links"><small>继续查证</small><a class="verify-link" href="${docRoute(choice.document, undefined, choice.edge)}">查看实现与断言 · ${h(choice.edge)} ${icon('northeast', 14)}</a></div>`;
  };
  host.querySelectorAll('input').forEach((input, i) => {
    input.onchange = () => {
      decide(i);
      replaceReading({
        condition: item.id,
        choice: String(i),
        edge: undefined,
        section: undefined,
      });
    };
  });
  const wrapper = document.createElement('div');
  wrapper.className = 'table-scroll';
  wrapper.hidden = true;
  host.append(wrapper);
  wrapper.append(table);
  const all = required(host.querySelector('button'));
  all.onclick = () => {
    wrapper.hidden = !wrapper.hidden;
    required(host.querySelector<HTMLElement>('.case-body')).hidden = !wrapper.hidden;
    all.setAttribute('aria-pressed', String(!wrapper.hidden));
    all.innerHTML = wrapper.hidden
      ? `${icon('list', 16)} 全部对照`
      : `${icon('branch', 16)} 逐个查看`;
  };
  const chosen = Number(paramsOf().get('choice'));
  const idx = paramsOf().get('condition') === item.id && item.choices[chosen] ? chosen : 0;
  required(host.querySelector<HTMLInputElement>(`input[value="${idx}"]`)).checked = true;
  decide(idx);
  host.dataset.condition = item.id;
}

export function readingPath(docs: AtlasDocument[], active?: string) {
  return `<nav class="reading-path" aria-label="初次阅读">${route.map(([id, title, desc], i) => (docs.some((doc) => doc.id === id) ? `<a href="${docRoute(id)}" ${active === id ? 'aria-current="page"' : ''}><span>0${i + 1}</span><strong>${h(title)}</strong><small>${h(desc)}</small></a>` : '')).join('')}</nav>`;
}

export function overview(
  main: HTMLElement,
  docs: AtlasDocument[],
  topics: Catalog['config']['topics'],
  cases: Comparison[],
  sources: number,
  base: string,
  version: string,
  openCases: () => void,
) {
  const ids = new Set(docs.map((d) => d.id));
  const sections = ['全部', '执行与编排', '模型与工具', '知识与记忆', '观察与交付'];
  const chapters = topics.flatMap((t) => {
    const pages = docs.filter((d) => d.metadata.topic === t.id);
    const first = pages.find((d) => d.metadata.viewType === 'architecture');
    if (!first) {
      return [];
    }
    const num = Number(t.id);
    const section = num === 13 || num <= 3 ? 1 : num <= 6 ? 2 : num <= 10 ? 3 : 4;
    const question = pageName(first).endsWith('？') ? pageName(first) : t.question;
    return [
      `<a href="${docRoute(first.id)}" class="topic-card" data-section="${section}" data-color="${(num - 1) % 6}">
      <span class="topic-icon">${icon(topicIcons[num - 1] ?? 'book', 22)}</span><span class="topic-number">${h(t.id)}</span>
      <h3>${h(t.title)}</h3><p>${h(question)}</p><span class="topic-counts">${icon('page', 14)} ${pages.length} 篇 ${icon('tree', 14)} ${pages.flatMap((d) => d.diagrams).length} 图</span><span class="topic-go">${icon('northeast', 17)}</span></a>`,
    ];
  });
  const intro = ids.has('00-project-overview') ? '00-project-overview' : 'reading-index';
  main.innerHTML = `<section class="hero"><div class="hero-copy">
    <div class="hero-edition"><span class="edition-line"></span>ARCHITECTURE ATLAS<span id="edition-version">${h(version)}</span></div>
    <h1>架构与代码图谱</h1>
    <p id="project-intro">谁准许读取文件，谁真正读出了 42？跟着两轮问答，核对模型何时收到内容，取消后还留下什么。</p>
    <div class="hero-stats">
      <a href="#/doc/reading-index"><strong>${chapters.length}</strong> 专题</a>
      <a href="#/doc/reading-index"><strong>${docs.length}</strong> 文档</a>
      <span><strong>${docs.flatMap((d) => d.diagrams).length}</strong> 图表</span>
    </div>
    <div class="hero-links">
      <a class="action-primary" href="${docRoute(intro)}">开始阅读 ${icon('arrow', 17)}</a>
      <a class="action-secondary" href="#/doc/01-overall-architecture-overview">${icon('layers', 17)} 整体架构</a>
      ${cases.length ? `<button id="case-open" type="button" aria-haspopup="dialog">${icon('branch', 16)} 情境对照</button>` : ''}
    </div></div>
   <div class="hero-art">${layerIllustration(ids)}</div></section>
   ${readingPath(docs)}
   ${ids.has('13-complete-sequence') ? `<nav class="home-paths" aria-label="按问题阅读"><a href="#/doc/13-complete-sequence?scene=success&step=second">${icon('route', 16)} 业务旅程 · 追踪 42</a>${version.startsWith('历史') ? '' : `<a href="#/flows">${icon('layers', 16)} 业务推演</a>`}<a href="#/scenarios">${icon('branch', 16)} 情境对照</a><a href="#/files">${icon('files', 16)} 文件索引</a><a href="#/health">${icon('activity', 16)} 证据台账</a></nav>` : ''}
   <section class="topic-section" aria-labelledby="browse-heading"><div class="browse-header">
     <h2 id="browse-heading">浏览专题</h2><div class="category-tabs" role="group" aria-label="主题筛选">
     ${sections.map((name, i) => `<button data-filter="${i}" aria-pressed="${!i}">${name}</button>`).join('')}</div>
     <div class="view-switch" role="group" aria-label="展示方式">
     <button data-view="grid" aria-label="网格视图" title="网格视图" aria-pressed="true">${icon('grid', 16)}</button>
     <button data-view="list" aria-label="列表视图" title="列表视图" aria-pressed="false">${icon('list', 17)}</button>
     </div></div><div id="topic-grid">${chapters.join('')}</div></section>
   <footer class="atlas-footer"><a href="#/doc/00-diagram-standard">图谱规范</a><a href="#/files">文件与依赖 · ${sources}</a><a href="#/scenarios">从故障出发</a><a href="#/health">${icon('git', 16)} 核验基线 ${h(base.slice(0, 8))}</a></footer>`;
  main.querySelector('#case-open')?.addEventListener('click', openCases);
  const grid = required(main.querySelector<HTMLElement>('#topic-grid'));
  for (const key of ['view', 'filter']) {
    const buttons = main.querySelectorAll<HTMLButtonElement>(`[data-${key}]`);
    buttons.forEach((btn) => {
      btn.onclick = () => {
        buttons.forEach((b) => {
          b.setAttribute('aria-pressed', String(btn === b));
        });
        if (key === 'view') {
          grid.dataset.layout = btn.dataset.view;
          return;
        }
        for (const el of grid.querySelectorAll<HTMLElement>('.topic-card')) {
          el.hidden = btn.dataset.filter !== '0' && el.dataset.section !== btn.dataset.filter;
        }
      };
    });
  }
}
