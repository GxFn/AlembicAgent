import type cytoscape from 'cytoscape';
import type { ElkNode, ElkPoint } from 'elkjs/lib/elk-api';
import type { Pair } from './dependencies';
import { required } from './model';

type Size = { width: number; height: number };
type Point = ElkPoint;
export interface FileLayout {
  nodes: Map<string, Point>;
  routes: Map<string, Point[]>;
  box: Size;
  size: Size;
  padding: number;
  font: number;
}

// 批量新增元素时内联 curve-style 会被 Cytoscape 初始化覆盖。将路线作为数据交给样式表。
export const routeStyles: cytoscape.StylesheetJson = [
  {
    selector: 'edge.ported',
    style: {
      'source-endpoint': 'data(start)',
      'target-endpoint': 'data(end)',
      'curve-style': 'straight',
    },
  },
  {
    selector: 'edge.bends',
    style: {
      'curve-style': 'segments',
      // @ts-expect-error 本仓库的 3.34 渲染器支持手动端口，3.21 类型声明只列出早期的两种模式。
      'edge-distances': 'endpoints',
      'segment-weights': 'data(weights)',
      'segment-distances': 'data(distances)',
    },
  },
];
// ELK 给出绝对坐标，Cytoscape segments 用连线上的比例及有符号垂距。
// 使用实际端口为原点，避免多个导入在同一节点的中心重叠。
export function edgeSegments(points: Point[]) {
  const a = points[0],
    b = points[points.length - 1],
    dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const weights: number[] = [],
    distances: number[] = [];
  if (length > 0) {
    for (const p of points.slice(1, -1)) {
      weights.push(((p.x - a.x) * dx + (p.y - a.y) * dy) / (length * length));
      distances.push(((p.y - a.y) * dx - (p.x - a.x) * dy) / length);
    }
  }
  return { weights, distances };
}

// 直接读取每条已绘制折线的端点与拐点。共享端点不计，正交线的内部互穿才需要人工复看。
export function routeCrossings(routes: Point[][]) {
  const horizontal: { id: number; y: number; left: number; right: number }[] = [];
  const vertical: { id: number; x: number; top: number; bottom: number }[] = [];
  routes.forEach((points, id) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (Math.abs(a.y - b.y) < 0.5) {
        horizontal.push({ id, y: a.y, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x) });
      } else if (Math.abs(a.x - b.x) < 0.5) {
        vertical.push({ id, x: a.x, top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) });
      }
    }
  });
  let count = 0;
  for (const h of horizontal) {
    for (const v of vertical) {
      if (
        h.id !== v.id &&
        v.x > h.left + 0.5 &&
        v.x < h.right - 0.5 &&
        h.y > v.top + 0.5 &&
        h.y < v.bottom - 0.5
      ) {
        count++;
      }
    }
  }
  return count;
}

export async function layoutFiles(
  paths: string[],
  edges: Pair[],
  viewport: Size,
): Promise<FileLayout> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const engine = new ELK();
  const small = viewport.width < 540,
    mid = viewport.width < 830;
  let size = small
    ? { width: Math.max(116, Math.min(162, (viewport.width - 71) / 2)), height: 68 }
    : mid
      ? { width: 186, height: 80 }
      : { width: 210, height: 84 };
  let padding = small ? 5 : 10;
  const font = small ? 13 : 15;
  const ids = new Map(paths.map((p, i) => [p, `n${i}`]));
  const labels = new Map(paths.map((p, i) => [`n${i}`, p]));
  // 只有输入范围改变时重新计算。文件名（含 / 或 #）不会成为 ELK 的层级 ID。
  const incoming = new Set(edges.map((x) => x.to));
  // 星形依赖通过网络单纯形将中心放在支路中间，避免七个端口都挤在画布上方。
  const hub = edges.length > 1 && edges.every((e) => e.from === paths[0] || e.to === paths[0]);
  const twoColumns = edges.every((x) => !incoming.has(x.from));
  const layerGap = twoColumns
    ? Math.max(92, Math.min(242, viewport.width * 0.78 - size.width * 2))
    : mid
      ? 68
      : 92;
  const rowGap = Math.min(
    mid ? 40 : 54,
    Math.max(30, (viewport.height - 28 - 4 * size.height) / 3),
  );
  const graph: ElkNode = {
    id: 'dependency-root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.nodePlacement.strategy': hub ? 'NETWORK_SIMPLEX' : 'BRANDES_KOEPF',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': small ? '28' : String(rowGap),
      'elk.layered.spacing.nodeNodeBetweenLayers': small ? '39' : String(layerGap),
      'elk.spacing.componentComponent': small ? '36' : '56',
      'elk.layered.spacing.edgeNodeBetweenLayers': small ? '12' : '24',
      'elk.layered.spacing.edgeEdgeBetweenLayers': small ? '8' : '14',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.mergeEdges': 'false',
      'elk.aspectRatio': String(viewport.width / Math.max(1, viewport.height)),
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    },
    children: paths.map((path) => ({ id: required(ids.get(path)), ...size })),
    edges: edges.map((e, i) => ({
      id: `e${i}`,
      sources: [required(ids.get(e.from))],
      targets: [required(ids.get(e.to))],
    })),
  };
  // elkjs 直接向传入对象写入 sections。向第二次排布传回已有 sections 会残留不再需要的拐点。
  // 每次都从纯节点与有向边开始，避免把一次布局的输出用作下一次的输入。
  const arrange = (overrides: Record<string, string> = {}) =>
    engine.layout({
      ...structuredClone(graph),
      layoutOptions: { ...graph.layoutOptions, ...overrides },
    });
  let out = await arrange();
  // 先试标准层距。长链优先收窄节点并换行，扇出多时则压缩行间距，最后才考虑局部视图。
  const ratio = () =>
    Math.min(
      (viewport.width - 34) / (out.width ?? size.width),
      (viewport.height - 58) / (out.height ?? size.height),
    );
  if (!small && ratio() < 0.83) {
    const columns = Math.round(((out.width ?? 0) + layerGap) / (size.width + layerGap));
    const tall = (out.height ?? 0) > (viewport.height - 58) / 0.83;
    const gap = columns > 4 ? 42 : columns === 4 ? 60 : mid ? 68 : 92;
    const w = Math.max(
      128,
      Math.min(
        mid ? 170 : 188,
        Math.floor(((viewport.width - 52) / 0.86 - (columns - 1) * gap) / Math.max(columns, 1)),
      ),
    );
    const fanOut = tall && (out.height ?? 0) > viewport.height * 1.37;
    size = { width: w, height: fanOut ? 55 : tall ? 64 : 78 };
    padding = fanOut ? 5 : 7;
    const options = required(graph.layoutOptions);
    options['elk.spacing.nodeNode'] = fanOut ? '15' : tall ? '22' : '34';
    options['elk.spacing.componentComponent'] = fanOut ? '24' : '34';
    options['elk.layered.spacing.nodeNodeBetweenLayers'] = String(gap);
    options['elk.layered.spacing.edgeNodeBetweenLayers'] = '16';
    options['elk.layered.spacing.edgeEdgeBetweenLayers'] = '10';
    graph.children = paths.map((path) => ({ id: required(ids.get(path)), ...size }));
    out = await arrange();
  }
  // 同层有多个共享目标时，默认的交叉最小化可能偏向较短的折线。只比较能按当前比例读完的候选，
  // 固定第二次排布的种子，使等价排序可复现。ELK 会原地改写节点和路径，比较前要隔离两份坐标。
  const crossings = (layout: ElkNode) =>
    routeCrossings(
      (layout.edges ?? []).flatMap((e) => {
        const line = e.sections?.[0];
        return line ? [[line.startPoint, ...(line.bendPoints ?? []), line.endPoint]] : [];
      }),
    );
  if (!small && ratio() >= 0.79 && crossings(out) > 1) {
    const alternate = await arrange({ 'elk.randomSeed': '2' });
    if (
      (alternate.width ?? Infinity) <= (out.width ?? 0) + 1 &&
      (alternate.height ?? Infinity) <= (out.height ?? 0) + 1 &&
      crossings(alternate) < crossings(out)
    ) {
      out = alternate;
    }
  }
  const nodes = new Map<string, Point>();
  for (const node of out.children ?? []) {
    if (node.x === undefined || node.y === undefined) {
      throw new Error('文件节点缺少布局坐标');
    }
    nodes.set(required(labels.get(node.id)), {
      x: node.x + size.width / 2,
      y: node.y + size.height / 2,
    });
  }
  const routes = new Map<string, Point[]>();
  for (const route of out.edges ?? []) {
    const section = route.sections?.[0];
    const edge = edges[Number(route.id.slice(1))];
    if (!section || !edge) {
      throw new Error('ELK 未给出直接依赖的连接路径');
    }
    routes.set(edge.key, [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]);
  }
  // 双列图中 ELK 常把折点挤在起点旁边。仅移动两列之间的竖直线段，保留端口和线路顺序。
  const columns = [...new Set([...nodes.values()].map((n) => n.x))].sort((a, b) => a - b);
  if (columns.length === 2) {
    const left = columns[0] + size.width / 2;
    const right = columns[1] - size.width / 2;
    // 单纯放大画布会同时放大节点。紧凑布局只有两列时，把剩余空间交给连线。
    const extra = !small && twoColumns ? Math.max(0, layerGap - (right - left)) : 0;
    if (extra > 0) {
      for (const node of nodes.values()) {
        if (node.x >= right) {
          node.x += extra;
        }
      }
      for (const points of routes.values()) {
        for (const point of points) {
          if (point.x >= right) {
            point.x += extra;
          }
        }
      }
      out.width = (out.width ?? 0) + extra;
    }
    const gap = right - left + extra;
    const bends = [...routes.values()].flatMap((points) => points.slice(1, -1));
    const axes = [...new Set(bends.map((p) => p.x))].sort((a, b) => a - b);
    if (
      gap > 120 &&
      axes.every((x) => x > left && x < left + gap) &&
      gap / (axes.length + 1) > 16
    ) {
      for (const point of bends) {
        point.x = left + (gap * (axes.indexOf(point.x) + 1)) / (axes.length + 1);
      }
    }
  }
  if (routes.size !== edges.length || nodes.size !== paths.length) {
    throw new Error('依赖布局结果不完整');
  }
  return {
    nodes,
    routes,
    size,
    padding,
    font,
    box: { width: out.width ?? size.width, height: out.height ?? size.height },
  };
}
