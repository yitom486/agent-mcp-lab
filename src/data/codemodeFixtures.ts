import type { CodeExcerpt } from "@/data/modules";

export type CodeModeSandboxPhase =
  | "llm-script"
  | "discover"
  | "bridge-exec"
  | "filter-return";

export interface CodeModeWalkthroughStep {
  readonly id: string;
  readonly stepNum: number;
  readonly stageTitle: string;
  readonly stageSubtitle: string;
  readonly flatMcp: {
    readonly turnLabel: string;
    readonly messageTitle: string;
    readonly rawPayloadPreview: string;
    readonly cumulativeTokens: number;
    readonly contextPercent: number;
    readonly problemNote: string;
  };
  readonly codeMode: {
    readonly sandboxPhase: CodeModeSandboxPhase;
    readonly actionLabel: string;
    readonly highlightLines: readonly number[];
    readonly sandboxMemoryNote: string;
    readonly cumulativeTokens: number;
    readonly contextPercent: number;
    readonly advantageNote: string;
    readonly blockedWriteNote: string;
  };
}

export const CODEMODE_SCRIPT_SNIPPET = `// 1. 模型不连续吐 4 轮 toolCall，只写 1 段跑在 QuickJS-WASI 里的 JS 脚本
const hits = await searchTools("lab health logs", { limit: 4 });
const spec = await describeTool("query_lab_logs");
if (!spec) throw new Error("Missing query_lab_logs schema");

// 2. 沙箱内并发调用宿主代理工具（经 WASI Bridge -> 宿主 NestedToolRunner）
const [health, rawLogs] = await Promise.all([
  tools.get_lab_health({}),
  tools.query_lab_logs({ level: "error", limit: 300 }),
]);

// 3. 300 条原始日志（~48 KB）在沙箱内存就地裁剪，游标通过 store() 外置到会话树
const prevCursor = (await load("last_503_cursor")) ?? 0;
const topSlow = rawLogs.items.filter((r) => r.status === 503).slice(0, 3);
await store("last_503_cursor", rawLogs.nextCursor ?? prevCursor);

// 4. 只有这 ~280 字节干净摘要会回传给大模型（保护上下文与 KV Cache）
return { serviceStatus: health.status, count503: topSlow.length, topSlow };`;

export const CODEMODE_WRITE_TRY_SNIPPET = `// 若脚本内尝试调用高危写工具：依然穿透 WASI Bridge 触发宿主审批弹窗
await tools.run_lab_remediation({
  action: "reset_fault",
  reason: "503 spike detected in /api/lab/trace",
});
// -> 被操作员拒绝时，tools.run_lab_remediation() 抛出 Error("Denied by operator")，写入不会执行`;

export const CODEMODE_WALKTHROUGH_STEPS: readonly CodeModeWalkthroughStep[] = [
  {
    id: "step-discover",
    stepNum: 1,
    stageTitle: "阶段 1：声明工具与按需发现（只吐 1 段脚本 vs 塞入 38 份 Schema）",
    stageSubtitle: "场景：同时巡检网站健康与 300 条错误日志（约 48 KB），找出耗时 Top 3 的 503 接口并记录游标",
    flatMcp: {
      turnLabel: "Turn 1 · LLM 输入",
      messageTitle: "System Prompt 必须一次性携带 38 份完整 JSON Schema",
      rawPayloadPreview: `{
  "tools": [
    { "name": "get_lab_health", "parameters": { /* 18 行 Schema */ } },
    { "name": "query_lab_logs", "parameters": { /* 26 行 Schema */ } },
    // ... 其余 36 个不相关工具描述全部计入每一轮输入 Token
  ],
  "assistant_reply": { "toolCall": "get_lab_health({})" }
}`,
      cumulativeTokens: 6200,
      contextPercent: 18,
      problemNote: "开场什么还没查，光 38 份工具说明书就已经吃掉 6,200+ Token；模型还必须先调第一个工具、等返回后再决定第二个。",
    },
    codeMode: {
      sandboxPhase: "discover",
      actionLabel: "大模型 1 次输出脚本 -> 沙箱内 searchTools / describeTool",
      highlightLines: [1, 2, 3, 4],
      sandboxMemoryNote: "沙箱内执行 BM25 检索引擎与 TypeScript 声明生成，未命中的 35 个工具定义从未进过模型对话历史。",
      cumulativeTokens: 1400,
      contextPercent: 4,
      advantageNote: "顶层目录只保留 1 个 run_code 入口（+ 少数 UI 身份直调工具），脚本通过 searchTools()/describeTool() 在本地按需查手册。",
      blockedWriteNote: "此时只读取工具声明，尚未触发任何带副作用的写操作。",
    },
  },
  {
    id: "step-bridge",
    stepNum: 2,
    stageTitle: "阶段 2：并发取数与宿主权限回流（0 次额外 LLM 往返 vs Turn 2 & Turn 3 串联）",
    stageSubtitle: "对比多工具联动与 48 KB 原始返回进入上下文的时刻",
    flatMcp: {
      turnLabel: "Turn 2 & Turn 3 · 串联往返",
      messageTitle: "模型收到 health 后再吐 query_lab_logs，48 KB 原始日志直接落进消息历史",
      rawPayloadPreview: `{
  "role": "toolResult",
  "toolName": "query_lab_logs",
  "bytes": 49152,
  "items": [
    { "id": 1001, "status": 503, "stack": "Error: Upstream...", "rawHeaders": "..." },
    // ... 共 300 条未过滤 JSON 全量塞回对话历史，下轮会再发送一遍
  ]
}`,
      cumulativeTokens: 28400,
      contextPercent: 54,
      problemNote: "每次多步工具调用都要经历一次完整 LLM 推理往返（TTFT 延迟翻倍），且 300 条未裁剪日志全额写入对话上下文。",
    },
    codeMode: {
      sandboxPhase: "bridge-exec",
      actionLabel: "QuickJS Promise.all -> WASI Bridge -> 宿主 NestedToolRunner",
      highlightLines: [6, 7, 8, 9, 10],
      sandboxMemoryNote: "QuickJS 无文件系统与网络权限；tools.get_lab_health() 与 tools.query_lab_logs() 通过 WASI Bridge 并发交给宿主执行。",
      cumulativeTokens: 1400,
      contextPercent: 4,
      advantageNote: "2 个工具在宿主并发完成、48 KB 原始日志留在沙箱内存变量 rawLogs 中，大模型零额外往返、输入 Token 纹丝不动。",
      blockedWriteNote: "审批回流生效：脚本里的 tools.run_lab_remediation() 经 WASI 桥走到宿主 NestedToolRunner，当场弹出人工审批卡；操作员拒绝后直接 throw Error 阻断写入。",
    },
  },
  {
    id: "step-filter",
    stepNum: 3,
    stageTitle: "阶段 3：沙箱就地裁剪与状态外置（48 KB 留沙箱 vs O(N^2) 滚雪球重传）",
    stageSubtitle: "谁来做数据筛选？让确定性 JS 代码过滤数组，而不是让大模型逐条阅读",
    flatMcp: {
      turnLabel: "Turn 4 前 · 历史重传",
      messageTitle: "下一轮推理必须把前面 38 份 Schema + 48 KB 原始日志再次喂给模型",
      rawPayloadPreview: `{
  "messages": [
    { "role": "user", "content": "巡检健康与 Top 3 503..." },
    { "role": "toolResult", "name": "get_lab_health", "tokens": 420 },
    { "role": "toolResult", "name": "query_lab_logs", "tokens": 18200 },
    // 下一轮还要继续带入这 18,620 tokens 历史 -> 呈平方级膨胀
  ]
}`,
      cumulativeTokens: 52800,
      contextPercent: 86,
      problemNote: "每多走一轮对话，先前塞进历史的大体积 JSON 就被重复计费一次；上下文一旦逼近上限还会挤压系统指令与注意力。",
    },
    codeMode: {
      sandboxPhase: "filter-return",
      actionLabel: "JS .filter().slice(0, 3) 就地裁剪 + store() 持久化游标",
      highlightLines: [12, 13, 14, 15],
      sandboxMemoryNote: "rawLogs (300 条) 在沙箱内当场被 filter+slice 压成 3 条，分页游标通过 store() 仅在脚本成功时写入会话树分支。",
      cumulativeTokens: 1400,
      contextPercent: 4,
      advantageNote: "把“过滤、去重、聚合”交给确定的 JavaScript 运行时而非大模型注意力，同时用 store/load 跨轮保留游标与 ID。",
      blockedWriteNote: "因为写工具已被拒绝/捕获，脚本若因此失败终止，branchStore 会丢弃未提交的 store() 暂存，保持会话状态干净。",
    },
  },
  {
    id: "step-return",
    stepNum: 4,
    stageTitle: "阶段 4：回传 280 B 摘要与 KV Cache 命中保护",
    stageSubtitle: "两套架构最终账单与缓存状态结算",
    flatMcp: {
      turnLabel: "Turn 4 完结 · 累计账单",
      messageTitle: "历经 4 次 LLM 往返，历史里永久留存 48 KB 中间噪音",
      rawPayloadPreview: `{
  "totalRoundTrips": 4,
  "cumulativeInputTokens": 68900,
  "pollutedHistoryBytes": 49152,
  "kvCacheImpact": "若动态增删顶层 tools 声明，前置 KV Cache 全盘失效"
}`,
      cumulativeTokens: 68900,
      contextPercent: 100,
      problemNote: "累计消耗约 68,900 input tokens，且后续同一会话每发一句追问，都会继续背负这 48 KB 历史日志。",
    },
    codeMode: {
      sandboxPhase: "filter-return",
      actionLabel: "仅将 return 摘要 (~280 B) 注入工具结果 + 前缀稳定",
      highlightLines: [17, 18],
      sandboxMemoryNote: "QuickJS 实例销毁释放 rawLogs；宿主对最终输出再执行 12,000 字符安全截断后，作为单条 toolResult 回传模型。",
      cumulativeTokens: 3100,
      contextPercent: 9,
      advantageNote: "总计仅 2 次模型推理（出脚本 + 总结回复），累计约 3,100 input tokens；顶层 tools 前缀全程未改，推理端 KV Cache 持续命中。",
      blockedWriteNote: "最终回传只包含已放行工具的结果和人工驳回记录，Code Mode 全程未绕过任何单工具审批防线。",
    },
  },
];

export const CODEMODE_HOST_PSEUDOCODE: CodeExcerpt = {
  id: "codemode-host-pseudocode",
  title: "宿主侧 Code Mode 执行引擎核心伪代码（22 行看懂隔离、代理与权限回流）",
  filename: "codemode-host-runtime.pseudo.ts",
  sourceRef: "../pi/packages/coding-agent/docs/codemode.md#L7-L59",
  language: "typescript",
  code: `// 1. 顶层仅向大模型暴露 run_code 单入口，不平铺 38 份工具 Schema
export async function executeCodeMode(script: string, ctx: SessionContext) {
  const runtime = await createQuickJsWasiSandbox({ network: false, fs: false });
  const branchStore = loadSessionBranchStore(ctx.branchId);

  // 2. 注入受控全局能力：按需检索 + store/load 状态外置 + 工具代理
  runtime.injectGlobals({
    searchTools: (q, opts) => bm25Search(ctx.deferredCatalog, q, opts),
    describeTool: (name) => renderCompactTsDeclaration(ctx.deferredCatalog, name),
    store: (k, v) => branchStore.stage(k, v),
    load: (k) => branchStore.get(k),
    tools: createToolProxy((toolName, args) =>
      // 3. 关键防线：脚本内每次调用都经 WASI 桥回到宿主 NestedToolRunner 与审批门禁
      nestedToolRunner.runWithPermissionGate(toolName, args, ctx),
    ),
  });

  // 4. 沙箱独立执行；仅把成功结果按 12,000 字符截断后回传，失败则丢弃未提交 store
  const result = await runtime.runAsyncBody(script, { timeoutMs: 60_000 });
  if (result.ok) branchStore.commitToSessionTree(ctx.branchId);
  return { output: truncateOutput(result.summary, 12_000), isError: !result.ok };
}`,
  callouts: [
    {
      id: "single-entry",
      label: "单入口隔离沙箱",
      explanation: "模型只调一个 run_code / montree_codemode 工具；宿主起无网络、无本地盘的 QuickJS-WASI 实例，既压缩目录体积又锁定前缀保住 KV Cache。",
      highlightLines: [1, 2, 3, 4],
    },
    {
      id: "sandbox-globals",
      label: "按需检索 + store/load 状态外置",
      explanation: "searchTools/describeTool 让脚本只在需要时现查声明；store/load 把游标和 ID 列表放在会话树分支里，不靠聊天文字反复背诵。",
      highlightLines: [7, 8, 9, 10, 11],
    },
    {
      id: "nested-gate",
      label: "NestedToolRunner 权限回流（绝不绕过审批）",
      explanation: "沙箱内不能直连数据库或直接改磁盘；tools.<name>() 只是代理存根，每次调用都穿透 WASI 桥回到宿主，重新走一遍参数校验与人工审批门禁。",
      highlightLines: [12, 13, 14, 15],
    },
    {
      id: "truncate-commit",
      label: "硬上限截断 + 事务式分支提交",
      explanation: "只有脚本成功结束才把 store() 写入会话树；哪怕脚本自己打印大数组，最终回传大模型前仍会被截断保护（例如 montree 默认 12,000 字符上限）。",
      highlightLines: [19, 20, 21],
    },
  ],
};
