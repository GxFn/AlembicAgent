import type { AtlasDocument } from './model';
import { readerSections } from './sections';

export const route = [
  ['00-project-overview', '认识项目', '从一个问题看 Agent 的职责'],
  ['13-complete-sequence', '跟随文件问答', '追踪请求与回执的 18 步'],
  ['00-core-objects', '分清核心对象', '对照任务、轮次和工具结果'],
  ['00-design-principles', '理解设计取舍', '为什么需要分开确认结果'],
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
