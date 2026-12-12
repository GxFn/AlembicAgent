import type { AtlasDocument } from './model';
import { readerSections } from './sections';

export const route = [
  ['00-project-overview', '项目总览', '谁负责一次问答'],
  ['13-complete-sequence', '执行主线', '跟着一行代码走完两轮'],
  ['00-core-objects', '核心对象', '请求怎样对上回执'],
  ['00-design-principles', '设计原则', '为什么取消不等于回滚'],
] as const;

type Choice = { label: string; outcome: string; detail: string; document: string; edge: string };
export type Comparison = {
  question: string;
  id: string;
  doc: string;
  topic: string;
  choices: Choice[];
};

// 交互来自当前阅读版本的正文，不让历史快照套用新版条件或查证目标。
export function comparisons(docs: AtlasDocument[]): Comparison[] {
  const byPath = new Map(docs.map((d) => [d.path, d]));
  const result: Comparison[] = [];
  for (const d of docs) {
    if (!d.body.includes('## 情境对照 · ')) {
      continue;
    }
    for (const s of readerSections(d.body)) {
      if (!s.title.startsWith('情境对照 · ')) {
        continue;
      }
      const lines = s.text.trim().split('\n');
      if (lines[0] !== '| 条件 | 结果 | 解释 | 依据 |') {
        continue;
      }
      const choices: Choice[] = [];
      for (const line of lines.slice(2)) {
        const cells = line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim());
        if (cells.length !== 4 || cells.some((c) => !c)) {
          break;
        }
        const [label, outcome, detail, link] = cells;
        const match = /^\[(E-[A-Z0-9-]+-\d{2})\]\(([a-z0-9./-]+\.md)#evidence-\1\)$/u.exec(link);
        if (!match) {
          break;
        }
        const target = byPath.get(
          new URL(match[2], `https://atlas.invalid/${d.path}`).pathname.slice(1),
        );
        if (!target?.rows.some((row) => row.id === match[1])) {
          break;
        }
        choices.push({ label, outcome, detail, document: target.id, edge: match[1] });
      }
      if (choices.length >= 2 && choices.length === lines.length - 2) {
        result.push({
          id: s.id,
          doc: d.id,
          topic: d.metadata.topic,
          question: s.title.slice('情境对照 · '.length),
          choices,
        });
      }
    }
  }
  return result;
}

export type Step = { from: string; to: string; edge: string; action: string };
// 只有词法与参与者都完整的图才开启逐步模式，避免部分解析后箭头与解说错位。
export function sequenceSteps(source: string): Step[] {
  const [type, ...lines] = source
    .trim()
    .split('\n')
    .map((line) => line.trim());
  if (type !== 'sequenceDiagram') {
    return [];
  }
  const names = new Map<string, string>(),
    result: Step[] = [];
  for (const line of lines) {
    if (!line || /^(?:accTitle:|accDescr:|%%)/u.test(line)) {
      continue;
    }
    const actor = /^participant ([\w-]+) as (.+)$/u.exec(line);
    if (actor) {
      names.set(actor[1], actor[2]);
      continue;
    }
    const m = /^([\w-]+?)(?:-->>|->>)[+-]?([\w-]+):\s*(E-[A-Z0-9-]+-\d{2})\s+(.+)$/u.exec(line);
    const from = m && names.get(m[1]),
      to = m && names.get(m[2]);
    if (!m || !from || !to) {
      return [];
    }
    result.push({ from, to, edge: m[3], action: m[4] });
  }
  return result;
}

// E 编号用于跳回证据。图中可以隐藏前缀，但不能丢掉原始 ID 或正文里的证据引用。
export function splitEdgeLabel(value: string, known?: readonly string[]) {
  // SVG 的两个 tspan 之间可能没有空格。只接受本图已有的编号，拒绝从正文猜一条边。
  if (known) {
    const label = value.trim();
    const id = known.find((k) => label.startsWith(k));
    const text = id ? label.slice(id.length).trim() : '';
    return id && text ? { id, text } : null;
  }
  const pair = /^(E-[A-Z0-9-]+-\d{2})\s+(.+)$/u.exec(value.trim());
  return pair ? { id: pair[1], text: pair[2] } : null;
}
export function readScale(width: number, available: number) {
  return Math.min(1.08, Math.max(0.9, available / Math.max(width, 1)));
}

export function pageName(doc: AtlasDocument) {
  return doc.body.match(/^# (.+)$/mu)?.[1].replace(/[\x60*_]/gu, '') ?? doc.metadata.title;
}

// 图中返回值的方向常与调用方向相反。只显示当前版本明确登记的关系，不按连线形态猜测。
export function relationLabel(kind?: string): string {
  switch (kind) {
    case 'call':
      return '调用';
    case 'data-flow':
      return '数据传递';
    case 'ownership':
      return '职责归属';
    case 'state-transition':
      return '状态转换';
    case 'import':
      return '静态依赖';
    default:
      return '说明关系';
  }
}
