import { docRoute } from '../scripts/relations.mjs';
import { type AtlasDocument, type Catalog, escapeHtml as h, type PilotReceipt } from './model';
import { paramsOf, replaceReading, returnRoute } from './reading-state';
import { icon } from './visuals';

export const journeyId = '13-complete-sequence';
export const scenes = {
  success: {
    name: '读取成功',
    step: 'second',
    report: '文件处理器读出 42。第二次模型请求带上了文件内容。',
    result: '成功信封',
    turn: 'M2 收到 42',
  },
  denied: {
    name: '请求被拒绝',
    step: 'refusal',
    report: '这次提议执行未获准的 terminal。管线拒绝，路由和处理器都没有启动。',
    result: '只有拒绝结果',
    turn: 'M2 收到拒绝',
  },
  'cancel-after': {
    name: '执行中取消',
    step: 'cancel',
    report: '收到成功回执后，宿主回调请求取消。已读到 42，工具历史保留，第二轮没有发出。',
    result: '成功信封保留',
    turn: '没有 M2',
  },
  partial: {
    name: '部分读取',
    step: 'second',
    report: '同时读取两个文件。已有文件返回 42，另一个文件缺失，两个结果一起传给模型。',
    result: '部分成功',
    turn: 'M2 收到内容和错误',
  },
  'cancel-before': {
    name: '预检取消',
    step: 'preflight',
    report: '进入服务时取消信号已触发。没有创建运行实例，也未发送模型请求。',
    result: '无工具记录',
    turn: '没有 M1',
  },
  timeout: {
    name: '模型超时',
    step: 'deadline',
    report: '首轮脚本模型一直没有回应。运行期限到达时，尚未收到工具请求。',
    result: '无工具记录',
    turn: 'M1 未返回',
  },
} as const;
export type Scenario = keyof typeof scenes;
const actors = ['宿主', '服务', '构建器', '运行实例', '模型', '工具管线', '处理器', '消费方'];
const roles = [
  '宿主输入与取消信号',
  'AgentService',
  'AgentRuntimeBuilder',
  'AgentRuntime',
  '脚本 Provider',
  '管线、适配器与路由',
  'code.read 文件处理器',
  '接收 AgentRunResult 的调用方',
];
type Step = {
  key: string;
  from: number;
  to: number;
  name: string;
  edge: string;
  note: string;
  tag?: string;
  direct?: boolean;
};
const slice = (n: number) => `E-SLICE-${String(n).padStart(2, '0')}`;
// 只投影本次选择涉及的交接。没有进入的执行器、没有发出的下一轮均不创建箭头。
export function story(id: Scenario): Step[] {
  const denied = id === 'denied',
    partial = id === 'partial',
    steps: Step[] = [];
  const add = (
    key: string,
    from: number,
    to: number,
    name: string,
    edge: string,
    note: string,
    tag = '',
    direct = false,
  ) => {
    steps.push({ key, from, to, name, edge, note, tag, direct });
  };
  const finish = (edge: string) => {
    add(
      'deliver',
      1,
      7,
      '交付运行结果',
      edge,
      `服务交付运行状态、回复和工具历史。${scenes[id].report} 文件问答不调用知识写入端口。`,
      '',
      true,
    );
    return steps;
  };
  add(
    'input',
    0,
    1,
    '提交请求',
    'E-T02-C1-01',
    '宿主先注入模型、工具目录和路由。请求选择单次策略，工具范围只列出 code。服务校验并编译配置。',
  );
  if (id === 'cancel-before') {
    add(
      'preflight',
      1,
      1,
      '预检发现取消',
      'E-STATE-01',
      'Service 在构建前返回 aborted。构建器、模型和路由的调用次数均为零。',
      '',
      true,
    );
    return finish('E-STATE-01');
  }
  add(
    'build',
    1,
    2,
    '调用构建器',
    'E-T13-C1-01',
    'Service 调用注入实例的 build。服务文件只导入构建器的类型，实例由宿主提供。',
  );
  add(
    'built',
    2,
    1,
    '交回实例',
    'E-T02-C2-01',
    '构建器把策略、能力、模型和工具路由绑定到新实例。此时尚未请求模型。',
  );
  add(
    'execute',
    1,
    3,
    '启动执行',
    slice(1),
    'Service 调用 runtime.execute。服务返回的 runId 对应 Agent 实例，工具资源另有独立的运行标识。',
  );
  add(
    'first',
    3,
    4,
    '发送第一轮',
    slice(2),
    '运行实例组装消息和可用工具，复查取消信号，调用注入的 chatWithTools。这里使用受控脚本。',
    'M1',
  );
  if (id === 'timeout') {
    add(
      'deadline',
      3,
      3,
      '运行期限到达',
      'E-STATE-05',
      '首轮调用没有完成，期限先到。没有工具分派，也不能补造回执。',
      '',
      true,
    );
    add('cut', 3, 1, '报告超时', 'E-STATE-05', '服务处理本次运行拥有的超时，输出 timeout。');
    return finish('E-STATE-05');
  }
  add(
    'proposal',
    4,
    3,
    denied ? '提议终端操作' : '提出读取',
    slice(3),
    denied
      ? '拒绝样板单独提出 terminal.exec，模型调用标识为 pilot-denied。它不属于文件读取的执行路径。'
      : `脚本在首轮提出 code.read，fc.id 为 pilot-read。${partial ? '请求同时包含 sample.ts 和 missing.ts。' : '请求只包含 sample.ts。'}此时还没有文件内容。`,
    denied ? 'T2' : 'T1',
  );
  add(
    'gate',
    3,
    5,
    '核对允许范围',
    slice(4),
    '工具前置钩子允许后才进入管线。默认链先检查工具、动作、参数边界和运行策略，再处理重复请求。',
  );
  if (denied) {
    add(
      'refusal',
      5,
      3,
      '退回拒绝结果',
      'E-T13-R2-02',
      'allowlistGate 拒绝未列出的 terminal。保留一条带错误的工具记录，没有执行上下文、宿主分派或路由信封。',
      'T2',
      true,
    );
  } else {
    add(
      'authorize',
      5,
      5,
      '调度并复查',
      slice(8),
      '桥接在分派前再查取消。适配器创建上下文，路由核对权限。获得执行位置后还要复查宿主可用性和当前权限。',
    );
    add(
      'read',
      5,
      6,
      '处理器读取',
      slice(10),
      '路由按注册表调用 code.read。handleRead 处理文件列表，readSingleFile 核对项目路径后调用文件系统。读取没有经过终端。',
    );
    add(
      'payload',
      6,
      5,
      '返回文件内容',
      slice(11),
      partial
        ? '一个文件返回原文，另一个返回错误。处理器保留成功项，适配器据此给出 partial。'
        : '临时文件内容包含 answer = 42。读出的外部文本保持不可信标记，不能当作模型执行指令。',
    );
    add(
      'receipt',
      5,
      3,
      '保存工具回执',
      slice(14),
      '适配器生成独立的 envelope.callId。管线返回后，运行实例先把工具条目写入本次循环和运行历史，再通知 onToolCall。',
      'R1',
      true,
    );
  }
  if (id === 'cancel-after') {
    add(
      'cancel',
      0,
      3,
      '回执后请求取消',
      'E-STATE-04',
      '回调触发 abort。已确认的成功信封仍在历史中。模型只被调用一次。这里没有模拟在文件读取中途抢占处理器。',
      '',
      true,
    );
    add(
      'cut',
      3,
      1,
      '结束本次循环',
      'E-T13-R1-03',
      '运行以中断结束。已完成的读取不会被撤销，不能据此推断第二次请求发出。',
    );
    return finish('E-STATE-04');
  }
  add(
    'pair',
    3,
    3,
    '按原调用配对',
    slice(15),
    denied
      ? '工具消息沿用模型的 pilot-denied。没有生成路由信封，仍能把拒绝原因送回模型。'
      : '将工具内容按预算投影给模型。toolCallId 沿用 pilot-read，与适配器生成的 envelope.callId 分开。',
    denied ? 'T2' : 'T1',
  );
  add(
    'second',
    3,
    4,
    '发送第二轮',
    slice(16),
    denied
      ? '第二次请求中的工具消息匹配 pilot-denied，含 terminal 拒绝信息，没有 42。'
      : partial
        ? '第二次请求中匹配 pilot-read 的消息同时包含 42、missing.ts 和错误。'
        : '第二次请求中 role 为 tool 的消息，通过 toolCallId 匹配 pilot-read，内容含 answer = 42。这是模型收到 42 的直接证据。',
    'M2',
    true,
  );
  add(
    'answer',
    4,
    3,
    '脚本返回文本',
    slice(17),
    '脚本给出固定回复“已核对工具回执。”这句话不能证明读到了什么，也不能证明工具成功。',
  );
  add(
    'result',
    3,
    1,
    '返回运行历史',
    slice(18),
    '运行实例交回消息、历史和用量。Service 根据运行结果归类状态，工具状态单独保留。',
  );
  return finish(denied ? 'E-T13-R2-02' : slice(18));
}
// 投影到受控结果时按情境选取对应断言。不能用成功样板的第二轮证明拒绝或部分读取。
export function proofFor(id: Scenario, item: Step) {
  const proof: Record<Scenario, string> = {
    success: 'E-READ-01',
    denied: 'E-READ-02',
    'cancel-after': 'E-READ-03',
    partial: 'E-READ-04',
    'cancel-before': 'E-READ-05',
    timeout: 'E-READ-06',
  };
  return item.direct ? proof[id] : item.edge;
}
export function readScene(query: string) {
  const p = new URLSearchParams(query),
    raw = p.get('scene') ?? '';
  const id = Object.hasOwn(scenes, raw) ? (raw as Scenario) : 'success';
  const step = story(id).find((s) => s.key === p.get('step'))?.key ?? scenes[id].step;
  return { id, step };
}
export const storyHref = (id: Scenario, step?: string) =>
  `${docRoute(journeyId)}?scene=${id}&step=${step ?? scenes[id].step}`;
const pages = (docs: AtlasDocument[], id: string) =>
  docs.find((d) => d.rows.some((r) => r.id === id));
export function proofLink(docs: AtlasDocument[], edge: string, label: string) {
  const doc = pages(docs, edge);
  return doc
    ? `<a href="${docRoute(doc.id, undefined, edge)}">${h(label)} ${icon('northeast', 13)}</a>`
    : '';
}
export const routeToFile = (path: string) => `#/files/${encodeURIComponent(path)}`;
export function locationText(catalog: Catalog, ref: string) {
  const rows = catalog.sourceLocations?.[ref];
  if (!rows?.length) {
    return '';
  }
  return rows.map(([a, b]) => (a === b ? `L${a}` : `L${a}–${b}`)).join('、');
}
export function testFor(pilot: PilotReceipt, id: Scenario) {
  const title = pilot.scenarios
    .find((s) => s.id === id)
    ?.fullName?.split(' > ')
    .at(-1);
  return title
    ? `alembic-agent-architecture-atlas/test/pilot.test.ts#case:${encodeURIComponent(title)}`
    : '';
}
const lane = (flow: Step) => {
  if (flow.from === flow.to) {
    return `<i class="j-loop" style="--col:${flow.from}">↻</i>`;
  }
  return `<i class="j-line ${flow.from > flow.to ? 'backward' : ''}" style="--start:${Math.min(flow.from, flow.to)};--span:${Math.abs(flow.to - flow.from)}"></i>`;
};
export function mountJourney(host: HTMLElement, catalog: Catalog, open: (ref: string) => void) {
  const { documents: docs, pilot } = catalog;
  if (!pilot) {
    return;
  }
  let { id, step } = readScene(paramsOf().toString());
  if (!paramsOf().has('scene') && !paramsOf().has('step')) {
    step = 'input';
  }
  host.className = 'journey';
  host.setAttribute('aria-label', '文件问答运行时序');
  host.innerHTML = `<div class="j-tabs" role="group" aria-label="选择运行条件">${Object.entries(
    scenes,
  )
    .map(([key, v]) => `<button type="button" data-scene="${key}">${v.name}</button>`)
    .join('')}</div>
 <div class="j-outcome" aria-live="polite"></div>
 <div class="j-steps"><div class="j-head"><span>运行时序 · 点选步骤</span><div class="j-actors">${actors.map((a, i) => `<span title="${roles[i]}">${a}</span>`).join('')}</div></div><div class="j-body"></div></div>
 <div class="j-inspect"></div>
 <details class="j-key"><summary>角色、代号与执行基线</summary><p>${roles.map((r, i) => `${actors[i]} · ${r}`).join('　')}</p><p>M1 / M2 是模型轮次。T1 对应 pilot-read，T2 对应独立拒绝样板的 pilot-denied。R1 表示路由信封的独立编号。箭头表示运行交接，向左表示反向传递，环形标记表示内部处理。</p><p>基线 ${h(pilot.baselineCommit?.slice(0, 8))} · ${h(pilot.checkedAt.slice(0, 10))} · 临时目录、真实处理器与脚本模型。未连接真实模型、生产宿主或持久化服务。各步按实现和控制条件解释，未逐次采集内部事件。</p></details>`;
  const get = <T extends HTMLElement = HTMLElement>(sel: string) => host.querySelector<T>(sel) as T;
  const body = get('.j-body');
  const render = (save = false, focus = false) => {
    const scene = scenes[id],
      list = story(id),
      idx = list.findIndex((x) => x.key === step),
      item = list[idx];
    const receipt = pilot.scenarios.find((x) => x.id === id);
    const verified =
      catalog.pilotFreshness === 'matched' && pilot.status === 'pass' && receipt?.status === 'pass';
    const ref = testFor(pilot, id);
    host.dataset.scene = id;
    host.dataset.step = step;
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-scene]')) {
      b.setAttribute('aria-pressed', String(b.dataset.scene === id));
    }
    get('.j-outcome').innerHTML =
      `<div><strong>${scene.turn}</strong><span>${scene.report}</span></div><small>${scene.result} · 服务 ${h(receipt?.serviceStatus ?? '未记录')} · ${verified ? '样板已验证' : '回执待核'}</small>`;
    body.innerHTML = list
      .map(
        (s, i) =>
          `<button data-step="${s.key}" aria-current="${i === idx ? 'step' : 'false'}" aria-label="${i + 1} ${actors[s.from]} 到 ${actors[s.to]}，${s.name}" class="j-row ${i < idx ? 'traced' : ''}"><span class="j-task"><small>${String(i + 1).padStart(2, '0')}</small>${s.name}<em>${s.tag}</em></span><span class="j-lanes">${lane(s)}</span><span class="j-pair">${actors[s.from]} → ${actors[s.to]}</span></button>`,
      )
      .join('');
    host.style.setProperty('--j-gutter', `${body.offsetWidth - body.clientWidth}px`);
    const current = get<HTMLButtonElement>('.j-row[aria-current=step]');
    if (
      current.offsetTop < body.scrollTop ||
      current.offsetTop + current.offsetHeight > body.scrollTop + body.clientHeight
    ) {
      body.scrollTop = current.offsetTop - body.clientHeight / 2 + current.offsetHeight / 2;
    }
    if (focus) {
      current.focus({ preventScroll: true });
    }
    const row = pages(docs, item.edge)?.rows.find((r) => r.id === item.edge);
    const refs = (row?.code ?? '')
      .split('\x60')
      .filter((r, i) => i % 2 === 1 && r.startsWith('src/'));
    const source =
      item.key === 'refusal'
        ? 'src/agent/runtime/toolPipeline/accessGates.ts#allowlistGate'
        : item.key === 'read'
          ? refs[1]
          : refs[0];
    const evidence = proofFor(id, item);
    const proof = proofLink(
      docs,
      evidence,
      `${item.direct ? '查本次断言' : '查代码依据'} · ${evidence}`,
    );
    get('.j-inspect').innerHTML =
      `<div class="j-current"><b>${item.name}</b><span>${actors[item.from]} → ${actors[item.to]}</span><div class="j-nav"><button data-shift="-1" aria-label="上一步" ${idx === 0 ? 'disabled' : ''}>${icon('left', 16)}</button>${idx + 1} / ${list.length}<button data-shift="1" aria-label="下一步" ${idx === list.length - 1 ? 'disabled' : ''}>${icon('right', 16)}</button><button data-begin>从头看</button></div></div>
 <p aria-live="polite">${item.note}</p>
 <div class="j-actions">${source ? `<button data-jref="${h(source)}">${h(source.split('#').at(-1))} · ${locationText(catalog, source) || '源码定位'}</button>` : ''}${proof}
 ${ref ? `<button data-jref="${h(ref)}">${item.direct ? '情境直接断言' : '组合测试 · 间接依据'} ${locationText(catalog, ref)} ${icon('northeast', 13)}</button>` : '<span>未绑定该情境用例</span>'}</div>`;
    if (save) {
      const bounds = host.getBoundingClientRect();
      if (bounds.top < 58 || get('.j-inspect').getBoundingClientRect().bottom > innerHeight) {
        host.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      replaceReading({ scene: id, step, section: undefined, edge: undefined, at: undefined });
    }
  };
  host.addEventListener('click', (event) => {
    const b = event.target instanceof Element ? event.target.closest('button') : null;
    if (!b) {
      return;
    }
    if (b.dataset.jref) {
      open(b.dataset.jref);
      return;
    }
    const list = story(id),
      pos = list.findIndex((s) => s.key === step);
    let next: string | undefined;
    if (b.dataset.scene && Object.hasOwn(scenes, b.dataset.scene)) {
      id = b.dataset.scene as Scenario;
      next = scenes[id].step;
    } else if (b.dataset.step) {
      next = b.dataset.step;
    } else if (b.dataset.shift) {
      next = list[pos + Number(b.dataset.shift)]?.key;
    } else if (b.hasAttribute('data-begin')) {
      next = list[0].key;
    }
    if (next) {
      step = next;
      render(true, !!b.dataset.step);
      const key = b.dataset.shift;
      if (key) {
        const target = get<HTMLButtonElement>(`[data-shift="${key}"]`);
        if (!target.disabled) {
          target.focus({ preventScroll: true });
        }
      }
      if (b.hasAttribute('data-begin')) {
        get<HTMLButtonElement>('.j-row').focus({ preventScroll: true });
      }
    }
  });
  host.addEventListener('keydown', (e) => {
    if (
      !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key) ||
      !(e.target instanceof Element) ||
      e.target.closest('summary')
    ) {
      return;
    }
    e.preventDefault();
    const list = story(id),
      pos = list.findIndex((s) => s.key === step);
    step = list[pos + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1)]?.key ?? step;
    render(true, true);
  });
  render();
}

const checks = [
  ['读取与授权', 'E-ADMIT-07', '处理器开工'],
  ['代码文件', 'E-T06-C2-04', '项目路径检查'],
  ['终端对照', 'E-T06-C1-01', '执行前拒绝'],
] as const;
const code = 'src/tools/runtime/handlers/code.ts';
export const sharedFilePath = routeToFile(code);

export function chain(page: string, docs: AtlasDocument[]) {
  const link = (url: string, label: string) =>
    `<a href="${h(url)}">${label} ${icon('northeast', 13)}</a>`;
  const isStory = page === journeyId;
  const general = [
    link(storyHref('success', 'read'), '谁读到 42'),
    link('#/doc/06-tool-execution-imports?rel=E-T06-D1-03', '06 · 处理器与路径'),
    link(sharedFilePath, 'code.ts 全局依赖'),
    link('#/doc/13-end-to-end-imports?rel=E-T13-D2-04', '13 · 构建器注入'),
  ];
  if (isStory) {
    return `<nav class="story-links" aria-label="按专题查证"><b>沿这次请求查证</b>${[
      ['E-T02-C2-01', '02 装配'],
      ['E-T03-C2-02', '03 循环'],
      ['E-T04-C1-02', '04 模型协议'],
      ['E-ADMIT-07', '05 授权'],
      ['E-T06-C2-04', '06 读取'],
      ['E-T13-C2-03', '13 注入边界'],
    ]
      .map(([e, title]) => proofLink(docs, e, title))
      .join(
        '',
      )}</nav><nav class="check-route" aria-label="文件查证路线"><b>换到文件图</b>${general.slice(1).join('')}</nav>`;
  }
  const parts = general.filter(
    (_, i) =>
      !(
        (page === '06-tool-execution-imports' && i === 1) ||
        (page === '13-end-to-end-imports' && i === 3)
      ),
  );
  return `<nav class="check-route" aria-label="文件查证路线"><b>查证 42</b>${parts.join('')}</nav>`;
}

export function mountHandoff(host: HTMLElement, docs: AtlasDocument[]) {
  const outcomes = [
    [
      '读取成功',
      '文件内容已确认',
      '读取回执证明工具返回了内容。当前聊天没有调用知识网关，无法据此确认知识已保存。',
      'E-SLICE-16',
    ],
    [
      '新建',
      '已确认创建候选',
      'created 给出新候选标识。readiness 仍可能为 false，评审与发布需要独立证据。',
      'E-KSTOP-03',
    ],
    [
      '重复',
      '没有新增候选',
      'duplicates 指向已有内容。即使工具返回 ok，也不增加新建计数。',
      'E-KSTOP-06',
    ],
    [
      '整合提案',
      '只确认提案',
      'merged 返回 proposalId。它标识整合提案，不能替代新建知识的标识。',
      'E-KSTOP-06',
    ],
    [
      '去向未确认',
      '先查已有写入',
      '没有可识别的去向时可能返回 processed 和诊断。先向宿主核实，避免再次提交。',
      'E-KSTOP-05',
    ],
  ] as const;
  host.className = 'handoff';
  host.innerHTML = `<div class="handoff-options" role="group" aria-label="对照知识去向">${outcomes.map(([label], i) => `<button type="button" data-outcome="${i}">${label}</button>`).join('')}</div><div class="handoff-result" aria-live="polite"></div>`;
  const decide = (idx: number) => {
    const [, label, detail, edge] = outcomes[idx];
    host.querySelectorAll('button').forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === idx));
    });
    const result = host.querySelector('.handoff-result');
    if (result) {
      result.innerHTML = `<strong>${label}</strong><p>${detail}</p>${proofLink(docs, edge, `核对去向与断言 · ${edge}`)}<p class="source-scope">独立情境对照。知识处理器将准备后的材料交给宿主注入的 createOrStage，按返回列表解释去向。本仓证据止于端口和受控回执。</p>`;
    }
  };
  host.querySelectorAll('button').forEach((b, i) => {
    b.onclick = () => {
      decide(i);
      replaceReading({ outcome: String(i), edge: undefined, section: undefined });
    };
  });
  const active = Number(paramsOf().get('outcome'));
  decide(outcomes[active] ? active : 0);
}

export function mountConnections(
  article: HTMLElement,
  doc: AtlasDocument,
  catalog: Catalog,
  open: (ref: string) => void,
) {
  const docs = catalog.documents,
    first = article.querySelector(':scope > p');
  if (!first) {
    return;
  }
  const insert = (className: string, html: string) => {
    const box = document.createElement('div');
    box.className = className;
    box.innerHTML = html;
    first.after(box);
    return box;
  };
  if (doc.id === journeyId) {
    const flow = insert('journey', '');
    mountJourney(flow, catalog, open);
    flow.insertAdjacentHTML('afterend', chain(doc.id, docs));
    const next = Array.from(article.querySelectorAll('h2')).find((h) => h.textContent === '下一步');
    if (next) {
      const block = document.createElement('section');
      next.before(block);
      mountHandoff(block, docs);
    }
  } else if (doc.id === '08-failure-and-receipts' || doc.id === '08-evidence-knowledge-overview') {
    mountHandoff(insert('handoff', ''), docs);
  } else if (['06-tool-execution-imports', '13-end-to-end-imports'].includes(doc.id)) {
    const helper = insert('check-route', '');
    helper.outerHTML = chain(doc.id, docs);
    const before = article.querySelector('.diagram-placeholder');
    if (before && doc.id === '06-tool-execution-imports') {
      const after = document.createElement('div');
      after.className = 'topic-proof';
      after.innerHTML = `<div><b>读取走 code.read，终端只作权限对照。</b> 从 terminal.ts 到 terminalSafety.ts 的边只证明导入。handleExec 还会做命令安全和白名单检查，拒绝后不会启动执行器。</div>${checks.map(([title, e, label]) => proofLink(docs, e, `${title} · ${label}`)).join('')}<a href="#/doc/06-tool-execution-imports?rel=E-T06-D2-03">定位命令检查的静态引用 ↗</a>`;
      before.after(after);
    }
  } else if (doc.metadata.viewType === 'architecture') {
    const topics: Record<string, [Scenario, string, string]> = {
      '02': ['success', 'build', '服务何时调用构建器'],
      '03': ['cancel-after', 'cancel', '取消之后还剩什么'],
      '04': ['success', 'second', '第二轮如何配对'],
      '05': ['denied', 'refusal', '拒绝在哪里发生'],
      '06': ['success', 'read', '谁真正读取文件'],
      '13': ['success', 'receipt', '工具回执在哪里保留'],
    };
    const jump = topics[doc.metadata.topic];
    if (jump) {
      insert(
        'topic-proof',
        `<b>回到文件问答</b><a href="${storyHref(jump[0], jump[1])}">${jump[2]} ${icon('arrow', 14)}</a>`,
      );
    }
  }
}

export function restoreJourney() {
  const p = paramsOf();
  if (p.has('edge') || p.has('section')) {
    return;
  }
  const el = p.has('outcome')
    ? document.querySelector('.handoff')
    : p.has('scene') || p.has('step')
      ? document.querySelector('.journey')
      : null;
  if (el) {
    const selected = el.querySelector('[aria-current="step"]')?.getBoundingClientRect();
    if (
      selected &&
      selected.top > 68 &&
      selected.bottom < innerHeight - 20 &&
      (el.querySelector('.j-inspect')?.getBoundingClientRect().bottom ?? 0) <= innerHeight &&
      el.getBoundingClientRect().top >= 60
    ) {
      return;
    }
    el.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}
export function returnButton() {
  const target = returnRoute(location.hash);
  return target
    ? `<a data-return class="back-reading" href="${h(target)}">${icon('left', 14)} 返回原处</a>`
    : '';
}
