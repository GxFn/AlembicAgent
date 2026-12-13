// 每一列都是一个独立样例。null 只负责对齐时间轴，不能把缺失的执行补成消息。
export type Cell = { title: string; text: string; edge?: string; source?: string };
export type FlowCase = {
  id: string;
  name: string;
  input: string;
  result: string;
  test: string;
  scope: string;
  values: Record<string, string>;
  path: (Cell | null)[];
};
export type Phase = {
  id: string;
  label: string;
  actor: string;
  edge: string;
  source: string;
  rule: string;
};
export type Flow = {
  id: string;
  title: string;
  topic: string;
  question: string;
  premise: string;
  steps: Phase[];
  cases: FlowCase[];
  fields: Record<string, string>;
  contract: string;
  boundary: string;
};
function phase(
  id: string,
  label: string,
  actor: string,
  edge: string,
  source: string,
  rule: string,
): Phase {
  return { id, label, actor, edge, source, rule };
}
function cell(title: string, text: string, edge?: string, source?: string): Cell {
  return { title, text, edge, source };
}
function variant(
  id: string,
  name: string,
  input: string,
  result: string,
  test: string,
  scope: string,
  values: Record<string, string>,
  path: (Cell | null)[],
): FlowCase {
  return { id, name, input, result, test, scope, values, path };
}
const request = cell(
  'T1 · 读取文件',
  'M1 返回一个 code.read 提议，目标 sample.ts。此时只有模型请求，没有文件内容。',
);
const allow = cell(
  '允许 code.read',
  '阶段允许 code，动作与参数通过检查。随后分派到适配器，路由在取得执行位置后复查权限。',
);
const read = cell(
  '读到 42',
  '路由调用 code.read 处理器。readSingleFile 检查实际路径后读取临时文件，内容含 answer = 42。',
);
const received = cell(
  'R1 · 已保存',
  '适配器生成独立信封 R1。运行实例先把条目写入循环及运行历史，再通知 onToolCall。',
);
const proceed = cell(
  '继续配对',
  '本次没有收到取消信号。投影工具结果时用原模型编号 T1 作为 toolCallId。',
);
const start = cell(
  '进入 M1',
  '宿主请求“读取样例文件”。Service 校验、编译、预检，调用注入的 Builder 并让运行实例发出第一次模型请求。',
);
const round: Flow = {
  id: 'round',
  topic: '13',
  title: '跨轮读取',
  question: '被拒绝还有第二轮，读到 42 后为何反而停了？',
  premise:
    '前三项保持同一读取提议 code.read(sample.ts)，比较权限与回调取消。M 表示轮次，T 表示提议，R 表示路由信封。',
  boundary:
    '使用临时文件和脚本模型。成功、拒绝和取消保持同一读取提议。原六情境中的拒绝用例另提议 terminal，不能把它算作这次读取。部分读取、预检和超时沿用原样板，各自独立。',
  contract: 'message',
  steps: [
    phase(
      'start',
      '运行预检',
      '宿主 → AgentService',
      'E-SLICE-01',
      'start',
      '只有通过预检才创建实例并发起 M1。运行标识与工具的资源范围分开。',
    ),
    phase(
      'proposal',
      '首轮提议',
      '脚本模型 → Runtime',
      'E-SLICE-03',
      'proposal',
      '模型只给出意图和参数。未返回、未进入循环或被截断的请求不会自动产生回执。',
    ),
    phase(
      'permit',
      '权限判定',
      'allowlistGate',
      'E-SLICE-05',
      'permit',
      '检查本轮 allowedToolIds。被拒绝时跳过执行器，但管线仍能交回一条含错误的结果。',
    ),
    phase(
      'read',
      '读取文件',
      'ToolRouter → 处理器',
      'E-SLICE-10',
      'read',
      '分派后才可能进入 handleRead 与 readSingleFile。终端处理器不参与读取。',
    ),
    phase(
      'receipt',
      '记录回执',
      '工具管线 → Runtime',
      'E-SLICE-14',
      'receipt',
      '工具记录可以没有路由信封。信封 callId 是适配器生成的编号，不用于配对模型消息。',
    ),
    phase(
      'after',
      '回调与配对',
      'Runtime → 宿主回调',
      'E-SLICE-15',
      'notify',
      '保存结果后触发回调。检查是否中断，区分内部整理工具消息和实际发给模型。',
    ),
    phase(
      'second',
      '第二轮输入',
      'Runtime → 模型',
      'E-SLICE-16',
      'pair',
      '核对第二次请求中的 role、toolCallId 与 content。预设回复不能证明模型收到什么。',
    ),
    phase(
      'end',
      '服务返回',
      'Service → 消费方',
      'E-SLICE-18',
      'status',
      '从服务返回值分别读 status、toolCalls 和 diagnostics，不从一句回复推断持久化。',
    ),
  ],
  fields: {
    proposed: '模型提议',
    admitted: '允许分派',
    reads: '成功读取文件',
    records: 'toolCalls 条目',
    envelopes: '路由信封',
    turns: '模型请求次数',
    pair: 'toolCallId',
    next: '第二轮材料',
    service: '服务 status',
  },
  cases: [
    variant(
      'denied',
      '读取被拒',
      '阶段只开放 memory，拒绝读取。回调不取消。',
      '零次读盘，M2 收到拒绝。服务成功。',
      'denied',
      '直接核对拒绝消息与零分派。该模型固定提出未开放的动作，不代表外部提供方一定允许这种提议。',
      {
        proposed: '1',
        admitted: '0',
        reads: '0',
        records: '1 · 错误',
        envelopes: '0',
        turns: '2',
        pair: 'T1',
        next: '拒绝消息，无 42',
        service: 'success',
      },
      [
        start,
        request,
        cell(
          '拒绝 · 未分派',
          'T1 对应的工具名未开放。blockedTools 有记录，路由和上下文工厂的调用均为零。',
        ),
        null,
        cell('有记录，无信封', '保存一条管线错误。没有分派，因而没有 R1。', 'E-T13-R1-03'),
        cell('拒绝也能配对', '错误可以作为 T1 的工具消息交回，完全不需要 R1。', undefined, 'pair'),
        cell(
          'M2 · 收到拒绝',
          '第二次请求有 role=tool、toolCallId=T1 的消息，含 code 拒因，未出现 answer = 42。',
          'E-SLICE-15',
        ),
        cell('success · 未读', '脚本返回结束文本。服务完成，失败工具结果仍可核对。', 'E-T13-R2-02'),
      ],
    ),
    variant(
      'cancelled',
      '回执后取消',
      '开放 code。宿主收到 onToolCall 时触发 abort。',
      '保留 R1，服务中止。没有 M2。',
      'cancelled',
      '直接核对 1 次读盘、1 份含 42 的成功信封和 1 次模型请求。取消发生在记录之后，不能推断读盘中途抢占。',
      {
        proposed: '1',
        admitted: '1',
        reads: '1',
        records: '1 · 成功',
        envelopes: '1',
        turns: '1',
        pair: '未发送',
        next: '未发生',
        service: 'aborted',
      },
      [
        start,
        request,
        allow,
        read,
        received,
        cell(
          '回调触发取消',
          '宿主在结果已记入历史后触发取消。模型调用计数停在 1，不能据此断言内部完全没有构造过消息。',
          'E-STATE-04',
        ),
        null,
        cell(
          'aborted · 留存 R1',
          '消费者拿到中止状态和已确认的工具记录。文件已经读取，这次运行没有向模型发送第二次请求。',
          'E-STATE-04',
        ),
      ],
    ),
    variant(
      'success',
      '读取成功',
      '开放 code。回调不取消。',
      'M2 按 T1 收到 42，服务成功。',
      'success',
      '核对读取、独立信封编号和第二轮消息。模型实际理解了内容与否不在脚本断言内。',
      {
        proposed: '1',
        admitted: '1',
        reads: '1',
        records: '1 · 成功',
        envelopes: '1',
        turns: '2',
        pair: 'T1',
        next: 'answer = 42',
        service: 'success',
      },
      [
        start,
        request,
        allow,
        read,
        received,
        proceed,
        cell(
          'M2 · 收到 42',
          '新增一条 role=tool 的消息，toolCallId=T1。内容包含 answer = 42。R1 留在工具历史。',
        ),
        cell('success · 已读', '服务成功、一次读盘、一份成功信封。没有知识写入请求。'),
      ],
    ),
    variant(
      'partial',
      '部分读取',
      '同一提议带两个路径，其中一项缺失。开放 code，不取消。',
      'M2 同时收到 42 和缺失提示。',
      'batch',
      '原六情境样板直接断言 partial、成功片段和失败提示。文件数和工具提议数是两种计量。',
      {
        proposed: '1',
        admitted: '1',
        reads: '1 / 2 个路径',
        records: '1 · 部分',
        envelopes: '1',
        turns: '2',
        pair: 'T1',
        next: '42 和缺失提示',
        service: 'success',
      },
      [
        start,
        cell('T1 · 两个路径', '一个 code.read 同时请求 sample.ts 和 missing.ts。'),
        allow,
        cell('一项缺失', '批量读取保留成功片段并报告另一个文件不可读。', 'E-SLICE-11'),
        cell('R1 · partial', '同一条工具记录保留两个文件的不同结果。', 'E-READ-04'),
        proceed,
        cell('M2 · 一成一败', '同一条 T1 消息包含 42、缺失路径和错误。', 'E-READ-04'),
        cell('success · 部分读取', '最终服务成功不能把缺失文件算作已读。', 'E-READ-04'),
      ],
    ),
    variant(
      'before',
      '预检取消',
      '调用 Service 前信号已经中止。',
      '未创建运行实例，模型和工具均未调用。',
      'before',
      '预检用例断言构建、模型、路由与工具历史均为空。',
      {
        proposed: '0',
        admitted: '0',
        reads: '0',
        records: '0',
        envelopes: '0',
        turns: '0',
        pair: '无调用',
        next: '未发生',
        service: 'aborted',
      },
      [
        cell('预检即中止', 'Service 在创建运行实例前看到取消信号，直接构造中止结果。', 'E-READ-05'),
        null,
        null,
        null,
        null,
        null,
        null,
        cell('aborted · 零记录', '返回空工具历史。没有取消前已经完成的读取。', 'E-READ-05'),
      ],
    ),
    variant(
      'timeout',
      '首轮超时',
      '允许 code，但首轮模型未返回。运行使用受控短期限。',
      'M1 等待超时，没有工具记录。',
      'timeout',
      '脚本端口挂起。超时只说明运行已停止等待，未检验真实网络的终止。',
      {
        proposed: '0',
        admitted: '0',
        reads: '0',
        records: '0',
        envelopes: '0',
        turns: '1',
        pair: '无调用',
        next: '未发生',
        service: 'timeout',
      },
      [
        start,
        cell(
          'M1 · 无响应',
          '调用尚未返回，运行拥有的期限已到。没有得到工具提议。',
          'E-READ-06',
          'deadline',
        ),
        null,
        null,
        null,
        null,
        null,
        cell(
          'timeout · 零记录',
          '终态没有任何工具调用或回执，不能为等待中的模型补写回复。',
          'E-READ-06',
        ),
      ],
    ),
  ],
};

const limit: Flow = {
  id: 'limit',
  topic: '04',
  title: '九取八',
  question: '模型提出 9 项调用，第 9 项去哪里了？',
  premise: '同一轮提出彼此不同的文件读取，前 8 项相同。只增加第 9 项，工具全部开放且回调不取消。',
  boundary:
    '上限作用于进入工具处理的本轮 functionCalls，早于逐项准入。8 次成功只属于本组夹具。原生续接另看协议测试，脚本没有伪造提供方的签名。',
  contract: 'limit',
  steps: [
    phase(
      'receive',
      '接收建议',
      '模型 → Runtime',
      'E-REPLAY-01',
      'limit',
      '读取原始 functionCalls 数量。提议不等于授权。',
    ),
    phase(
      'cap',
      '截取本轮',
      'Runtime',
      'E-REPLAY-01',
      'cap',
      '只有数量大于 MAX_TOOL_CALLS_PER_ITER 才截取前八项。',
    ),
    phase(
      'history',
      '写助手历史',
      '消息适配器',
      'E-REPLAY-02',
      'continuation',
      '仅当本轮被截取且原生 continuation 存在时，删除不再匹配的续接和保留项签名。推理文本可单独保留。',
    ),
    phase(
      'dispatch',
      '逐项准入',
      '管线 → 处理器',
      'E-ADMIT-07',
      'dispatch',
      '只遍历保留项，仍要逐项过权限和调度。',
    ),
    phase(
      'next',
      '送回 M2',
      '消息适配器 → 模型',
      'E-SLICE-16',
      'overflow',
      '第二轮核对助手建议、工具回复与超限提示，未执行项没有工具回复。',
    ),
  ],
  fields: {
    proposed: 'functionCalls',
    kept: '保留建议',
    admitted: '允许分派',
    actual: '实际读取',
    receipts: '信封数',
    next: 'M2 工具消息',
    tail: 'T9',
    status: '服务 status',
  },
  cases: [true, false].map((extra) =>
    variant(
      extra ? 'nine' : 'eight',
      extra ? '提出 9 项' : '提出 8 项',
      extra ? '首轮多一个 T9，仍只跑一轮工具。' : '首轮只提出 T1 至 T8。',
      extra ? 'T9 未进管线。M2 有 8 条工具消息和超限提示。' : '8 项全部配对，无截取。',
      extra ? 'nine' : 'eight',
      '直接断言 M2 的建议与回复按顺序配对。原生续接丢弃另由 E-REPLAY-02 的独立测试覆盖。',
      {
        proposed: extra ? '9' : '8',
        kept: '8',
        admitted: '8',
        actual: '8',
        receipts: '8',
        next: '8 · T1 至 T8',
        tail: extra ? '未执行，无信封' : '没有提出',
        status: 'success',
      },
      [
        cell(
          extra ? 'M1 · 9 项' : 'M1 · 8 项',
          '每项读取一个不同文件，避免把重复调用短路混入上限检查。',
        ),
        cell(
          extra ? '截掉 T9' : '正好到上限',
          extra
            ? '只保留 T1 到 T8。第九项没有经过权限检查，也没有排队。'
            : '未触发截取分支，助手建议全部留下。',
        ),
        cell(
          '助手历史 · 8 项',
          extra
            ? '本例没有原生续接。若携带原生续接，截断后必须丢弃不再适用的部分。'
            : '这一轮没有截取，不能据此保证其他协议检查一定通过。',
        ),
        cell('8 次读取', '前八项均通过，路由分派与实际文件读取各 8 次，成功信封共 8 份。'),
        cell(
          extra ? '8 条回复和提示' : '8 条工具回复',
          extra
            ? 'M2 中工具消息按 T1 至 T8 配对，另有超限提示。提示没有伪装成 T9 的工具结果。'
            : '第二次模型请求中逐项验证了前八个文件的内容与标识。',
        ),
      ],
    ),
  ),
};

const queue: Flow = {
  id: 'queue',
  title: '工具准入',
  topic: '05',
  question: '排队前已获准，拿到位置后还会被拒绝吗？',
  premise:
    '先让 A 占用串行位置，再提交 B。只统计 B 的 knowledge.manage 请求。所有宿主方法均为内存桩，没有业务写入。',
  boundary:
    '从 ToolRouterAdapter.execute 入口开始。有 callId 只证明适配器接到了请求。这里不经过模型循环，不能推断发生了下一轮或创建知识。',
  contract: 'envelope',
  steps: [
    phase(
      'adapter',
      '接收 B',
      '宿主 → 适配器',
      'E-SLICE-06',
      'adapter',
      '适配器先生成信封编号，检查取消、解析动作和显式授权。',
    ),
    phase(
      'preflight',
      '分配前检查',
      'ToolRouterAdapter',
      'E-ADMIT-01',
      'preflight',
      '检查运行时 allowedTools 与当前可用性。显式空动作列表拒绝。',
    ),
    phase(
      'schedule',
      '申请调度位',
      'ToolRouter',
      'E-ADMIT-03',
      'schedule',
      '复制本次参数，授权仍读实时对象。首次 explain 通过后等待位置。',
    ),
    phase(
      'check',
      '复查权限',
      'ToolRouter.explain',
      'E-ADMIT-06',
      'recheck',
      '取得位置后重新读取可用性、动作与参数限制。处理器前仍有取消检查。',
    ),
    phase(
      'handler',
      '调用宿主桩',
      '处理器 → 内存端口',
      'E-ADMIT-07',
      'invoke',
      '只有复查通过才调用 handler。这里检验端口次数，不对数据库作任何推断。',
    ),
    phase(
      'return',
      '返回信封',
      '适配器 → 调用者',
      'E-SLICE-12',
      'routerEnd',
      '按本次工具结果和取消信号归一化状态。',
    ),
  ],
  fields: {
    access: '初次权限',
    wait: '等待期间',
    alloc: '上下文创建',
    recheck: '取得位置后',
    effect: '目标端口调用',
    envelope: '信封数',
    status: 'envelope.status',
  },
  cases: (['revoked', 'early', 'allowed', 'cancelled'] as const).map((id, i) => {
    const early = id === 'early',
      ok = id === 'allowed',
      cancel = id === 'cancelled',
      status = ok ? 'success' : cancel ? 'aborted' : 'blocked';
    return variant(
      id,
      ['排队中撤权', '起初无权', '保持授权', '排队中取消'][i],
      [
        '提交时允许，等待 A 结束时清空 B 的允许动作。',
        '提交前已将 B 的允许动作置空。',
        'B 的允许动作一直保留。',
        'B 请求等待时，触发 B 自己的取消信号。',
      ][i],
      [
        '上下文已创建，复查拒绝。目标端口零调用。',
        '分配前拒绝，没有创建上下文。',
        'B 获得位置后通过复查，目标端口调用一次。',
        'B 中止并返回 aborted 信封，目标端口未调用。',
      ][i],
      'queue',
      '直接核对 B 的上下文分配、目标端口次数和信封状态。两个检查点的内部顺序来自路由源码。',
      {
        access: early ? '空列表' : '允许 manage',
        wait: early ? '未排队' : cancel ? '中止 B' : ok ? '保持授权' : '清空权限',
        alloc: early ? '0' : '1',
        recheck: early || cancel ? '未进入' : ok ? '允许' : '拒绝',
        effect: ok ? '1 · 内存桩' : '0',
        envelope: '1',
        status,
      },
      [
        cell('B · 收到请求', 'A 的结果不计入此列。B 已进入适配器，预先分配本次 callId。'),
        early
          ? cell('分配前拒绝', 'B 的动作列表为空，适配器拒绝。与运行时管线短路不同，这里会有信封。')
          : cell('创建上下文', '允许 manage，工厂为 B 创建一次上下文。'),
        early
          ? null
          : cell(
              cancel ? '等待中取消' : '等待 A 释放',
              cancel
                ? '等待被中止，B 的目标端口没有机会执行。'
                : 'A 未释放前，B 尚不能执行。此处只读调度前的事实。',
              cancel ? 'E-ADMIT-04' : undefined,
            ),
        early || cancel
          ? null
          : cell(
              ok ? '仍允许' : '动作已撤销',
              ok
                ? '重新查询后仍然允许 manage。'
                : '运行时的授权对象已变更。参数副本没有冻结权限，第二次 explain 拒绝。',
            ),
        ok ? cell('调用一次', '只有这个分支进入目标方法。返回的是内存桩结果。') : null,
        cell(
          status,
          ok
            ? '收到成功信封，不包含真实写入证明。'
            : cancel
              ? '取消发生在适配器内部，回传中止信封。'
              : '结果携带 blocked，分配次数要另查。',
        ),
      ],
    );
  }),
};

const terminal: Flow = {
  id: 'terminal',
  title: '终端检查',
  topic: '06',
  question: '动作已到处理器，为什么还没有执行？',
  premise:
    '从 terminal.exec 处理器内部开始，固定只读提议、受限白名单和禁止无沙箱执行。只改工作目录或执行器可用性。',
  boundary:
    '直接测试处理器，不通过模型、调度器或适配器。执行器是固定返回值的函数，三个情境均未启动系统命令。处理器的 ok 与路由信封是不同层的字段。',
  contract: 'terminalPort',
  steps: [
    phase(
      'cwd',
      '工作目录',
      'handleExec',
      'E-T06-C1-01',
      'cwd',
      '先解析项目内目录并规范化期限，再检查命令。',
    ),
    phase(
      'safety',
      '静态检查',
      'terminalSafety',
      'E-T06-C1-01',
      'safety',
      '这条只读输入通过共享安全规则，仍要检查能力白名单。',
    ),
    phase(
      'allow',
      '能力白名单',
      'handleExec',
      'E-T06-C1-02',
      'bins',
      '提供了 commandAllowlist 时，检查允许的程序与参数，并传递 cwdIsProjectRoot。',
    ),
    phase(
      'sandbox',
      '执行器条件',
      'handleExec',
      'E-T06-C1-04',
      'sandbox',
      '没有可调用的执行器且没有明确的无沙箱许可时，在执行前返回 blocked。',
    ),
    phase(
      'exec',
      '调用执行器',
      '处理器 → 内存桩',
      'E-T06-C1-03',
      'sandboxCall',
      '只有进入执行尝试才在收尾路径推进搜索缓存代数。',
    ),
    phase(
      'end',
      '返回工具结果',
      '处理器 → 测试',
      'E-T06-C2-01',
      'invalidate',
      '核对工具返回和执行器调用次数。没有适配器就不推断 envelope.status。',
    ),
  ],
  fields: {
    dir: 'cwd',
    cap: '白名单',
    sandbox: '执行器条件',
    handler: '处理器次数',
    exec: 'exec 桩调用',
    ok: 'result.ok',
    detail: '分类依据',
    envelope: '信封',
  },
  cases: (['missing', 'stub', 'subdir'] as const).map((id, i) => {
    const root = id !== 'subdir',
      stub = id === 'stub';
    return variant(
      id,
      ['缺少执行器', '端口可用', '项目子目录'][i],
      [
        '项目根目录，没有注入执行器。',
        '项目根目录，注入受控执行器。',
        '注入相同执行器，改在项目子目录运行。',
      ][i],
      [
        '白名单通过，缺少执行器，启动前拒绝。',
        '执行器桩被调用一次，工具返回成功。',
        '目录在项目内，仍被只读白名单拒绝。',
      ][i],
      'terminalCase',
      '直接断言返回值、错误与执行器桩次数。缓存失效范围只根据源码和原独立测试说明。',
      {
        dir: root ? '项目根' : '项目子目录',
        cap: root ? '通过' : '拒绝',
        sandbox: !root ? '未检查' : stub ? '可调用' : '缺失',
        handler: '1',
        exec: stub ? '1' : '0',
        ok: String(stub),
        detail: ['resultStatus=blocked', '固定成功值', 'allowlist-git-cwd'][i],
        envelope: '未接入适配器',
      },
      [
        cell(
          root ? '项目根目录' : '项目内子目录',
          '项目路径有效。仍需判断当前动作是否要求根目录。',
        ),
        cell('安全检查通过', '静态安全规则没有挡住这条提议。'),
        cell(
          root ? '白名单通过' : '目录限制拒绝',
          root
            ? '本次目录满足只读能力要求。'
            : '目录未越出项目，但当前白名单要求在根目录。返回 allowlist-git-cwd。',
        ),
        root
          ? cell(
              stub ? '执行器可用' : '缺少执行器',
              stub ? '仅存在可调用的模拟端口。' : '无执行器，且没有明确允许降级。',
            )
          : null,
        stub ? cell('内存桩返回', '调用一次内存方法，返回固定退出码 0。') : null,
        cell(
          stub ? 'ok=true' : root ? 'blocked' : 'ok=false',
          stub
            ? '已进入执行包装。没有启动真实进程。'
            : '没有进入执行包装，也没有执行后的缓存清理。',
          root ? 'E-T06-C1-04' : 'E-T06-C1-02',
          root ? 'sandbox' : 'bins',
        ),
      ],
    );
  }),
};

const children: Flow = {
  id: 'children',
  title: '子任务收口',
  topic: '02',
  question: '子任务失败和宿主收结果失败，谁会继续派发？',
  premise:
    '两个分片 A、B，只有一个并发位，无自定义合并器。固定 B 在排队。比较 A 的执行结果与接收结果的宿主回调。',
  boundary:
    '协调器直接接收受控子任务函数。记录写在内存里，宿主回调抛错后的外部检查点是否落盘没有证据。更高并发下已启动的兄弟任务仍需结算。',
  contract: 'coord',
  steps: [
    phase(
      'plan',
      '分出 A、B',
      'AgentRunCoordinator',
      'E-T02-C2-02',
      'plan',
      '并发计划选择分区器。先启动 A，B 尚未获得位置。',
    ),
    phase(
      'run',
      '执行 A',
      'runChildren',
      'E-T02-C2-03',
      'child',
      '子任务函数抛出的异常转成 A 自己的 error 结果。',
    ),
    phase(
      'consume',
      '宿主收取',
      'onChildResult',
      'E-T02-A-06',
      'consume',
      '先写 records[index]，再等待宿主消费。消费抛错会登记协调失败。',
    ),
    phase(
      'dispatch',
      '处理 B',
      '协调器',
      'E-T02-C2-03',
      'skip',
      '协调失败停止新派发；未开工的 B 得到中止记录。',
    ),
    phase(
      'parent',
      '父任务退出',
      '协调器 → 调用方',
      'E-T02-A-06',
      'aggregate',
      '区分正常返回的错误状态与携带 partialResult 的异常。',
    ),
  ],
  fields: {
    child: 'A.status',
    hook: 'onChildResult',
    started: '实际启动',
    b: 'B.status',
    delivery: '父出口',
    status: '父结果 status',
    durable: '宿主持久化',
  },
  cases: (['child', 'callback', 'all'] as const).map((id, i) => {
    const thrown = id === 'callback',
      err = id === 'child';
    return variant(
      id,
      ['子任务抛错', '宿主回调抛错', '全部完成'][i],
      [
        'A 的执行函数抛错，宿主消费正常。',
        'A 成功，宿主消费 A 的结果时抛错。',
        '执行与宿主消费都成功。',
      ][i],
      [
        'B 仍启动。父任务正常返回 error。',
        'B 没有启动。异常携带 A 的成功记录与 B 的中止记录。',
        'A、B 都已结算，父任务返回 success。',
      ][i],
      'children',
      '直接核对启动顺序、回调收到的状态、子记录和父出口。这里没有执行真实业务子任务。',
      {
        child: err ? 'error' : 'success',
        hook: thrown ? '抛出异常' : '完成 2 次',
        started: thrown ? 'A' : 'A、B',
        b: thrown ? 'aborted · 未启动' : 'success',
        delivery: thrown ? '抛出 partialResult' : '正常返回',
        status: id === 'all' ? 'success' : 'error',
        durable: '没有证据',
      },
      [
        cell('先派发 A', '分区器产生两个输入。一个位置使 B 必须等待。'),
        cell(
          err ? 'A · error' : 'A · success',
          err
            ? '捕获子任务异常，为 A 建立错误条目，协调器自身没有失败。'
            : '收到 A 的成功结果，先放入父记录。',
        ),
        cell(
          thrown ? '消费失败' : '消费完成',
          thrown
            ? '记录已存在。onChildResult 抛错，进入 coordinationFailures。'
            : '宿主接受 A 的结果，即使 A 自己失败，也允许继续。',
        ),
        cell(
          thrown ? 'B 未启动' : 'B 已执行',
          thrown
            ? 'B 的 aborted 表示跳过派发，并不表示调用了 B 的执行函数。'
            : '释放位置后运行 B，宿主收到它的成功结果。',
        ),
        cell(
          thrown ? '抛出异常' : err ? '返回 error' : '返回 success',
          thrown
            ? '异常上携带 partialResult.status=error 和协调失败记录。'
            : err
              ? '默认合并按最严重的子状态返回 error，保留 B 的成功。'
              : '默认合并保留 A 和 B 两份结果。',
          undefined,
          thrown ? 'aggregate' : 'merge',
        ),
      ],
    );
  }),
};

const retry: Flow = {
  id: 'retry',
  title: '阶段重试',
  topic: '02',
  question: '工具历史为空，超时的阶段就能立刻再跑吗？',
  premise:
    '普通分析阶段的第一次尝试由宿主报告超时，toolCalls 始终为空。已提供 retryBudget，没有取消，也不在门重试中。',
  boundary:
    '只观察 PipelineStrategy 的阶段级快速重试。没有调用模型。严格生产、质量门重跑、提供方重试、生产提交剩余额度另有条件。本例不推断 AgentService 的最终状态。',
  contract: 'partial',
  steps: [
    phase(
      'first',
      '第一次尝试',
      'analyze · A1',
      'E-FAST-01',
      'attempt',
      '宿主返回 timedOut=true。这里是返回值里的超时，不等于外层操作自己超时。',
    ),
    phase(
      'proof',
      '读取活动证据',
      'runStageAttempt',
      'E-FAST-04',
      'activity',
      '工具条目为空不证明副作用为零。单独看 startedToolCalls、completedToolCalls 和 requiresReadback。',
    ),
    phase(
      'decide',
      '决定是否重试',
      'runStageAttempt',
      'E-FAST-04',
      'retry',
      '有 partial 时，启动和完成均须为 0，且不要求读回。外层硬中断还要满足可观察性条件。',
    ),
    phase(
      'second',
      '第二次尝试',
      'PipelineStrategy · A2',
      'E-FAST-06',
      'runAgain',
      '允许时只追加一次快速重试，下一次使用 retryBudget。',
    ),
    phase(
      'outcome',
      '汇总阶段',
      'PipelineStrategy',
      'E-V4P-18',
      'outcome',
      '按执行阶段的最终回执判断流水线。没有 A2 时继续使用 A1 的超时结果。',
    ),
  ],
  fields: {
    history: 'toolCalls.length',
    started: 'startedToolCalls',
    completed: 'completedToolCalls',
    readback: 'requiresReadback',
    fast: 'canFastRetry',
    attempts: '尝试次数',
    last: '最终阶段回执',
    pipeline: 'outcome',
  },
  cases: (['unknown', 'zero', 'completed', 'readback'] as const).map((id, i) => {
    const yes = id === 'zero';
    return variant(
      id,
      ['启动未知', '确认零活动', '只有完成计数', '需要读回'][i],
      [
        '宿主明确给出 startedToolCalls=null。',
        '启动和完成均为 0，无需读回。',
        '没有工具内容，但 completedToolCalls=1。',
        '两项计数都为 0，requiresReadback=true。',
      ][i],
      yes ? 'A2 成功覆盖最终回执，流水线 completed。' : '没有 A2，保留 A1 超时，流水线 failed。',
      'retryCase',
      '用例断言实际尝试次数、最终阶段和流水线结果。canFastRetry 来自实现判据，未读取内部变量。',
      {
        history: '0',
        started: i === 0 ? 'null · 未知' : '0',
        completed: i === 2 ? '1' : '0',
        readback: i === 3 ? 'true' : 'false',
        fast: yes ? '允许' : '不允许',
        attempts: yes ? '2' : '1',
        last: yes ? 'A2 · recovered' : 'A1 · timedOut',
        pipeline: yes ? 'completed' : 'failed',
      },
      [
        cell('A1 · 超时', 'A1 没有返回工具条目。宿主另附 partial 活动证据。'),
        cell(
          ['启动次数未知', '确认零活动', '完成计数为 1', '宿主要求读回'][i],
          [
            '不能把 null 换成零。',
            '开始和完成均为零，未要求回读。',
            '完成记录只有计数，不得补出工具内容。',
            '即使计数为零也不能直接重放。',
          ][i],
        ),
        cell(
          yes ? '允许追加一次' : '禁止快速重试',
          yes ? '满足本夹具中的全部重试条件。' : '没有可安全重试的证据，保留原 partial。',
        ),
        yes ? cell('A2 · recovered', '第二次返回有效回复，替换阶段最终回执。') : null,
        cell(
          yes ? 'completed' : 'failed',
          yes
            ? '最终阶段已恢复，第一次尝试的超时仍是历史事实。'
            : 'A1 仍是最后一次尝试，终态为 failed。',
        ),
      ],
    );
  }),
};

const recovery: Flow = {
  id: 'recovery',
  title: '超时恢复',
  topic: '03',
  question: '最终阶段有回复，为什么服务仍可能超时？',
  premise:
    '向真实 AgentService 注入受控运行结果。analyze、produce 都有超时历史。流水线报告 completed，分析已恢复，只有生产的最终回执不同。',
  boundary:
    '这是出口判定的反例。直接给出运行结果，不假设前一组快速重试曾发生。保留旧诊断作审计并不等于删除原始对象上的历史。',
  contract: 'runResult',
  steps: [
    phase(
      'history',
      '历史超时',
      '运行实例 → Service',
      'E-REC-01',
      'recovery',
      '诊断中有两个曾超时的阶段，取消原因为 stage_timeout。',
    ),
    phase(
      'analysis',
      '检查分析',
      'resolveTimeoutRecovery',
      'E-REC-02',
      'finalStage',
      'completed 是必要条件。逐个回看同名阶段的最后一份回执。',
    ),
    phase(
      'production',
      '检查生产',
      'resolveTimeoutRecovery',
      'E-REC-03',
      'finalStage',
      '检查 timedOut 是否仍为 true，以及去除空白后的回复长度。',
    ),
    phase(
      'project',
      '投影诊断',
      'AgentService',
      'E-REC-04',
      'project',
      '所有阶段都恢复，才能把整份历史移入 recoveredTimedOutStages。',
    ),
    phase(
      'status',
      '服务归类',
      'inferRunStatus',
      'E-REC-05',
      'status',
      '在本组固定条件下，任何一个未恢复的历史超时都使服务返回 timeout。',
    ),
  ],
  fields: {
    pipeline: '流水线 outcome',
    reply: 'produce.reply',
    timeout: 'produce.timedOut',
    history: 'timedOutStages',
    recovered: 'recoveredTimedOutStages',
    reason: 'cancelReason',
    status: '服务 status',
  },
  cases: (['done', 'empty', 'still'] as const).map((id, i) => {
    const success = id === 'done';
    return variant(
      id,
      ['两段都恢复', '回复只有空白', '生产仍超时'][i],
      [
        '生产最终回复非空且未超时。',
        '生产回执只有空白，未报告超时。',
        '生产回执还有文本，但 timedOut=true。',
      ][i],
      success ? '返回 success，旧超时已转入恢复记录。' : '返回 timeout，保留完整的两段历史。',
      'recoveryCase',
      '直接检验 Service 的返回状态、历史转移和输入诊断未被改写。没有运行模型或执行重试。',
      {
        pipeline: 'completed',
        reply: ['补跑完成', '空白', '仍有输出'][i],
        timeout: String(i === 2),
        history: success ? '[]' : 'analyze、produce',
        recovered: success ? 'analyze、produce' : '未设置',
        reason: success ? '清除派生原因' : '沿用 stage_timeout',
        status: success ? 'success' : 'timeout',
      },
      [
        cell('历史 · 2 段', '原诊断记录 analyze、produce。整条流水线报告 completed。'),
        cell('分析已恢复', 'analyze 最后一次回复有效且未超时。还要继续检查 produce。'),
        cell(
          ['生产已恢复', '空白回复', '回执仍超时'][i],
          [
            '最终回执满足两个条件。',
            'trim 后长度为零，无法确认有效输出。',
            '非空文本不能覆盖 timedOut=true。',
          ][i],
        ),
        cell(
          success ? '整体移入审计' : '沿用两段历史',
          success
            ? '只在返回副本迁移超时列表，清除派生的 stage_timeout。'
            : '未满足全部恢复的条件。即使分析有效，也不单独迁移。',
        ),
        cell(
          success ? 'success' : 'timeout',
          success
            ? '原诊断对象仍保留旧记录。'
            : '服务对调用方仍报告超时，不能仅凭 completed 放行。',
        ),
      ],
    );
  }),
};

const knowledge: Flow = {
  id: 'knowledge',
  title: '知识去向',
  topic: '08',
  question: '工具都返回成功，哪些结果真能新增一条知识？',
  premise:
    '固定 knowledge.submit，给出 ok=true、status=success 的信封。分别检查网关去向、业务身份与调用方的计数条件。',
  boundary:
    '列表分类与候选统计是两段独立的只读投影。没有调用 createOrStage。新增数是本仓可计入的候选数，零不代表已经证明外部未写。就绪、发布和整条流水线结果仍需各自核对。',
  contract: 'candidate',
  steps: [
    phase(
      'ok',
      '工具外层',
      '结果消费者',
      'E-KFLOW-20',
      'observed',
      '先看工具信封，再读 structuredContent。外层成功不能替代业务确认。',
    ),
    phase(
      'kind',
      '识别去向',
      'classifyProductionOutcome',
      'E-KSTOP-02',
      'classify',
      '非空列表按 created、duplicates、merged、rejected、blocked 顺序识别。无已知列表则返回 null。',
    ),
    phase(
      'payload',
      '解释回执',
      'submissionResult',
      'E-KFLOW-17',
      'created',
      '检查业务状态。提案标识、已有知识标识和新建候选标识不能互换。',
    ),
    phase(
      'count',
      '核对身份',
      'isPersistedSubmission',
      'E-T09-C1-04',
      'count',
      '必须是成功的知识提交、状态 created、标识非空且 lifecycle 为 pending 或 staging。',
    ),
    phase(
      'next',
      '下一步',
      '调用方',
      'E-KSTOP-03',
      'count',
      '单次提交的投影不能推导整个生产流程是否完成。',
    ),
  ],
  fields: {
    ok: 'envelope.status',
    list: '非空去向列表',
    status: '业务 status',
    key: '可用标识',
    lifecycle: 'lifecycle',
    count: '新增候选',
    persisted: '写入判断',
    pipeline: '流水线结果',
  },
  cases: (['created', 'duplicate', 'proposal', 'unknown', 'active'] as const).map((id, i) => {
    const created = id === 'created' || id === 'active';
    const state = ['created', 'duplicate_blocked', 'merged_into_proposal', 'processed', 'created'][
      i
    ];
    const kind = ['created', 'duplicates', 'merged', '无', 'created'][i];
    const evidence = ['E-KSTOP-03', 'E-KSTOP-06', 'E-KSTOP-06', 'E-KSTOP-05', 'E-KSTOP-03'][i];
    const origin = ['created', 'duplicate', 'merged', 'unknown', 'created'][i];
    return variant(
      id,
      ['新建候选', '命中重复', '整合提案', '去向未确认', '生命周期反例'][i],
      [
        '返回新标识 K1，生命周期 pending，尚未就绪。',
        '识别到已有内容，无新候选。',
        '提供的是整合提案 P1，不能当成新候选。',
        '未发现可识别的结果列表。',
        '刻意构造 created 与 active 并存，检查统计边界。',
      ][i],
      [
        '新增计数 1。尚未确认就绪或发布。',
        '计数 0，既有内容不计为新增。',
        '计数 0，只确认提案。',
        '计数 0，去向未知，先查回执再决定。',
        '计数 0，不能把 active 当作待审候选。',
      ][i],
      'persistence',
      '直接断言分类与计数。网关映射和可见业务字段另查原图与实现。输入为固定投影，不证明真实数据库状态。',
      {
        ok: 'success',
        list: kind,
        status: state,
        key: created ? 'id = K1' : id === 'proposal' ? 'proposalId = P1' : '无新增标识',
        lifecycle: created ? (id === 'active' ? 'active' : 'pending') : '不作为判据',
        count: i === 0 ? '1' : '0',
        persisted: ['候选回执成立', '沿用已有内容', '仅确认提案', '未确认', '不能计为新候选'][i],
        pipeline: '没有证据',
      },
      [
        cell('工具返回成功', '调用方看到了一个成功的知识提交信封。外层 ok 在本组中始终为 true。'),
        cell(
          kind === '无' ? '无已知列表' : kind,
          kind === '无'
            ? '无法选择已知去向，按降级路径处理。'
            : '只给出该种非空去向，避免与多列表优先级混淆。',
          evidence,
        ),
        cell(
          created ? 'created · K1' : state,
          [
            '读到候选 K1，还有独立的就绪检查。',
            '现有项不提供可计入的新标识。',
            'P1 位于 proposalId，关联的是提案。',
            '降级状态 processed 不带可确认的新建去向。',
            '反馈有 K1，需要再核对生命周期。',
          ][i],
          evidence,
          origin,
        ),
        cell(
          ['pending · 计 1', '重复 · 计 0', '提案 · 计 0', '未确认 · 计 0', 'active · 计 0'][i],
          [
            '标识非空且 pending，ready=false 不改变候选计数。',
            'duplicate_blocked 不满足 created。',
            'merged_into_proposal 不满足 created。',
            'processed 不满足 created，外部副作用也未确认。',
            '即使 status=created，active 也不属于允许计数的两种状态。',
          ][i],
        ),
        cell(
          ['核对就绪', '查已有项', '追踪提案', '先读回，勿重提', '复核生命周期'][i],
          [
            '读取 readiness 和评审状态，不能直接宣布发布。',
            '不增加本次新建数量。',
            '使用提案标识追踪后续裁决。',
            '不要仅凭没有新标识自动再次创建。',
            '此为人工矛盾输入，不推断真实网关会发出它。',
          ][i],
          evidence,
          origin,
        ),
      ],
    );
  }),
};

const quality: Flow = {
  id: 'quality',
  title: '严格质量门',
  topic: '10',
  question: '质量门给出 pass，流水线为什么还会失败？',
  premise:
    '严格生产的独立边界测试。G1 对应分析收敛，G2 对应独立评审。比较哪一段最终超时，以及评估器原始裁决和管线最终采用的裁决。',
  boundary:
    '这里使用已登记的严格策略测试，替换阶段返回和门评估器。不是普通质量门，也不是知识提交样板。G1 通过后的 G2 结果、流水线终态与持久化证据彼此独立。未运行真实生产。',
  contract: 'strictGate',
  steps: [
    phase(
      'analyze',
      '分析结束',
      '严格分析阶段',
      'E-V4P-03',
      'qualityInput',
      '每个执行阶段保留最后回执。先读 analyze 的 timedOut。',
    ),
    phase(
      'g1',
      '评估 G1',
      '收敛门',
      'E-V4P-14',
      'gate',
      '先取得评估器返回，再处理源阶段超时。一个 pass 字段不能保证进入生产。',
    ),
    phase(
      'accept',
      '处理裁决',
      'PipelineStrategy',
      'E-V4P-19',
      'timeoutGate',
      '分析源已超时时，严格链不使用普通分析重跑来覆盖它。区分超时停止和类型化拒绝。',
    ),
    phase(
      'produce',
      '进入生产',
      '严格生产阶段',
      'E-V4P-13',
      'producer',
      '本例只在分析已完成且门允许时进入生产。生产超时不套用分析门的超时终止规则。',
    ),
    phase(
      'g2',
      '评估 G2',
      '独立评审门',
      'E-V4P-14',
      'strictPass',
      '本例的独立评审门接收固定的 pass。只保留裁决，不重写生产回执。',
    ),
    phase(
      'exit',
      '流水线收尾',
      'PipelineStrategy.execute',
      'E-V4P-18',
      'outcome',
      '检查所有实际执行阶段的最终 timedOut，再看整条管线 outcome。',
    ),
  ],
  fields: {
    analysis: 'analyze.timedOut',
    g1: 'G1 评估',
    production: 'produce',
    g2: 'G2',
    typed: '_strictGateReturns',
    warning: 'pipeline_timeout_terminal',
    pipeline: 'outcome',
    knowledge: '持久化证据',
  },
  cases: (['producer', 'analyst', 'degrade'] as const).map((id, i) => {
    const prod = i === 0,
      deg = i === 2;
    return variant(
      id,
      ['生产超时', '分析超时', '分析降级'][i],
      [
        '分析正常，G1 通过。生产超时，G2 仍给出 pass。',
        '分析超时，G1 评估器仍给出 pass。',
        '分析超时，G1 返回 degrade，未通过。',
      ][i],
      [
        'G1 和 G2 都通过，生产仍超时。整条管线 failed。',
        '在 G1 记录超时终止，没有启动生产。',
        'G1 留下类型化失败，无超时终止警告。',
      ][i],
      ['strictProd', 'strictAnalyst', 'strictDegrade'][i],
      '原产品用例直接断言运行阶段、门回执和最终结果。本轮只阅读其实现与断言，未执行产品测试。没有证据说明真实知识写入。',
      {
        analysis: prod ? '未标超时' : 'true',
        g1: deg ? 'degrade' : 'pass',
        production: prod ? '执行 1 次 · 超时' : '未执行',
        g2: prod ? 'pass' : '未执行',
        typed: prod ? 'G1 pass、G2 pass' : deg ? 'G1 failed' : '未生成',
        warning: i === 1 ? '1 条' : '0 条',
        pipeline: 'failed',
        knowledge: '没有证据',
      },
      [
        cell(
          prod ? '分析完成' : '分析超时',
          prod ? '分析阶段给出正常回复。' : '阶段仅留下带超时的部分输出。',
        ),
        cell(
          deg ? 'degrade' : '原始 pass',
          deg ? '评估器没有放行。' : '这是评估器的原始判定，管线尚需核对源回执。',
        ),
        cell(
          prod ? '采用 G1 pass' : deg ? '登记失败' : '超时终止',
          prod
            ? '分析收敛裁决留下 pass 和分析循环回执。'
            : deg
              ? '沿严格的失败路径登记 G1 failed，不追加 timeout_terminal。'
              : '记录 pipeline_timeout_terminal，未追加 G1 pass 回执。',
          deg ? 'E-V4P-15' : 'E-V4P-19',
          deg ? 'strictFail' : 'timeoutGate',
        ),
        prod
          ? cell(
              '生产超时',
              'produce 只执行一次，保留带 timedOut 的部分文本。没有证据确认新建知识。',
            )
          : null,
        prod
          ? cell('G2 · pass', '两份类型化门回执都是 pass。生产源阶段不适用分析超时终止规则。')
          : null,
        cell(
          prod ? 'failed · 生产超时' : deg ? 'failed · G1 拒绝' : 'failed · 分析超时',
          prod
            ? '最终生产回执仍有 timedOut=true，不能用门通过覆盖。'
            : '生产没有执行，流水线没有成功。',
        ),
      ],
    );
  }),
};

export const flows: Flow[] = [
  round,
  limit,
  queue,
  terminal,
  children,
  retry,
  recovery,
  knowledge,
  quality,
];
export const proofTabs = ['messages', 'code', 'test', 'contract'] as const;
export type ProofTab = (typeof proofTabs)[number];
export function splitAt(a: FlowCase, b: FlowCase) {
  return a.path.findIndex((v, i) => v?.title !== b.path[i]?.title);
}
export function flowURL(
  g: Flow,
  a: FlowCase,
  b: FlowCase,
  step: string,
  tab: ProofTab = 'messages',
) {
  const params = new URLSearchParams({ against: b.id, proof: tab });
  return `#/flows/${g.id}/${a.id}/${step}?${params}`;
}
export function resolveFlow(hash: string) {
  const [route, query] = hash.split('?');
  const [, , key, id, s] = route.split('/');
  const group = flows.find((f) => f.id === key) ?? flows[0];
  const current = group.cases.find((c) => c.id === id) ?? group.cases[0];
  const params = new URLSearchParams(query);
  const other =
    group.cases.find((c) => c.id === params.get('against') && c !== current) ??
    group.cases.find((c) => c !== current) ??
    current;
  const divergence = splitAt(current, other);
  const requested = group.steps.findIndex(
    (p, i) => current.path[i] && (p.id === s || (current.path[i]?.edge ?? p.edge) === s),
  );
  const step =
    requested >= 0
      ? requested
      : current.path[divergence]
        ? divergence
        : Math.max(
            0,
            current.path.findLastIndex((v, i) => !!v && i < divergence),
          );
  const tab = proofTabs.find((t) => t === params.get('proof')) ?? 'messages';
  return { group, current, other, step, divergence, tab };
}
export function searchFlows(query: string) {
  const q = query.trim().toLowerCase();
  return flows
    .flatMap((group) =>
      group.cases.flatMap((item) => {
        const index = group.steps.findIndex((s, i) => {
          const c = item.path[i];
          return (
            c &&
            [c.edge ?? s.edge, c.title, c.text, s.actor, s.rule, s.label].some((v) =>
              v.toLowerCase().includes(q),
            )
          );
        });
        if (
          index < 0 &&
          ![
            group.title,
            group.question,
            group.premise,
            group.boundary,
            item.name,
            item.input,
            item.result,
            ...Object.values(group.fields),
            ...Object.values(item.values),
          ].some((v) => v.toLowerCase().includes(q))
        ) {
          return [];
        }
        const other = group.cases.find((c) => c !== item) ?? item;
        const base = `#/flows/${group.id}/${item.id}`;
        return [
          {
            group,
            item,
            // 命中具体异常或编号时，优先于只在对照字段名中出现的同名结果。
            rank: q && index >= 0 ? 1 : 0,
            href:
              index < 0 || !q
                ? base
                : flowURL(
                    group,
                    item,
                    other,
                    group.steps[index].id,
                    /^e-/u.test(q) ? 'code' : 'messages',
                  ),
          },
        ];
      }),
    )
    .sort((a, b) => b.rank - a.rank);
}

// 只列出能由这条路径确认的新消息或新记录。停止点后的空位不分配工具编号。
export function increment(g: Flow, c: FlowCase, step: string): string | null {
  const i = g.steps.findIndex((s) => s.id === step);
  if (!c.path[i]) {
    return null;
  }
  if (g.id === 'round') {
    const denied = c.id === 'denied';
    switch (step) {
      case 'start':
        return c.id === 'before' ? '未发起模型请求' : 'M1 · 用户提出文件问答';
      case 'proposal':
        return c.id === 'timeout'
          ? '没有助手响应'
          : c.id === 'partial'
            ? 'assistant · T1 · 两个路径'
            : 'assistant · T1 · code.read';
      case 'permit':
        return denied ? 'T1 被拒，未分派' : '完成检查，没有新增模型消息';
      case 'read':
        return '处理器返回内容，尚未发送给模型';
      case 'receipt':
        return denied
          ? 'T1 · 管线错误，无信封'
          : `T1 · R1 · ${c.id === 'partial' ? 'partial' : 'success'}`;
      case 'after':
        return c.id === 'cancelled' ? '取消信号已触发，未发出 M2' : '按 T1 整理待发送内容';
      case 'second':
        return `role=tool · toolCallId=T1 · ${c.values.next}`;
      default:
        return `AgentRunResult.status=${c.values.service}`;
    }
  }
  if (g.id === 'limit') {
    return [
      `M1 · ${c.values.proposed} 个提议`,
      '尚未创建工具结果',
      'assistant · T1–T8',
      '8 条独立工具记录',
      'M2 · 8 条 role=tool 消息',
    ][i];
  }
  return null;
}
