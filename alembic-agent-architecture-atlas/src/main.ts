import DOMPurify from 'dompurify';
import { marked } from 'marked';
import rawBootstrap from '../evidence/live/bootstrap.json';
import { docRoute, embeddedEvidenceKey } from '../scripts/relations.mjs';
import { renderInputKey } from '../scripts/render-contract.mjs';
import { DiagramScope, verifyDiagrams } from './diagrams';
import {
  comparisons,
  route as learningRoute,
  pageName,
  relationLabel,
  sequenceSteps,
} from './guide';
import { overview, readingPath, showDecision } from './home';
import { AtlasAssetLoader, digestText, LatestSelection } from './loader';
import {
  type AtlasDocument,
  type Bootstrap,
  type Catalog,
  escapeHtml as h,
  parseRoute,
  pilotEvidence,
  type RenderAttempt,
  readingFreshness,
  renderMatches,
  required,
  type Snapshot,
  scopedEvidence,
  searchCatalog,
} from './model';
import { sectionIdentities } from './sections';
import { atlasMark, icon } from './visuals';
import './styles.css';
import './journey.css';
import {
  chain,
  journeyId,
  locationText,
  mountConnections,
  restoreJourney,
  returnButton,
  type Scenario,
  scenes,
  storyHref,
} from './journey';
import {
  enableReadingHistory,
  paramsOf,
  readingDestination,
  resumeReading,
  returnRoute,
  update,
} from './reading-state';

enableReadingHistory();
const loader = new AtlasAssetLoader(rawBootstrap as Bootstrap);
const navigation = new LatestSelection();
let catalog: Catalog;
const app = required(document.querySelector<HTMLDivElement>('#app'));
let scope = new DiagramScope();
let activeDocument: AtlasDocument | undefined;
let snapshot: Snapshot | undefined;
const viewNames: Record<string, string> = {
  architecture: '职责与边界',
  'file-dependency': '直接依赖',
  'call-flow': '真实调用',
  recovery: '回执与恢复',
  state: '状态分支',
  guide: '阅读指南',
  evidence: '证据',
  'vertical-slice': '完整时序',
};
const truthNames: Record<string, string> = {
  'in-progress-worktree': '工作树实况',
  'current-code': '当前提交',
  historical: '历史记录',
  stale: '待复核',
  'target-design': '目标设计',
};
const date = (value: string) =>
  new Date(value).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
const topics = () => snapshot?.config?.topics ?? catalog.config.topics;
const documents = () => snapshot?.documents ?? catalog.documents;
const inventory = () => snapshot?.inventory ?? catalog.inventory;
const renderReceipt = () => snapshot?.renderReceipt ?? (snapshot ? null : catalog.renderReceipt);
const badge = (text: string, kind = 'neutral') => `<span class="badge ${kind}">${h(text)}</span>`;
const anchor = (doc: AtlasDocument, label?: string) =>
  `<a href="#/doc/${doc.id}">${h(label ?? doc.metadata.title)}</a>`;
function selectedPilot() {
  return snapshot ? snapshot.pilot : catalog.pilot;
}
function selectedRenderer() {
  return snapshot
    ? (snapshot.rendererVersion ?? snapshot.renderReceipt?.rendererVersion ?? 'unknown')
    : catalog.rendererVersion;
}
async function navigate() {
  if (!catalog) {
    return;
  }
  scope.dispose();
  verification?.abort();
  const id = new URL(location.href).searchParams.get('snapshot');
  if (!id) {
    navigation.cancel();
    snapshot = undefined;
    render();
    return;
  }
  if (snapshot?.id === id) {
    navigation.cancel();
    render();
    return;
  }
  const main = required(document.querySelector<HTMLElement>('#main-content'));
  main.innerHTML = '<div class="empty" role="status">正在读取所选历史快照…</div>';
  required(document.querySelector('#evidence')).innerHTML =
    '<p class="empty">等待该快照自己的证据。</p>';
  await navigation.run(
    () => loader.snapshot(id),
    (value) => {
      snapshot = value;
      render();
    },
    (error) => {
      const target = required(document.querySelector<HTMLElement>('#main-content'));
      target.innerHTML = `<div class="error-panel"><h1>所选快照无法读取</h1><p>${h(error instanceof Error ? error.message : error)}</p><button id="retry-snapshot">重试当前选择</button> <a href="./">返回当前采样</a></div>`;
      required(document.querySelector('#retry-snapshot')).addEventListener('click', () => {
        void navigate();
      });
    },
  );
}
let verification: AbortController | null = null;

// 阅读偏好只写当前浏览器，私密窗口禁止存储时仍能在本页使用。
const cache = new Map<string, string>();
function pref(key: string) {
  if (cache.has(key)) {
    return cache.get(key);
  }
  try {
    return localStorage.getItem(`alembic-atlas:${key}`);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  cache.set(key, value);
  try {
    localStorage.setItem(`alembic-atlas:${key}`, value);
  } catch {
    toast('本次偏好只保留到关闭页面');
  }
}
function starred() {
  try {
    const ids: unknown = JSON.parse(pref('favorites') ?? '[]');
    return new Set<string>(Array.isArray(ids) ? ids.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set<string>();
  }
}
function navGroups() {
  const docs = documents(),
    active = parseRoute(location.hash);
  const order = [
    'architecture',
    'vertical-slice',
    'call-flow',
    'state',
    'recovery',
    'file-dependency',
    'guide',
  ];
  const nav = (id: string, title: string) =>
    `<a class="navigation-item" href="${docRoute(id)}" ${active.id === id ? 'aria-current="page"' : ''}>${h(title)}</a>`;
  const groups = [{ id: '00', slug: 'guide', title: '初读路线' }, ...topics()];
  return groups
    .map((t) => {
      const members = docs
        .filter((d) => d.metadata.topic === t.id)
        .sort((a, b) => order.indexOf(a.metadata.viewType) - order.indexOf(b.metadata.viewType));
      const guide = t.id === '00';
      const inside =
        members.some((d) => d.id === active.id) ||
        (guide && learningRoute.some(([id]) => id === active.id));
      const links = guide
        ? [
            ...learningRoute
              .filter(([id]) => docs.some((d) => d.id === id))
              .map(([id, label]) => nav(id, label)),
            ...members
              .filter((d) => !learningRoute.some(([id]) => id === d.id))
              .map((d) => nav(d.id, d.metadata.title)),
          ]
        : members.map((d) =>
            nav(
              d.id,
              d.metadata.viewType === 'architecture'
                ? pageName(d)
                : d.metadata.viewType === 'file-dependency'
                  ? '文件依赖'
                  : d.metadata.viewType === 'call-flow'
                    ? '按调用追踪'
                    : d.metadata.title,
            ),
          );
      return `<details class="navigation-group" ${inside ? 'open' : ''}><summary>${guide ? icon('book', 16) : `<span>${h(t.id)}</span>`}${h(t.title)}${icon('right', 15)}</summary>${links.join('')}</details>`;
    })
    .join('');
}
type FindScope = 'docs' | 'cases' | 'flows' | 'saved';
let findScope: FindScope = 'docs';
function openSearch(type: FindScope) {
  const field = required(document.querySelector<HTMLInputElement>('#search-input'));
  findScope = type;
  field.value = '';
  field.placeholder =
    type === 'flows' ? '搜索问题、情境、字段或证据编号' : '搜索专题、文件、符号或证据编号';
  search();
  const modal = required(document.querySelector<HTMLDialogElement>('#search-dialog'));
  if (!modal.open) {
    modal.showModal();
  }
  field.focus();
}
function bookmark(doc: AtlasDocument) {
  const btn = required(document.querySelector<HTMLButtonElement>('#save-place'));
  const draw = () => {
    const on = starred().has(doc.id);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? '取消收藏' : '收藏本页';
    btn.setAttribute('aria-label', btn.title);
  };
  btn.onclick = () => {
    const ids = starred();
    if (!ids.delete(doc.id)) {
      ids.add(doc.id);
    }
    save('favorites', JSON.stringify([...ids]));
    draw();
  };
  draw();
}
function iconButton(id: string, name: Parameters<typeof icon>[0], label: string) {
  return `<button id="${id}" class="icon-button" type="button" title="${label}" aria-label="${label}">${icon(name)}</button>`;
}
function shell() {
  const view = parseRoute(location.hash);
  const rootView = view.kind === 'home' && !new URL(location.href).searchParams.has('verify');
  document.body.classList.toggle('home', rootView || view.kind === 'flows');
  document.body.classList.toggle('flow-mode', view.kind === 'flows');
  document.documentElement.dataset.theme =
    pref('theme') ?? (matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark');
  document.body.classList.toggle(
    'focus-mode',
    pref('focus') === 'true' && (view.kind === 'doc' || view.kind === 'files'),
  );
  document.title = 'AlembicAgent 架构图谱';
  const primary = [
    ['#/home', '图谱首页'],
    ['#/doc/reading-index', '专题目录'],
    ...(!snapshot ? [['#/flows', '业务推演']] : []),
    ['#/files', '文件索引'],
  ];
  const snapshotPicker = `<label class="snapshot-switch" ${catalog.history.length || snapshot ? '' : 'hidden'}>阅读版本<select id="snapshot"><option value="">当前版本</option>${catalog.history.map((s) => `<option value="${h(s.id)}" ${snapshot?.id === s.id ? 'selected' : ''}>${h(s.id)}</option>`).join('')}</select></label>`;
  app.innerHTML = `<a class="skip-link" href="#main-content">跳到正文</a><header class="topbar"><div class="topbar-inner">
 ${iconButton('menu-toggle', 'menu', '打开图谱导航')}
 <a class="brand" href="#/home" aria-label="AlembicAgent 图谱首页">${atlasMark}AlembicAgent</a>
 <nav class="primary-nav" aria-label="主导航">${primary.map(([url, name]) => `<a href="${url}" ${(location.hash || '#/home').split('?')[0] === url || (url === '#/flows' && view.kind === 'flows') ? 'aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
 <div class="utilities"><button id="search-open" aria-label="搜索图谱" aria-haspopup="dialog">${icon('search', 16)}<span>搜索图谱</span><kbd>⌘ K</kbd></button>
 ${iconButton('favorites', 'bookmark', '我的收藏')}${iconButton('theme', 'moon', '切换主题')}</div></div></header>
 <div class="workspace"><div id="nav-scrim" hidden></div><aside id="sidebar" class="sidebar" aria-label="图谱导航">
 <div class="sidebar-heading">图谱导航${iconButton('nav-close', 'close', '关闭导航')}</div>
 <nav>${navGroups()}<div class="side-more">${!snapshot ? `<a href="#/doc/13-complete-sequence">${icon('route', 16)} 业务旅程</a><a href="#/flows">${icon('layers', 16)} 业务推演</a><a href="#/scenarios">${icon('branch', 16)} 情境对照</a>` : ''}<a href="#/files">${icon('files', 16)} 文件索引</a>${snapshot ? '<a href="#/scenarios">从故障出发</a>' : ''}<a href="#/health">${icon('activity', 16)} 证据台账</a>${snapshotPicker}</div></nav>
 </aside><main id="main-content" class="main-content" tabindex="-1"></main><aside class="context-panel" id="evidence" aria-label="本页目录与证据"></aside></div>
 <dialog id="search-dialog" aria-label="查找图谱"><div class="search-wrap">${icon('search')}<input id="search-input" type="search" aria-label="检索图谱" placeholder="搜索专题、文件、符号或证据编号" autocomplete="off"><button id="search-close" aria-label="关闭搜索">Esc</button></div>
 <div class="finder-tabs"><button data-scope="docs">当前图谱</button>${snapshot ? '' : '<button data-scope="flows">业务推演</button>'}<button data-scope="cases">情境对照</button><button data-scope="saved">我的收藏</button></div>
 <div id="search-results" class="search-results" aria-live="polite"></div><div class="search-footer"><span>↑ ↓　选择</span><span>↵　打开</span><span>Esc　关闭</span></div></dialog>
 <dialog id="source-dialog"><div class="dialog-top"><strong>来源定位</strong>${iconButton('source-close', 'close', '关闭来源')}</div><div id="source-details"></div></dialog>
 <div id="notice" role="status"></div>${iconButton('back-top', 'left', '回到页首')}`;
  const theme = required(document.querySelector<HTMLButtonElement>('#theme'));
  function paintTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    theme.innerHTML = icon(dark ? 'sun' : 'moon');
    theme.title = dark ? '切换到浅色主题' : '切换到深色主题';
    theme.setAttribute('aria-label', theme.title);
  }
  paintTheme();
  theme.onclick = () => {
    const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = value;
    save('theme', value);
    paintTheme();
  };
  const side = required(document.querySelector<HTMLElement>('#sidebar'));
  const scrim = required(document.querySelector<HTMLElement>('#nav-scrim'));
  const menu = required(document.querySelector<HTMLButtonElement>('#menu-toggle'));
  const closeMenu = required(document.querySelector<HTMLButtonElement>('#nav-close'));
  function setOpen(open: boolean) {
    side.classList.toggle('open', open);
    scrim.hidden = !open;
    menu.setAttribute('aria-expanded', String(open));
    if (open) {
      closeMenu.focus();
    } else {
      menu.focus();
    }
  }
  menu.onclick = () => setOpen(true);
  closeMenu.onclick = () => setOpen(false);
  scrim.onclick = () => setOpen(false);
  required(document.querySelector<HTMLSelectElement>('#snapshot')).onchange = (e) => {
    const id = (e.target as HTMLSelectElement).value;
    const url = new URL(location.href);
    if (id) {
      url.searchParams.set('snapshot', id);
    } else {
      url.searchParams.delete('snapshot');
    }
    history.pushState({}, '', url);
    void navigate();
  };
  const dialog = required(document.querySelector<HTMLDialogElement>('#search-dialog'));
  const source = required(document.querySelector<HTMLDialogElement>('#source-dialog'));
  const input = required(document.querySelector<HTMLInputElement>('#search-input'));
  required(document.querySelector<HTMLButtonElement>('#search-open')).onclick = () =>
    openSearch(parseRoute(location.hash).kind === 'flows' ? 'flows' : 'docs');
  required(document.querySelector<HTMLButtonElement>('#favorites')).onclick = () =>
    openSearch('saved');
  required(document.querySelector<HTMLButtonElement>('#search-close')).onclick = () =>
    dialog.close();
  required(document.querySelector<HTMLButtonElement>('#source-close')).onclick = () =>
    source.close();
  input.oninput = search;
  dialog.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach((btn) => {
    btn.onclick = () => openSearch(btn.dataset.scope as FindScope);
  });
  dialog.onkeydown = (e) => {
    const links = [...dialog.querySelectorAll<HTMLAnchorElement>('#search-results a')];
    if (!links.length) {
      return;
    }
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      links[0].click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const index = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next = index + (e.key === 'ArrowDown' ? 1 : -1);
      (next < 0 || next >= links.length ? input : links[next]).focus();
    }
  };
  const top = required(document.querySelector<HTMLButtonElement>('#back-top'));
  top.hidden = true;
  top.onclick = () => {
    window.scrollTo(0, 0);
    required(document.querySelector<HTMLElement>('#main-content')).focus({ preventScroll: true });
  };
  window.onscroll = () => {
    top.hidden = window.scrollY < 450;
  };
  app.onclick = (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    if (event.target.closest('dialog a')) {
      document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    }
    if (event.target.closest('#sidebar a') && side.classList.contains('open')) {
      setOpen(false);
    }
    if (
      event.target.closest('#outline-toggle,#evidence') === null ||
      event.target.closest('#evidence a')
    ) {
      setOutline(false);
    }
  };
}
function setOutline(open: boolean) {
  document.querySelector('#evidence')?.classList.toggle('open', open);
  document.querySelector('#outline-toggle')?.setAttribute('aria-expanded', String(open));
}
function docBar(doc: AtlasDocument) {
  const t = topics().find((t) => t.id === doc.metadata.topic);
  const root = t
    ? documents().find((d) => d.metadata.topic === t.id && d.metadata.viewType === 'architecture')
        ?.id
    : null;
  const good = !snapshot && doc.freshness === 'matched' && !doc.errors.length;
  return `<div id="doc-bar"><div class="crumbs"><a href="#/home">首页</a>${icon('right', 14)}<a href="${docRoute(root ?? 'reading-index')}">${h(t ? `${t.id} ${t.title}` : '阅读指南')}</a>
 <span class="status-mark ${good ? 'status-current' : 'status-stale'}">${snapshot ? '历史' : good ? '当前' : '待复核'}</span></div><div class="doc-actions">
 ${iconButton('save-place', 'bookmark', '收藏本页')}${iconButton('copy-link', 'link', '复制当前链接')}${iconButton('focus-mode', 'panel', '切换专注阅读')}${iconButton('outline-toggle', 'list', '本页目录与证据')}</div></div>`;
}
function connectBar(doc: AtlasDocument) {
  bookmark(doc);
  const focus = required(document.querySelector<HTMLButtonElement>('#focus-mode'));
  const outline = required(document.querySelector<HTMLButtonElement>('#outline-toggle'));
  const panel = required(document.querySelector('#evidence'));
  focus.setAttribute('aria-pressed', String(document.body.classList.contains('focus-mode')));
  focus.onclick = () => {
    const value = document.body.classList.toggle('focus-mode');
    save('focus', String(value));
    focus.setAttribute('aria-pressed', String(value));
    setOutline(false);
  };
  outline.onclick = () => setOutline(!panel.classList.contains('open'));
  required(document.querySelector<HTMLButtonElement>('#copy-link')).onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('已复制当前链接');
    } catch {
      showAsset('复制当前链接', location.href);
    }
  };
}

function toast(message: string) {
  const node = required(document.querySelector<HTMLElement>('#notice'));
  node.textContent = message;
  node.classList.add('visible');
  window.setTimeout(() => node.classList.remove('visible'), 2200);
}
function search() {
  const query = required(document.querySelector<HTMLInputElement>('#search-input')).value;
  const terms = query.trim().toLowerCase();
  const host = required(document.querySelector<HTMLElement>('#search-results'));
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-scope]')) {
    button.setAttribute('aria-pressed', String(button.dataset.scope === findScope));
  }
  const options = casesForVersion();
  const noMatches = '<p class="empty">没有匹配结果，试试问题中的一个词。</p>';
  if (findScope === 'flows' && !snapshot) {
    host.textContent = '正在读取情境…';
    void import('./flows')
      .then(({ searchFlows }) => {
        if (
          findScope !== 'flows' ||
          !host.isConnected ||
          required(document.querySelector<HTMLInputElement>('#search-input')).value !== query
        ) {
          return;
        }
        const hits = searchFlows(terms);
        host.innerHTML =
          hits
            .map(
              ({ group, item, href }) =>
                `<a href="${h(href)}"><span class="result-number">${group.topic}</span><span><strong>${h(group.title)} · ${h(item.name)}</strong><small>${h(group.question)}　${h(item.result)}</small></span></a>`,
            )
            .join('') || noMatches;
        for (const link of host.querySelectorAll('a')) {
          link.addEventListener('click', () =>
            required(document.querySelector<HTMLDialogElement>('#search-dialog')).close(),
          );
        }
      })
      .catch(() => {
        host.textContent = '未能载入推演，请重新打开搜索。';
      });
    return;
  }
  if (findScope === 'cases') {
    host.innerHTML =
      options
        .filter((c) =>
          [c.question, ...c.choices.flatMap((v) => [v.label, v.outcome, v.edge, v.detail])]
            .join(' ')
            .toLowerCase()
            .includes(terms),
        )
        .map(
          (c) =>
            `<a href="${docRoute(c.doc, c.id)}"><span class="result-number">${h(c.topic)}</span><span><strong>${h(c.question)}</strong><small>${h(c.choices.map((v) => v.label).join(' / '))}</small></span></a>`,
        )
        .join('') || noMatches;
    return;
  }
  if (findScope === 'saved' || !terms) {
    const saved = starred();
    const list = documents().filter((doc) =>
      findScope === 'saved'
        ? saved.has(doc.id)
        : doc.metadata.viewType === 'architecture' || doc.id === '00-project-overview',
    );
    host.innerHTML =
      list
        .filter((doc) =>
          [pageName(doc), doc.metadata.title, doc.path].join(' ').toLowerCase().includes(terms),
        )
        .map(
          (doc) =>
            `<a href="${docRoute(doc.id)}">${icon(findScope === 'saved' ? 'bookmark' : 'book', 16)}<span>${h(pageName(doc))}</span></a>`,
        )
        .join('') ||
      (terms ? noMatches : '<p class="empty">打开一篇文档，点击书签即可在这里找到它。</p>');
    return;
  }
  const result = searchCatalog(documents(), inventory().files, query);
  const key = query.trim().toUpperCase();
  const resultRoute = (doc: AtlasDocument, section?: string) =>
    doc.rows.some((r) => r.id === key)
      ? docRoute(doc.id, undefined, key)
      : docRoute(doc.id, section);
  host.innerHTML = query.trim()
    ? `<p class="search-count">${result.totalDocuments} 篇文档 · ${result.totalFiles} 个文件；展示前 ${result.documents.length} 篇／${result.files.length} 个</p>${result.documents.length ? '<h3>专题与说明</h3>' : ''}${result.documents.map((d) => `<a class="search-result" href="${resultRoute(d, d.section)}"><span>${h(d.metadata.title)}</span><small>${viewNames[d.metadata.viewType]} · ${snapshot ? '历史时点' : h(d.freshness)} · 专题 ${d.metadata.topic}</small><p>${h(d.snippet)}</p></a>`).join('')}${result.files.length ? '<h3>文件与符号</h3>' : ''}${result.files
        .map(
          (f) =>
            `<a class="search-result file-result" href="#/files/${encodeURIComponent(f.path)}"><code>${h(f.path)}</code><small>${
              h(
                f.symbols
                  .filter((s) => s.toLowerCase().includes(query.toLowerCase()))
                  .slice(0, 3)
                  .join(' · '),
              ) || f.kind
            }</small></a>`,
        )
        .join(
          '',
        )}${result.documents.length + result.files.length === 0 ? '<p class="empty">没有匹配结果。可尝试更短的符号名或路径片段。</p>' : ''}`
    : '<p class="empty">输入一个概念、路径或符号，进入对应实现。</p>';
  host.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () =>
      required(document.querySelector<HTMLDialogElement>('#search-dialog')).close(),
    );
  });
}
function sideEvidence(doc?: AtlasDocument, edgeId?: string) {
  const panel = required(document.querySelector('#evidence'));
  const scoped = snapshot ? snapshot.scopedRuns : catalog.scopedRuns;
  const scopedState = scopedEvidence(scoped, Boolean(snapshot));
  const local = doc ? pageEvidence(doc, edgeId) : null;
  const pilotState = pilotEvidence(selectedPilot(), catalog.pilotFreshness, Boolean(snapshot));
  const attempt = snapshot ? snapshot.renderAttempt : catalog.renderAttempt;
  const attemptLabel = snapshot
    ? '历史渲染记录'
    : attempt?.status === 'pass'
      ? catalog.renderFreshness === 'matched'
        ? '最近尝试通过'
        : '当前验证未确认／需重渲染'
      : attempt?.status === 'fail'
        ? '最近尝试失败'
        : attempt?.status === 'running'
          ? '最近尝试进行中'
          : attempt?.status === 'cancelled'
            ? '最近尝试已取消'
            : '尚无本版验证尝试';
  const all = documents(),
    stale = all.filter((d) => d.freshness !== 'matched' || d.errors.length).length;
  const rendered = all
    .flatMap((d) => d.diagrams)
    .filter((d) => renderMatches(renderReceipt(), d, selectedRenderer())).length;
  panel.innerHTML = `<div class="panel-label">READING EVIDENCE <span>↗</span></div><h2>${doc ? '这页的依据' : '当前阅读依据'}</h2>${snapshot && !snapshot.config ? '<p class="muted">旧快照未记录导航配置，导航沿用当前目录；正文与证据仍取历史。</p>' : ''}${!snapshot && catalog.evidenceDiagnostics?.length ? `<div class="warning-panel">${catalog.evidenceDiagnostics.map(h).join('<br>')}</div>` : ''}<div class="evidence-block"><span class="tiny-label">来源身份</span>${badge(snapshot ? '历史快照' : (truthNames[doc?.metadata.truthKind ?? 'in-progress-worktree'] ?? '工作树实况'), snapshot ? 'warning' : 'neutral')}<p>${snapshot ? '历史采样不代表今日源码状态。' : '文档按采样时的源码描述；当前输入是否一致见下方指纹状态。'}</p><code>${h((snapshot?.baselineCommit ?? catalog.git.commit).slice(0, 12))}</code></div><div class="evidence-block"><span class="tiny-label">源码指纹</span>${badge(snapshot ? '历史时点' : doc ? (doc.freshness === 'matched' ? '输入一致' : '来源已变化') : stale ? `${stale} 篇需复核` : '采样输入一致', snapshot ? 'neutral' : (doc ? doc.freshness === 'matched' : stale === 0) ? 'good' : 'warning')}<p>${date(snapshot?.capturedAt ?? catalog.checkedAt)} 采样<br>页面不是实时仓库监控。</p>${doc ? `<span class="mono-caption">${doc.inputFiles.length} 个输入 · ${h(doc.metadata.reviewDepth)} 阅读</span>` : ''}</div><div class="evidence-block"><span class="tiny-label">图源渲染 · 最近成功</span>${badge(attemptLabel, snapshot ? 'neutral' : attempt?.status === 'pass' && catalog.renderFreshness === 'matched' ? 'good' : 'warning')}<strong>${doc ? doc.diagrams.filter((d) => renderMatches(renderReceipt(), d, selectedRenderer())).length : rendered} / ${doc ? doc.diagrams.length : all.flatMap((d) => d.diagrams).length}</strong><p>图源摘要与 ${snapshot ? '历史' : ''} Mermaid ${h(selectedRenderer())} 匹配。<br>文件交互和执行行为各自验证。</p></div>${!doc || doc.body.includes('alembic-agent-architecture-atlas/test/pilot.test.ts#') ? `<div class="evidence-block"><span class="tiny-label">工具回合样板</span>${badge(pilotState.label, pilotState.tone)}<p>真实 Service → Runtime → Router<br>模型与宿主上下文为可控 fixture。</p><a href="#/doc/13-receipt-and-recovery">查看回执与状态 →</a></div>` : ''}${local ?? `<div class="evidence-block"><span class="tiny-label">全部 Agent 定向执行</span>${badge(scopedState.label, scopedState.tone)}<p>按 case 选择执行，未运行的用例不计入通过。<br>Core 仅为外部公开合同。</p>${documents().some((d) => d.id === '13-knowledge-production') ? '<a href="#/doc/13-knowledge-production">查看知识生产纵切 →</a>' : ''}</div>`}${doc ? `<details open><summary>本页导航</summary><div id="page-toc"></div></details><details><summary>输入文件 ${doc.inputFiles.length}</summary><ul class="source-list">${doc.inputFiles.map((p) => `<li><button data-source="${h(p)}">${h(p)}</button></li>`).join('')}</ul></details>` : `<div class="evidence-block"><span class="tiny-label">解析边界</span><p>${inventory().unresolved.length} 处未解析加载被单列。<br>不猜测动态调用或外部包内部实现。</p></div>`}`;
  panel.querySelectorAll<HTMLElement>('[data-claim]').forEach((n) => {
    n.addEventListener('click', () => selectGraph(n.dataset.claim ?? ''));
  });
  panel.querySelector('[data-page-executions]')?.addEventListener('click', () => {
    const relation = selectedRelations();
    const claims =
      relation?.claims.filter((c) => c.docId === doc?.id && (!edgeId || c.id === edgeId)) ?? [];
    const assertions = edgeId
      ? claims.flatMap((c) => c.assertions)
      : (relation?.pages?.find((p) => p.docId === doc?.id)?.assertions ??
        claims.flatMap((c) => c.assertions));
    const groupIds = new Set(assertions.flatMap((a) => a.executions.map((e) => e.groupId)));
    showAsset('本页精确断言与执行身份', {
      claims,
      assertions,
      groups: scoped?.groups.filter((g) => groupIds.has(g.id)) ?? [],
      meaning: '定位或通过只适用于这些断言；未证明全部分支或真实生产宿主。',
    });
  });
  if (doc) {
    fillToc(doc);
  }
  panel.querySelectorAll<HTMLElement>('[data-source]').forEach((n) => {
    n.addEventListener('click', () => showSource(required(n.dataset.source)));
  });
}
function selectedRelations() {
  return snapshot ? snapshot.relations : catalog.relations;
}
function fillToc(doc: AtlasDocument) {
  const toc = document.querySelector('#page-toc');
  if (!toc) {
    return;
  }
  toc.replaceChildren();
  document
    .querySelectorAll<HTMLElement>('.prose h2,.prose .reference-fold summary')
    .forEach((heading) => {
      const link = document.createElement('a');
      link.textContent = heading.textContent;
      link.href = docRoute(doc.id, heading.id);
      toc.append(link);
    });
}
function locateRoute() {
  const route = parseRoute(location.hash);
  if (route.kind !== 'doc') {
    return;
  }
  const id = route.edge ? `evidence-${route.edge}` : route.section;
  if (!id) {
    return;
  }
  const target = document.getElementById(id);
  if (target) {
    reveal(target);
    if (target.parentElement instanceof HTMLDetailsElement) {
      target.parentElement.open = true;
    }
    if (route.edge && !target.querySelector('[data-return]')) {
      target.querySelector('td')?.insertAdjacentHTML('beforeend', returnButton());
    }
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (route.edge) {
      target.querySelector<HTMLElement>('.edge-ref')?.focus({ preventScroll: true });
    }
    if (route.edge && activeDocument) {
      target.classList.add('evidence-selected');
      sideEvidence(activeDocument, route.edge);
    }
  }
}
function pageEvidence(doc: AtlasDocument, edgeId?: string) {
  const relations = selectedRelations();
  if (!relations) {
    return '<div class="evidence-block"><span class="tiny-label">本页行为证据</span><p>这个历史版本未记录精确关系索引，不能从当前版本借用执行状态。</p></div>';
  }
  const claims = relations.claims.filter((c) => c.docId === doc.id && (!edgeId || c.id === edgeId));
  const assertions = [
    ...new Map(
      (edgeId
        ? claims.flatMap((c) => c.assertions)
        : (relations.pages?.find((p) => p.docId === doc.id)?.assertions ??
          claims.flatMap((c) => c.assertions))
      ).map((a) => [a.ref, a]),
    ).values(),
  ];
  const executions = [
    ...new Map(
      assertions.flatMap((a) => a.executions).map((e) => [`${e.groupId}/${e.caseId}`, e]),
    ).values(),
  ];
  const passed = executions.filter(
    (e) => e.status === 'passed' && e.runStatus === 'pass' && e.inputFreshness === 'matched',
  ).length;
  const pilotBound = [
    ...new Set(assertions.flatMap((a) => (a.pilotScenario ? [a.pilotScenario.id] : []))),
  ].length;
  const pending = assertions.filter((a) => !a.executions.length && !a.pilotScenario).length;
  const stale = executions.length - passed;
  const executionLabel =
    [passed ? `${passed} 次定向执行通过` : '', pilotBound ? `${pilotBound} 个样板场景通过` : '']
      .filter(Boolean)
      .join(' · ') || '尚无精确执行绑定';
  return `<div class="evidence-block"><span class="tiny-label">${edgeId ? h(edgeId) : '本页'} · 精确断言</span>${badge(`${snapshot ? '历史 · ' : ''}${executionLabel}`, (passed > 0 || pilotBound > 0) && !stale ? 'good' : 'neutral')}<p>${assertions.length} 条断言定位，${pilotBound} 个精确样板场景；${pending} 条尚无精确执行绑定${stale ? `；${stale} 次结果待复核` : ''}。<br>只证明对应断言，不能推出本页全部行为已覆盖。</p><button class="text-button" data-page-executions>查看采集身份与命令 →</button>${edgeId ? `<p><a href="${docRoute(doc.id)}">回到整页证据</a></p>` : ''}<details><summary>结论与图边 ${claims.length}</summary>${claims.map((c) => `<p><button class="edge-ref" data-claim="${h(c.id)}">${h(c.id)}</button> · ${relationLabel(c.kind)} · ${c.assertions.length} 条断言</p>`).join('')}</details></div>`;
}
function scenariosPage(main: HTMLElement) {
  const relations = selectedRelations();
  main.innerHTML = `<div class="breadcrumb"><a href="#/home">架构图谱</a><span>/</span> 故障阅读路线</div><h1>从症状走到责任与证据。</h1><p class="page-intro">入口只索引正文；副作用、重试前提和恢复责任以所选版本的原文为准。</p>${relations ? `<label class="scenario-filter">筛选症状或诊断码<input id="scenario-query" type="search" placeholder="例如 timeout、HOST、readiness、T3"></label><div id="scenario-list" class="scenario-list"></div>` : '<div class="empty">这个历史版本没有故障索引；请使用该版本原有专题，不会显示当前场景。</div>'}`;
  if (!snapshot) {
    main.querySelector('h1')?.insertAdjacentHTML(
      'afterend',
      `<nav class="story-links"><b>对照一次文件问答</b>${Object.keys(scenes)
        .map((v) => `<a href="${storyHref(v as Scenario)}">${scenes[v as Scenario].name} ↗</a>`)
        .join('')}<a href="#/doc/08-failure-and-receipts?outcome=1">查知识去向 ↗</a></nav>`,
    );
  }
  sideEvidence();
  if (!relations) {
    return;
  }
  const update = () => {
    const query = required(
      document.querySelector<HTMLInputElement>('#scenario-query'),
    ).value.toLocaleLowerCase();
    const matches = relations.scenarios.filter((s) =>
      `${s.title} ${s.symptoms?.join(' ')} ${s.diagnostics?.join(' ')}`
        .toLocaleLowerCase()
        .includes(query),
    );
    required(document.querySelector('#scenario-list')).innerHTML =
      matches
        .map(
          (s, i) =>
            `<a class="scenario-card" href="${docRoute(s.docId, s.anchor)}"><span class="eyebrow">${String(i + 1).padStart(2, '0')} / ${h(s.id)}</span><h2>${h(s.title)}</h2><p>${h(s.symptoms?.join(' · ') ?? '')}</p><small>${h(s.diagnostics?.join(' · ') ?? '')}</small><span>进入原文与证据 →</span></a>`,
        )
        .join('') || '<p class="empty">没有匹配场景；可以继续搜索全文或文件。</p>';
  };
  required(document.querySelector('#scenario-query')).addEventListener('input', update);
  update();
}
function healthPage(main: HTMLElement) {
  const health = snapshot ? snapshot.health : catalog.health;
  if (!health) {
    main.innerHTML =
      '<h1>来源与维护</h1><p class="empty">该历史版本未封存维护报告；不会套用今天的源码状态。</p>';
    sideEvidence();
    return;
  }
  const counts = health.changes.reduce<Record<string, number>>((out, c) => {
    out[c.status] = (out[c.status] ?? 0) + 1;
    return out;
  }, {});
  main.innerHTML = `<div class="breadcrumb"><a href="#/home">架构图谱</a><span>/</span> 来源与维护</div><h1>先看来源，再决定复核范围。</h1><p class="page-intro">${h(date(health.sampledAt))} 采样，比较基线 ${h(health.baseline ?? '无')}。${snapshot ? '这是封存时报告。' : '静态页面不会监控采样后的外部变化。'}</p><div class="health-grid"><section><h2>来源与阅读</h2><strong>${health.readings.matched} / ${health.sourceCount}</strong><p>源码阅读哈希匹配；${health.readings.stale} 变化、${health.readings.missing} 缺失。阅读深度另见文件记录。</p></section><section><h2>当前说明</h2><strong>${health.documents.matched} / ${health.documents.total}</strong><p>来源与引用检查匹配；${health.documents.needsReview} 篇需复核。</p></section><section><h2>执行与图形</h2><p>六场景：${h(health.pilot)}<br>渲染：${h(health.render)}<br>定向组：${health.executionGroups.filter((g) => g.status === 'pass' && g.freshness === 'matched').length} / ${health.executionGroups.length} 匹配通过</p></section></div><h2>相对基线的变动输入</h2><p>新增 ${counts.added ?? 0} · 变化 ${counts.changed ?? 0} · 删除 ${counts.removed ?? 0}。影响集合基于正文引用与声明输入；未知动态依赖保守失效。${health.renderNeeds.length} 份图源相对基线变化，其当前渲染状态单独判断。</p><label class="scenario-filter">定位路径<input id="impact-query" type="search" placeholder="例如 sourcePolicy、fixture、Runtime"></label><p id="impact-count" class="muted"></p><div id="impact-list"></div><details><summary>诊断分层 ${health.diagnostics.length} 页</summary>${health.diagnostics.map((d) => `<p><a href="${docRoute(d.id)}">${h(d.title)}</a><br>${d.primary.map(h).join('<br>')}<br>另有 ${d.secondaryCount} 条连带诊断。</p>`).join('') || '<p>当前无文档诊断。</p>'}</details><details><summary>定向执行的输入范围</summary>${health.executionGroups.map((g) => `<p><code>${h(g.id)}</code> · ${h(g.status)} / ${h(g.freshness)}<br>${h(g.scope)}</p>`).join('')}</details>`;
  sideEvidence();
  const update = () => {
    const query = required(
      document.querySelector<HTMLInputElement>('#impact-query'),
    ).value.toLocaleLowerCase();
    const matches = health.impacts.filter((i) => i.path.toLocaleLowerCase().includes(query));
    required(document.querySelector('#impact-count')).textContent =
      `${matches.length} 项匹配；展示前 ${Math.min(matches.length, 24)} 项。`;
    required(document.querySelector('#impact-list')).innerHTML = matches
      .slice(0, 24)
      .map(
        (i) =>
          `<details class="impact-item"><summary><code>${h(i.path)}</code> · ${h(i.status)}</summary><a href="#/files/${encodeURIComponent(i.path)}">阅读文件与消费者 →</a><p>${i.documents.length} 篇声明输入关联，${i.executionGroups.length} 个执行组；正文提及优先。</p><ul>${[
            ...i.documents,
          ]
            .sort((a, b) => Number(b.semantic) - Number(a.semantic))
            .map(
              (d) =>
                `<li><a href="${docRoute(d.id)}">${h(d.title)}</a> · ${d.semantic ? '正文提及' : '输入闭包'}</li>`,
            )
            .join(
              '',
            )}</ul><details><summary>受影响执行组</summary>${i.executionGroups.map(h).join('<br>') || '没有声明关联；不推断动态覆盖。'}</details></details>`,
      )
      .join('');
  };
  required(document.querySelector('#impact-query')).addEventListener('input', update);
  update();
}

// 当前数据与历史快照各自缓存，避免渲染一次对话框就重新解析所有地图。
const caseIndex = new WeakMap<AtlasDocument[], ReturnType<typeof comparisons>>();
function casesForVersion() {
  const all = documents();
  const items = caseIndex.get(all) ?? comparisons(all);
  caseIndex.set(all, items);
  return items;
}
function home(main: HTMLElement) {
  // 历史包若没有记录版本，不能借用当前 package 的版本号。
  const api = (snapshot ?? catalog).publicApi;
  const edition =
    api &&
    typeof api === 'object' &&
    'packageVersion' in api &&
    typeof api.packageVersion === 'string'
      ? `v${api.packageVersion}`
      : '';

  const all = documents();
  overview(
    main,
    all,
    topics(),
    casesForVersion(),
    inventory().files.filter((f) => f.kind === 'source').length,
    all[0]?.metadata.baselineCommit ?? catalog.git.commit,
    snapshot ? `历史快照 ${edition}` : edition || '当前版本',
    () => openSearch('cases'),
  );
  const picker = document.querySelector<HTMLElement>('.snapshot-switch');
  if (picker && !picker.hidden) {
    main.prepend(picker);
  }
}
function markdown(body: string) {
  return DOMPurify.sanitize(marked.parse(body, { async: false, gfm: true }) as string);
}
function docPage(main: HTMLElement, doc: AtlasDocument) {
  activeDocument = doc;
  document.title = `${pageName(doc)} · AlembicAgent`;
  const body = doc.body.replace(
    /```mermaid\r?\n[\s\S]*?```/gu,
    () => '<div class="diagram-placeholder"></div>',
  );
  main.innerHTML = `${docBar(doc)}${doc.errors.length ? `<div class="warning-panel">当前材料有待复核的输入。${doc.errors.map(h).join('<br>')}</div>` : ''}<article class="article prose">${markdown(body)}</article>`;
  sideEvidence(doc);
  connectBar(doc);
  const comparisonsHere = casesForVersion().filter((c) => c.doc === doc.id);
  const prose = required(main.querySelector<HTMLElement>('.prose'));
  if (learningRoute.some(([id]) => doc.id === id)) {
    prose.insertAdjacentHTML('afterbegin', readingPath(documents(), doc.id));
  }
  main.querySelectorAll<HTMLAnchorElement>('.prose a').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (/^https?:/u.test(href)) {
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      return;
    }
    if (href.startsWith('#/')) {
      return;
    }
    const url = new URL(href, `https://atlas.invalid/${doc.path}`);
    const resolved = url.pathname.slice(1);
    const target = documents().find((d) => d.path === resolved);
    if (target) {
      const fragment = decodeURIComponent(url.hash.slice(1));
      link.href = fragment.startsWith('evidence-E-')
        ? docRoute(target.id, undefined, fragment.slice(9))
        : docRoute(target.id, fragment || undefined);
    } else if (resolved === 'evidence/pilot.json') {
      link.href = '#';
      link.addEventListener('click', (event) => {
        event.preventDefault();
        showAsset('组合样板执行回执', selectedPilot());
      });
    } else if (embeddedEvidenceKey(resolved)) {
      link.href = '#';
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const key = embeddedEvidenceKey(resolved);
        const value = key ? (snapshot ?? catalog)[key] : null;
        showAsset(
          '当前阅读版本的专题证据',
          value ?? { status: 'unavailable', meaning: '该历史版本没有记录此项证据。' },
        );
      });
    } else {
      link.removeAttribute('href');
      link.title = '静态文档引用，阅读器未提供该资产';
    }
  });
  const headings = [
    ...main.querySelectorAll<HTMLElement>('.prose h2,.prose h3,.prose h4,.prose h5,.prose h6'),
  ];
  const headingIds = sectionIdentities(
    headings.map((heading) => ({
      level: Number(heading.tagName.slice(1)),
      title: heading.textContent ?? '',
    })),
  );
  headings.forEach((heading, index) => {
    heading.id = headingIds[index];
  });
  for (const item of comparisonsHere) {
    const heading = document.getElementById(item.id);
    const table = heading?.nextElementSibling;
    if (!heading || !(table instanceof HTMLTableElement)) {
      continue;
    }
    const card = document.createElement('div');
    table.before(card);
    showDecision(card, item, table);
    heading.textContent = item.question;
  }
  fillToc(doc);
  main.querySelectorAll<HTMLElement>('.prose code').forEach((code) => {
    if (code.closest('pre')) {
      return;
    }
    const text = code.textContent ?? '';
    if (/^(src|scripts|test|config|docs|alembic-agent-architecture-atlas\/test)\//u.test(text)) {
      const button = document.createElement('button');
      button.className = 'source-ref';
      button.dataset.source = text;
      button.title = text;
      if (text.includes('#case:')) {
        const [p, s] = text.split('#case:');
        let title = s;
        try {
          title = decodeURIComponent(s);
        } catch {
          /*显示原文*/
        }
        button.title = `${p} · ${title}`;
        button.setAttribute('aria-label', button.title);
        button.textContent = code.closest('td') ? `${p.split('/').at(-1)} ↗` : button.title;
      } else {
        const [file, symbol] = text.split('#');
        if (code.closest('td') && symbol) {
          button.textContent = `${file.split('/').at(-1)} · ${symbol}`;
          button.setAttribute('aria-label', text);
        } else {
          button.textContent = text;
        }
      }
      button.addEventListener('click', () => showSource(text));
      code.replaceWith(button);
    }
  });
  // 以页面和原始边编号共同绑定。同名历史页不能借用当前的分类。
  const edgeKinds = new Map(
    (selectedRelations()?.claims ?? [])
      .filter((claim) => claim.docId === doc.id)
      .map((claim) => [claim.id, claim.kind]),
  );
  main.querySelectorAll<HTMLTableRowElement>('.prose tr').forEach((row) => {
    const id = row.cells[0]?.textContent?.trim();
    if (id && /^E-[A-Z0-9-]+-\d{2}$/u.test(id)) {
      row.id = `evidence-${id}`;
      const button = document.createElement('button');
      button.className = 'edge-ref';
      button.textContent = id;
      button.disabled = true;
      button.title = '定位到图中的这条边';
      button.addEventListener('click', () => {
        const graph = [...main.querySelectorAll<HTMLElement>('.diagram-host,.dep-explorer')].find(
          (g) => g.dataset.edges?.split(' ').includes(id),
        );
        if (!graph) {
          toast('图形尚未就绪');
          return;
        }
        if (
          graph.classList.contains('dep-explorer') &&
          paramsOf().has('back') &&
          returnRoute(location.hash)?.split('?')[0] === location.hash.split('?')[0] &&
          paramsOf(returnRoute(location.hash)).get('rel') === id
        ) {
          location.hash = returnRoute(location.hash) ?? '';
          return;
        }
        if (graph.classList.contains('diagram-host')) {
          history.replaceState(
            {},
            '',
            update(location.hash, { edge: undefined, section: undefined, trace: id }),
          );
        }
        graph.dispatchEvent(new CustomEvent('atlas-focus', { detail: id }));
        graph.scrollIntoView({ behavior: 'smooth', block: 'start' });
        sideEvidence(doc, id);
      });
      const kind = document.createElement('small');
      kind.className = 'relation-kind';
      kind.textContent = id.startsWith('E-READ-') ? '情境断言' : relationLabel(edgeKinds.get(id));
      row.cells[0].replaceChildren(button, kind);
    }
  });
  groupReferences(prose);
  // 阅读辅助面板在 Markdown 的锚点装配完成后挂载，不改变原始图源和历史关系。
  if (!snapshot) {
    mountConnections(prose, doc, catalog, showSource);
    const matches: Record<string, [string, string][]> = {
      '02': [
        ['children', '谁能继续派发'],
        ['retry', '历史为空能重试吗'],
      ],
      '03': [
        ['retry', '哪次尝试可以重跑'],
        ['recovery', '超时能否恢复'],
      ],
      '04': [['limit', '九项提议为何只留下八项']],
      '05': [
        ['queue', '排队前与排队后'],
        ['round', '拒绝后能收到什么'],
      ],
      '06': [
        ['terminal', '检查通过就会执行吗'],
        ['round', '对照一次真实读取'],
      ],
      '08': [['knowledge', '工具成功后新增几项']],
      '10': [['quality', '门通过仍会失败吗']],
      '13': [
        ['round', '对照读取、拒绝和取消'],
        ['knowledge', '核对知识去向'],
      ],
    };
    const links = matches[doc.metadata.topic];
    if (links && catalog.flowAsset) {
      const title = prose.querySelector('h1');
      title?.insertAdjacentHTML(
        'afterend',
        `<nav class="flow-entry" aria-label="业务推演"><strong>${icon('branch', 15)} 业务推演</strong>${links.map(([id, label]) => `<a href="#/flows/${id}">${label} ↗</a>`).join('')}</nav>`,
      );
    }
  }
  if (returnRoute(location.hash)) {
    prose.insertAdjacentHTML('afterbegin', returnButton());
  }
  const placeholders = main.querySelectorAll<HTMLElement>('.diagram-placeholder');
  const rendered = [...placeholders].map((host, index) => {
    host.className = 'diagram-host';
    host.innerHTML = '<p class="empty">正在排布图形…</p>';
    const diagram = doc.diagrams[index];
    if (doc.metadata.viewType === 'file-dependency' && doc.diagrams.length === 1) {
      // 旧快照的多块图仍按当时的图源阅读。新页从原始证据行取完整路径，再和该版 AST 交叉核对。
      host.className = 'dep-explorer';
      return scope.dependency(host, explorerOptions('', doc));
    }
    if (diagram) {
      return scope.mermaid(host, diagram, selectGraph, doc, edgeKinds);
    }
    return Promise.resolve();
  });
  const currentScope = scope;
  void Promise.allSettled(rendered).then(() => {
    if (scope === currentScope) {
      // 页面可能先出现证据行。等画布与事件处理器装配好，避免首次点击被丢弃。
      main.querySelectorAll<HTMLButtonElement>('.edge-ref').forEach((button) => {
        button.disabled = false;
      });
      locateRoute();
      const current = parseRoute(location.hash);
      if (!current.edge && !current.section && !paramsOf().has('rel') && !paramsOf().has('view')) {
        const restored = resumeReading();
        const params = paramsOf();
        const trace = params.get('trace');
        const graph =
          trace &&
          Array.from(main.querySelectorAll<HTMLElement>('.diagram-host')).find((n) =>
            n.dataset.edges?.split(' ').includes(trace),
          );
        if (graph) {
          graph.dispatchEvent(new CustomEvent('atlas-focus', { detail: trace }));
          if (
            !restored ||
            graph.getBoundingClientRect().top < 64 ||
            graph.getBoundingClientRect().top > innerHeight - 120
          ) {
            graph.scrollIntoView({ block: 'start' });
          }
        } else if (params.has('condition')) {
          const card = Array.from(main.querySelectorAll<HTMLElement>('[data-condition]')).find(
            (el) => el.dataset.condition === params.get('condition'),
          );
          if (
            card &&
            (!restored ||
              card.getBoundingClientRect().bottom < 80 ||
              card.getBoundingClientRect().top > innerHeight - 120)
          ) {
            card.scrollIntoView({ block: 'center' });
          }
        } else {
          restoreJourney();
        }
      }
    }
  });
}
function reveal(target: Element) {
  for (let current = target.parentElement; current; current = current.parentElement) {
    if (current instanceof HTMLDetailsElement) {
      current.open = true;
    }
  }
}
// 阅读路径先呈现问题、结论和流向。证据表留在对应图下，收到深链或图中点击时自动展开。
function groupReferences(article: HTMLElement) {
  for (const placeholder of article.querySelectorAll('.diagram-placeholder')) {
    const heading = placeholder.nextElementSibling;
    if (heading?.tagName !== 'H3' || heading.textContent?.trim() !== '本图术语说明') {
      continue;
    }
    const evidence = document.createElement('details');
    evidence.className = 'sources';
    heading.before(evidence);
    let cursor: Element | null = heading;
    while (
      cursor &&
      !cursor.matches('h2,h1,.diagram-placeholder') &&
      (cursor === heading || !/^H[3-6]$/u.test(cursor.tagName))
    ) {
      const next: Element | null = cursor.nextElementSibling;
      const end = cursor.matches('table') && cursor.querySelector('.edge-ref');
      evidence.append(cursor);
      if (end) {
        break;
      }
      cursor = next;
    }
    const count = evidence.querySelectorAll('.edge-ref').length;
    if (!count) {
      evidence.replaceWith(...evidence.childNodes);
      continue;
    }
    evidence.insertAdjacentHTML(
      'afterbegin',
      `<summary>${icon('book', 16)} 查看实现与测试依据 <small>${count} 条关系</small>${icon('right', 15)}</summary>`,
    );
  }
  for (const table of article.querySelectorAll('table')) {
    if (table.closest('.table-scroll')) {
      continue;
    }
    const wrap = document.createElement('div');
    wrap.className = 'table-scroll';
    table.before(wrap);
    wrap.append(table);
    if (table.querySelector('.edge-ref')) {
      table.classList.add('evidence-table');
      if (
        activeDocument?.metadata.viewType === 'file-dependency' &&
        Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr')).every(
          (r) => r.cells[2]?.textContent?.trim() === '未覆盖：静态导入由源码核对，行为断言见下文。',
        )
      ) {
        // 同一张表的静态证明只解释一次，原始行和历史证据仍保留。
        wrap.insertAdjacentHTML(
          'beforebegin',
          '<p class="muted">本表核对直接导入。要验证运行行为，请看图下的调用与测试链接。</p>',
        );
        for (const row of table.querySelectorAll('tr')) {
          row.cells[2]?.remove();
        }
        table.classList.add('dependency-proof');
      }
      const fields = [...table.querySelectorAll('thead th')].map(
        (c) => c.textContent?.trim() ?? '',
      );
      table.querySelectorAll('tbody tr').forEach((row) => {
        [...row.querySelectorAll('td')].forEach((td, i) => {
          td.dataset.field = fields[i];
        });
      });
    }
  }
  // 原始资料保留在正文内，先读主线的读者不必逐项穿过文件清单与版本沿革。
  if (activeDocument?.metadata.viewType === 'architecture') {
    const h2 = [...article.querySelectorAll(':scope > h2')];
    for (const h of h2) {
      if (
        !/^(输入、输出与副作用|从这些文件开始|已知边界与未验证范围|失败、取消与恢复的实现细节|.*的补充说明|补充核对|实现细节与边界)/u.test(
          h.textContent ?? '',
        )
      ) {
        continue;
      }
      const details = document.createElement('details');
      details.className = 'reference-fold';
      const summary = document.createElement('summary');
      summary.textContent = h.textContent;
      details.append(summary);
      h.before(details);
      summary.id = h.id;
      while (
        details.nextElementSibling &&
        !details.nextElementSibling.matches('h2,.reading-path')
      ) {
        details.append(details.nextElementSibling);
      }
      h.remove();
    }
  }
}
function selectGraph(label: string) {
  const id = label.match(/E-[A-Z0-9-]+-\d{2}/u)?.[0];
  if (id) {
    const row = document.getElementById(`evidence-${id}`);
    if (row) {
      document.querySelectorAll('.evidence-selected').forEach((n) => {
        n.classList.remove('evidence-selected');
      });
      row.classList.add('evidence-selected');
      if (activeDocument) {
        sideEvidence(activeDocument, id);
        history.replaceState(
          {},
          '',
          update(location.hash, { edge: id, section: undefined, trace: undefined }),
        );
      }
      reveal(row);
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast(`已定位 ${id}`);
    } else {
      toast('当前页没有对应证据行');
    }
    return;
  }
  // 新图用角色名。由相邻术语表查到同一版本的实现，歧义时展示候选。
  for (const row of document.querySelectorAll<HTMLTableRowElement>('.prose tr')) {
    if (row.cells[0]?.textContent?.trim() !== label) {
      continue;
    }
    const ref = row.cells[1]?.querySelector<HTMLElement>('[data-source]')?.dataset.source;
    if (ref) {
      showSource(ref);
      return;
    }
  }
  // 时序图中的参与者可以跨多个实现，例如同一列的运行时与模型端口。
  const contacts =
    activeDocument?.diagrams
      .flatMap((d) => sequenceSteps(d.source))
      .filter((st) => st.from === label || st.to === label) ?? [];
  if (contacts.length && activeDocument) {
    const selected = activeDocument;
    const panel = required(document.querySelector('#source-details'));
    panel.innerHTML = `<h2>${h(label)}</h2><p>选择一次交接，查看对应的调用双方与断言。</p>${contacts.map((st) => `<a class="search-result" href="${docRoute(selected.id, undefined, st.edge)}"><strong>${h(st.action)}</strong><small>${h(st.edge)}</small><p>${h(selected.rows.find((r) => r.id === st.edge)?.code.replaceAll(String.fromCharCode(96), '') ?? '')}</p></a>`).join('')}`;
    required(document.querySelector<HTMLDialogElement>('#source-dialog')).showModal();
    return;
  }
  const basename = label.split(' · ')[0];
  const matches =
    activeDocument?.inputFiles.filter((p) => p === basename || p.endsWith(`/${basename}`)) ?? [];
  if (matches.length === 1) {
    showSource(matches[0]);
  } else {
    showAsset('节点来源', matches.length ? matches : ['外部端口或概念节点；请参阅本图术语表。']);
  }
}
function showAsset(title: string, value: unknown) {
  const dialog = required(document.querySelector<HTMLDialogElement>('#source-dialog'));
  required(document.querySelector('#source-details')).innerHTML =
    `<h2>${h(title)}</h2><pre class="asset-json">${h(JSON.stringify(value, null, 2))}</pre>`;
  if (!dialog.open) {
    dialog.showModal();
  }
}
function showSource(ref: string) {
  const [file, ...parts] = ref.split('#');
  const symbol = parts.join('#');
  const entry = inventory().files.find((f) => f.path === file);
  const reading = (snapshot ? (snapshot.readings ?? []) : (catalog.readings ?? [])).find(
    (r) => r.path === file,
  );
  const importing = inventory().edges.filter((e) => e.to === file);
  const related = documents()
    .filter((d) => d.inputFiles.includes(file))
    .sort((a, b) => Number(b.body.includes(file)) - Number(a.body.includes(file)));
  const review = documents().find((d) => d.path === reading?.reviewPage);
  const scenarios =
    selectedRelations()?.scenarios.filter((s) =>
      selectedRelations()?.claims.some(
        (c) => c.docId === s.docId && c.sourceRefs.some((r) => r.split('#')[0] === file),
      ),
    ) ?? [];
  let name = symbol;
  if (symbol.startsWith('case:')) {
    try {
      name = decodeURIComponent(symbol.slice(5));
    } catch {
      /*错误锚点原样显示*/
    }
  }
  const dialog = required(document.querySelector<HTMLDialogElement>('#source-dialog'));
  required(document.querySelector('#source-details')).innerHTML =
    `<div class="source-heading"><span class="eyebrow">REPOSITORY RELATIVE REFERENCE</span><h2>${h(file.split('/').at(-1))}</h2><code class="full-path">${h(file)}</code>${name ? `<p class="symbol-name">${h(name)}</p>` : ''}<button class="button primary" id="copy-source">复制路径与锚点</button> <a class="button" id="open-deps" href="#/files/${encodeURIComponent(file)}">查看直接依赖</a></div><div class="source-metrics">${badge(entry?.kind ?? 'Atlas fixture')}${badge(reading ? `${reading.reading} · ${readingFreshness(entry, reading)}` : '未记录语义阅读')}${entry ? `<span>${entry.lines} 行 · ${importing.length} 条被依赖边</span>` : ''}</div><p>${h(reading?.role ?? '此引用在正文证据表中解释，定位不能代替行为覆盖。')}</p><p class="muted">${h(reading?.basis ?? '样板的执行状态由独立回执绑定。')}</p>${entry ? `<code class="digest">${h(entry.sha256)}</code>` : ''}${reading?.flow ? `<h3>行为链</h3><p>${h(reading.flow)}</p>` : ''}${reading?.risks?.length ? `<h3>失败与边界</h3><ul>${reading.risks.map((r) => `<li>${h(r)}</li>`).join('')}</ul>` : ''}${review ? `<p>${anchor(review, '阅读本次复核依据 →')}</p>` : ''}${reading?.tests?.length ? `<details><summary>已定位测试 ${reading.tests.length}（不等于执行通过）</summary>${reading.tests.map((r) => `<p><button class="source-ref" data-reading-test="${h(r)}">${h(r)}</button></p>`).join('')}</details>` : ''}${scenarios.length ? `<h3>相关故障入口</h3>${scenarios.map((s) => `<p><a href="${docRoute(s.docId, s.anchor)}">${h(s.title)}</a></p>`).join('')}` : ''}<h3>引用它的图谱页面 · 正文提及优先</h3><ul>${related.map((d) => `<li>${anchor(d)}</li>`).join('') || '<li>此库存文件尚未被专题引用。</li>'}</ul><p class="muted">这里提供可复制定位；没有配置代码托管地址或编辑器协议。</p>`;
  const pos = snapshot ? '' : locationText(catalog, ref);
  const note = document.createElement('p');
  note.className = 'source-locus';
  note.textContent = pos
    ? `${symbol.startsWith('case:') ? '用例范围' : '声明范围'} · ${pos}`
    : symbol.startsWith('L')
      ? `导入位置 · ${symbol}`
      : '此定位未记录单独的行段';
  const box = required(dialog.querySelector('.source-heading'));
  box.querySelector('#copy-source')?.before(note);
  if (symbol.startsWith('case:')) {
    const proof = selectedRelations()
      ?.claims.flatMap((c) => c.assertions)
      .find((a) => a.ref === ref);
    const pilot = selectedPilot()?.scenarios.find((x) => x.fullName?.endsWith(` ${name}`));
    const linked = proof?.executions.filter(
      (r) => r.inputFreshness === 'matched' && r.runStatus === 'pass' && r.status === 'passed',
    ).length;
    const badge = document.createElement('p');
    badge.className = 'source-scope';
    badge.textContent = pilot
      ? `${!snapshot && catalog.pilotFreshness === 'matched' && pilot.status === 'pass' ? '受控用例已通过' : '所选版本的受控记录'} · ${pilot.assertion}`
      : linked
        ? `已绑定 ${linked} 条通过记录。用例定位不能替代对具体分支的判断。`
        : '仅定位到此用例，未绑定本版通过记录。';
    note.after(badge);
  }
  const deps = box.querySelector<HTMLElement>('#open-deps');
  if (!entry && deps) {
    deps.hidden = true;
  }
  document.querySelectorAll<HTMLElement>('[data-reading-test]').forEach((n) => {
    n.addEventListener('click', () => showSource(n.dataset.readingTest ?? ''));
  });
  required(document.querySelector('#copy-source')).addEventListener('click', () => {
    void navigator.clipboard
      .writeText(pos ? `${ref} · ${pos}` : ref)
      .then(() => toast('已复制来源定位'))
      .catch(() => {
        const el = required(document.querySelector('#source-details .full-path'));
        const range = document.createRange();
        range.selectNodeContents(el);
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(range);
        toast('剪贴板不可用，已选中路径。');
      });
  });
  document.querySelectorAll('#source-details a').forEach((a) => {
    a.addEventListener('click', () => dialog.close());
  });
  if (!dialog.open) {
    dialog.showModal();
  }
}
function explorerOptions(root: string, doc?: AtlasDocument) {
  return {
    inventory: inventory(),
    documents: documents(),
    readings: snapshot ? (snapshot.readings ?? []) : catalog.readings,
    root,
    doc,
    source: showSource,
    evidence: (id: string) => {
      if (doc) {
        location.hash = readingDestination(docRoute(doc.id, undefined, id));
      }
    },
  };
}
function filePage(main: HTMLElement, requested: string) {
  const inv = inventory();
  if (requested && !inv.files.some((f) => f.path === requested)) {
    main.innerHTML =
      '<div class="error-panel"><h1>当前库存没有这个文件</h1><p>该路径可能是外部包、历史文件或无效地址；不会替换成另一个实现。</p><a href="#/files">回到文件索引 →</a></div>';
    sideEvidence();
    return;
  }
  const file =
    inv.files.find((f) => f.path === requested) ??
    inv.files.find((f) => f.path === 'src/agent/service/AgentService.ts') ??
    inv.files[0];
  if (!file) {
    main.innerHTML = '<div class="empty">当前快照无文件库存。</div>';
    return;
  }
  document.title = '文件索引 · AlembicAgent';
  main.innerHTML = `<div id="doc-bar"><div class="crumbs"><a href="#/home">首页</a>${icon('right', 14)} 文件索引 <span class="status-mark status-guide">${snapshot ? '历史' : '当前'}</span></div><div class="doc-actions">${iconButton('focus-mode', 'panel', '切换专注阅读')}</div></div>
  <section class="dep-directory"><h1>文件与依赖</h1><p class="page-intro">全库 ${inv.files.length} 个文件，${inv.edges.length} 条仓内导入声明。选择文件查看它引用谁、谁引用它。全图保留中心文件的一跳依赖及已展开项。相邻只看所选文件的一跳。</p>
  <div id="dependency-graph" class="dep-explorer"></div>
  <details class="unresolved"><summary>未解析的声明 · ${inv.unresolved.length}</summary><p>这些声明未推断目标，也不计入画布连线。</p><pre>${h(JSON.stringify(inv.unresolved, null, 2))}</pre></details></section>`;
  sideEvidence();
  const btn = required(main.querySelector<HTMLButtonElement>('#focus-mode'));
  btn.onclick = () => {
    btn.setAttribute('aria-pressed', String(document.body.classList.toggle('focus-mode')));
  };
  if (!snapshot) {
    main.querySelector('.page-intro')?.insertAdjacentHTML('afterend', chain('files', documents()));
  }
  main.querySelector('.dep-directory')?.insertAdjacentHTML('afterbegin', returnButton());
  void scope.dependency(
    required(main.querySelector<HTMLElement>('#dependency-graph')),
    explorerOptions(file.path),
  );
}
async function verifyPage(main: HTMLElement) {
  if (snapshot) {
    main.innerHTML =
      '<div class="warning-panel"><h1>历史快照只读</h1><p>历史内容不写入当前渲染回执。请选择当前采样再开始验证。</p><a href="?verify=1">验证当前采样 →</a></div>';
    sideEvidence();
    return;
  }
  const controller = new AbortController();
  verification = controller;
  // 即使开始请求尚未返回，也不能把旧 pass 展示成这次验证已通过。
  catalog.renderFreshness = 'pending';
  const active = () => !controller.signal.aborted && verification === controller;
  main.innerHTML =
    '<div class="breadcrumb">图谱验证 / 浏览器实际渲染</div><h1>逐图生成 SVG</h1><a href="./">返回图谱 →</a><p>逐一渲染本次采样的 Mermaid 图源，保留最近成功回执并另记最近尝试。文件依赖交互画布的阅读与操作需另外验证。离开页面会停止未提交的验证；已发送的保存请求以服务端回执为准。</p><p id="verify-progress" role="status">准备中…</p><div id="verify-stage" class="verify-stage"></div><pre id="verify-result"></pre>';
  sideEvidence();
  const progress = required(main.querySelector('#verify-progress'));
  const output = required(main.querySelector('#verify-result'));
  const stage = required(main.querySelector<HTMLElement>('#verify-stage'));
  let id: string | undefined,
    settled = false;
  const post = async (message: unknown) => {
    const response = await fetch('/__atlas-render-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!response.ok) {
      throw new Error(`验证记录未保存：${await response.text()}`);
    }
    return (await response.json()) as { attempt: RenderAttempt };
  };
  try {
    const diagrams = catalog.documents.flatMap((d) => d.diagrams);
    const inputFingerprint = await digestText(renderInputKey(diagrams, catalog.rendererVersion));
    controller.signal.throwIfAborted();
    let started: { attempt: RenderAttempt } | undefined;
    for (let retry = 0; retry < 3; retry++) {
      controller.signal.throwIfAborted();
      const observed = await post({ action: 'inspect' });
      controller.signal.throwIfAborted();
      try {
        started = await post({
          action: 'begin',
          inputFingerprint,
          expectedAttemptId: observed.attempt?.id ?? null,
        });
        break;
      } catch (error: unknown) {
        if (!String(error).includes('Render authority changed') || retry === 2) {
          throw error;
        }
      }
    }
    if (!started) {
      throw new Error('无法获得验证身份');
    }
    id = started.attempt.id;
    controller.signal.throwIfAborted();
    catalog.renderAttempt = started.attempt;
    catalog.renderFreshness = 'stale';
    sideEvidence();
    const receipt = await verifyDiagrams(
      diagrams,
      catalog.rendererVersion,
      stage,
      (text) => {
        if (active()) {
          progress.textContent = text;
        }
      },
      controller.signal,
    );
    controller.signal.throwIfAborted();
    const result = await post({ action: 'finish', id, receipt });
    settled = true;
    // 保存一经发出就按服务端终态对账；只更新同一 attempt 的数据，不触碰离开后的 DOM。
    if (catalog.renderAttempt?.id === id) {
      catalog.renderAttempt = result.attempt;
      catalog.renderFreshness = result.attempt.status === 'pass' ? 'matched' : 'stale';
      if (result.attempt.status === 'pass') {
        catalog.renderReceipt = receipt;
      }
    }
    if (!active()) {
      return;
    }
    progress.textContent =
      result.attempt.status === 'pass'
        ? `全部 ${receipt.results.length} 张图已实际渲染，回执已保存。`
        : '最近一次渲染失败；旧成功记录仅供参考。';
    output.textContent = JSON.stringify(
      {
        ok: result.attempt.status === 'pass',
        diagrams: receipt.results.length,
        renderer: receipt.rendererVersion,
        checkedAt: receipt.checkedAt,
        errors: result.attempt.errors,
      },
      null,
      2,
    );
    output.setAttribute('data-status', result.attempt.status);
    sideEvidence();
  } catch (error: unknown) {
    if (active()) {
      progress.textContent = `验证未完成：${error instanceof Error ? error.message : String(error)}`;
      output.setAttribute('data-status', 'fail');
    }
  } finally {
    if (id && !settled) {
      try {
        const cancelled = await post({ action: 'cancel', id });
        if (catalog.renderAttempt?.id === id) {
          catalog.renderAttempt = cancelled.attempt;
        }
        if (active()) {
          sideEvidence();
        }
      } catch (error: unknown) {
        console.warn('Render attempt cancellation was superseded or could not be recorded', error);
      }
    }
  }
}

function render() {
  verification?.abort();
  scope.dispose();
  scope = new DiagramScope();
  activeDocument = undefined;
  shell();
  const main = required(document.querySelector<HTMLElement>('#main-content'));
  if (new URL(location.href).searchParams.has('snapshot') && !snapshot) {
    main.innerHTML =
      '<div class="error-panel"><h1>没有找到指定的历史快照</h1><p>这个地址不会冒用当前工作树作为历史记录。</p><a href="/">返回当前图谱 →</a></div>';
    sideEvidence();
    return;
  }
  if (new URL(location.href).searchParams.has('verify')) {
    void verifyPage(main);
    return;
  }
  const route = parseRoute(location.hash);
  if (route.kind === 'flows') {
    if (snapshot || !catalog.flowAsset) {
      main.innerHTML =
        '<p class="empty">当前版本未附带推演证据。<a href="#/doc/13-complete-sequence">查看原时序</a></p>';
      return;
    }
    const key = location.hash;
    main.innerHTML = '<p class="empty">正在读取业务推演…</p>';
    window.scrollTo({ top: 0, behavior: 'instant' });
    void import('./flow-view')
      .then(({ mountFlow }) => {
        if (main.isConnected && location.hash === key) {
          mountFlow(main, catalog, {
            search: () => openSearch('flows'),
            toast,
            copyFallback: (url) => showAsset('复制推演链接', url),
          });
        }
      })
      .catch((e: unknown) => {
        if (main.isConnected) {
          main.innerHTML = `<p class="error-panel">业务推演未加载。${h(e instanceof Error ? e.message : '请重新打开')} <a href="#/doc/13-complete-sequence">阅读原时序</a></p>`;
        }
      });
    return;
  }
  if (route.kind === 'home') {
    home(main);
  } else if (route.kind === 'doc') {
    const doc = documents().find(
      (d) => d.id === (route.id === 'story' && !snapshot ? journeyId : route.id),
    );
    if (doc) {
      docPage(main, doc);
    } else {
      main.innerHTML =
        '<div class="error-panel"><h1>这份阅读版本没有该文档</h1><p>检查当前／历史版本，或返回起点选择已有专题。</p><a href="#/home">回到阅读起点 →</a></div>';
      sideEvidence();
    }
  } else if (route.kind === 'scenarios') {
    scenariosPage(main);
  } else if (route.kind === 'health') {
    healthPage(main);
  } else if (route.kind === 'files') {
    filePage(main, route.id);
  } else {
    main.innerHTML = '<h1>无法识别这个阅读地址</h1><a href="#/home">回到阅读起点</a>';
    sideEvidence();
  }
  document.querySelectorAll<HTMLAnchorElement>('.sidebar a').forEach((a) => {
    if (a.hash === (location.hash.split('?')[0] || '#/home')) {
      a.classList.add('active');
      const side = a.closest<HTMLElement>('#sidebar');
      if (side && a.offsetTop > side.offsetHeight - 80) {
        side.scrollTop = Math.max(0, a.offsetTop - 160);
      }
    }
  });
  if (!route.section && !route.edge) {
    if (!resumeReading()) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  } else if (route.kind !== 'doc') {
    // 文档里的图完成布局后再定位一次，避免异步插图把刚要点击的测试行挤出屏幕。
    locateRoute();
  }
}
window.addEventListener('hashchange', () => {
  void navigate();
});
window.addEventListener('popstate', () => {
  // hashchange 已经处理文档导航。只有切换快照、哈希不变时需要单独处理。
  const selected = new URL(location.href).searchParams.get('snapshot');
  if ((snapshot?.id ?? null) !== selected) {
    void navigate();
  }
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    setOutline(false);
    if (document.querySelector('#sidebar.open')) {
      document.querySelector<HTMLButtonElement>('#nav-close')?.click();
    }
    const expanded = document.querySelector('.diagram-host.expanded');
    expanded?.classList.remove('expanded');
    const full = expanded?.querySelector('button[data-zoom="full"]');
    if (full) {
      full.textContent = '全屏';
    }
  }
  if (
    event.target instanceof Element &&
    event.target.closest('input,select,textarea,[contenteditable],dialog')
  ) {
    return;
  }
  if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
    event.preventDefault();
    openSearch(parseRoute(location.hash).kind === 'flows' ? 'flows' : 'docs');
    document.querySelector<HTMLInputElement>('#search-input')?.focus();
  }
});
window.addEventListener('pagehide', () => {
  scope.dispose();
  navigation.cancel();
  verification?.abort();
});
// 首屏仅载入当前数据，所有历史和图引擎按进入相应视图后读取。
async function boot() {
  app.innerHTML =
    '<main><h1>AlembicAgent · 架构图谱</h1><p role="status">正在读取当前采样…</p></main>';
  try {
    catalog = await loader.current();
    shell();
    await navigate();
  } catch (error: unknown) {
    app.innerHTML = `<main class="error-panel"><h1>图谱数据加载失败</h1><p>${h(error instanceof Error ? error.message : error)}</p><button id="retry-boot">重新读取</button></main>`;
    required(document.querySelector('#retry-boot')).addEventListener('click', () => {
      void boot();
    });
  }
}
void boot();
