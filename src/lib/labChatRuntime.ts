import { createChatSessionStore, type ChatSessionStore } from "@yitom/chat";
import type { ChatRuntimeOption, ChatTransportPort } from "@yitom/chat/chat-session";
import {
  buildOpsUrl,
  getBackendMode,
  getCachedOpsApiBase,
  type OpsBackendMode,
  resolveOpsApiBase,
} from "@/lib/opsApiBase";
import { useOpsSimStore } from "@/stores/useOpsSimStore";
import { LAB_TOOL_CATALOG, useToolInjectionStore } from "@/stores/useToolInjectionStore";
import { useWireTraceStore } from "@/stores/useWireTraceStore";

export type LabChatRuntimeId = "pi-live" | "sim-offline";

export const LAB_CHAT_RUNTIMES: readonly ChatRuntimeOption[] = [
  { id: "pi-live", name: "真机 pi（由上方双分类开关控制）" },
  { id: "sim-offline", name: "离线模拟助手" },
];

export interface AgentBackendStatus {
  readonly checked: boolean;
  readonly online: boolean;
  readonly available: boolean;
  readonly piPath: string | null;
  readonly piVersion: string | null;
  readonly backendMode: OpsBackendMode;
}

type AgentSseEvent =
  | {
      readonly type: "status";
      readonly mode: "pi-native" | "pi-mcp";
      readonly running: boolean;
      readonly available: boolean;
      readonly piVersion: string | null;
    }
  | { readonly type: "text_delta"; readonly text: string }
  | { readonly type: "thinking_delta"; readonly text: string }
  | {
      readonly type: "tool_start";
      readonly toolCallId: string;
      readonly toolName: string;
      readonly args: Record<string, unknown>;
    }
  | {
      readonly type: "tool_end";
      readonly toolCallId: string;
      readonly toolName: string;
      readonly text: string;
      readonly isError: boolean;
      readonly durationMs?: number;
    }
  | {
      readonly type: "permission_request";
      readonly requestId: number;
      readonly toolCallId?: string;
      readonly toolName?: string;
      readonly title: string;
      readonly message: string;
      readonly args?: Record<string, unknown>;
      readonly options: readonly {
        readonly optionId: string;
        readonly name: string;
        readonly kind: string;
      }[];
    }
  | { readonly type: "system"; readonly text: string }
  | { readonly type: "turn_settled"; readonly aborted: boolean }
  | { readonly type: "error"; readonly message: string };

let onOpsStateChanged: () => void = () => {};

export function registerOpsStateRefreshCallback(cb: () => void): () => void {
  onOpsStateChanged = cb;
  return () => {
    if (onOpsStateChanged === cb) {
      onOpsStateChanged = () => {};
    }
  };
}

let agentStatus: AgentBackendStatus = {
  checked: false,
  online: false,
  available: false,
  piPath: null,
  piVersion: null,
  backendMode: "offline",
};

const statusListeners = new Set<() => void>();

export function subscribeAgentStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function getAgentStatusSnapshot(): AgentBackendStatus {
  return agentStatus;
}

function setAgentStatus(next: AgentBackendStatus): void {
  agentStatus = next;
  for (const listener of statusListeners) {
    listener();
  }
}

let activeEventSource: EventSource | null = null;
let activeEventMode: "pi-live" | null = null;
let offlinePermCounter = 9000;
let pendingOfflineResolver: ((optionId: string | null) => void) | null = null;
let autoSwitchedToLive = false;

function expandSlashCommand(text: string): string {
  const trimmed = text.trim();
  if (trimmed === "/diagnose") {
    return "请调用工具检查 agent-mcp-lab 当前健康状态与错误日志；如果存在活跃故障，请发起恢复动作并等待人工审批。";
  }
  if (trimmed === "/logs") {
    return "请只调用 query_lab_logs 查看最近错误和告警日志，总结根因即可，不要执行恢复动作。";
  }
  if (trimmed === "/fix") {
    return "请检查故障并申请执行 run_lab_remediation 把 agent-mcp-lab 修复到健康状态。";
  }
  return trimmed;
}

function closeEventStream(): void {
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
    activeEventMode = null;
  }
}

function ensureEventStream(
  mode: "pi-live",
  store: ChatSessionStore,
  base: string,
): void {
  if (activeEventSource && activeEventMode === mode) return;
  closeEventStream();

  const source = new EventSource(buildOpsUrl(base, `/api/agent/events?mode=${mode}`));
  activeEventSource = source;
  activeEventMode = mode;

  source.onmessage = (msg) => {
    let ev: AgentSseEvent;
    try {
      ev = JSON.parse(msg.data) as AgentSseEvent;
    } catch {
      return;
    }
    const threadId = store.getState().activeThreadId ?? undefined;

    switch (ev.type) {
      case "status": {
        if (ev.available && !agentStatus.available) {
          setAgentStatus({
            ...agentStatus,
            online: true,
            available: ev.available,
            piVersion: ev.piVersion,
          });
        }
        return;
      }
      case "thinking_delta": {
        store.ingestThoughtChunk(ev.text, threadId);
        return;
      }
      case "text_delta": {
        store.ingestTextChunk(ev.text, threadId);
        return;
      }
      case "tool_start": {
        const argPreview = Object.keys(ev.args).length > 0 ? JSON.stringify(ev.args) : "";
        store.ingestToolCall(
          {
            toolCallId: ev.toolCallId,
            name: ev.toolName,
            title: argPreview ? `${ev.toolName}(${argPreview})` : ev.toolName,
            status: "in_progress",
          },
          threadId,
        );
        return;
      }
      case "tool_end": {
        store.ingestToolCall(
          {
            toolCallId: ev.toolCallId,
            name: ev.toolName,
            status: ev.isError ? "failed" : "completed",
            contentText: ev.text,
          },
          threadId,
        );
        onOpsStateChanged();
        return;
      }
      case "permission_request": {
        if (ev.toolCallId) {
          store.ingestToolCall(
            {
              toolCallId: ev.toolCallId,
              name: ev.toolName ?? "run_lab_remediation",
              title: ev.title,
              status: "pending",
            },
            threadId,
          );
        }
        store.requestPermission(
          {
            requestId: ev.requestId,
            toolCallId: ev.toolCallId,
            summary: ev.message ? `${ev.title}\n${ev.message}` : ev.title,
            options: ev.options.map((opt) => ({
              optionId: opt.optionId,
              name: opt.name,
              kind: opt.kind,
            })),
            toolCall: ev.args
              ? { name: ev.toolName ?? "run_lab_remediation", input: ev.args }
              : undefined,
          },
          threadId,
        );
        return;
      }
      case "system": {
        store.appendSystem(ev.text, threadId);
        return;
      }
      case "turn_settled": {
        store.finishTurn(threadId, { settle: true });
        onOpsStateChanged();
        return;
      }
      case "error": {
        store.appendSystem(ev.message, threadId);
        store.finishTurn(threadId, { settle: true });
        return;
      }
      default:
        return;
    }
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function runOfflineSimulation(
  store: ChatSessionStore,
  threadId: string,
  rawText: string,
): Promise<void> {
  const prompt = expandSlashCommand(rawText);
  const simStore = useOpsSimStore.getState();
  const snapshot = simStore.getSnapshot();
  const { nativeTools, mcpTools } = useToolInjectionStore.getState();
  const pushTrace = useWireTraceStore.getState().pushLocalTrace;

  const nativePayload = LAB_TOOL_CATALOG.filter((t) =>
    nativeTools.includes(t.id),
  ).map((t) => ({
    name: t.nativeName,
    description: t.summary,
    parameters: t.parametersSchema,
  }));

  const mcpPayload = LAB_TOOL_CATALOG.filter((t) =>
    mcpTools.includes(t.id),
  ).map((t) => ({
    name: t.mcpName,
    description: t.summary,
    parameters: t.parametersSchema,
  }));

  const builtinToolsPayload = [
    { name: "read", description: "Read file contents" },
    { name: "bash", description: "Execute bash command" },
    { name: "edit", description: "Replace exact text in file" },
    { name: "write", description: "Write content to file" },
  ];

  const allDeclaredPayload = [
    ...builtinToolsPayload,
    ...nativePayload,
    ...mcpPayload,
  ];

  pushTrace({
    mode: "sim-offline",
    kind: "provider-request",
    status: "success",
    title: `宿主拼装请求发给模型（内置 4 + 原生 FC ${nativePayload.length} + MCP ${mcpPayload.length}）`,
    toolLabel: "before_provider_request",
    meta: `${allDeclaredPayload.length} tools`,
    activeTools: allDeclaredPayload.map((t) => t.name),
    requestPayload: {
      model: "offline-sim/demo-model",
      tools: allDeclaredPayload,
      recentMessages: [{ role: "user", content: prompt }],
    },
  });

  if (nativeTools.length === 0 && mcpTools.length === 0) {
    store.ingestThoughtChunk(
      "检查上下文：仅包含 pi 原生内置文件工具（read/bash/edit/write），原生与 MCP 自定义运维工具均未注入。",
      threadId,
    );
    await delay(240);
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "仅剩内置工具，模型未发自定义 toolCall",
      toolLabel: "stop=stop",
      meta: "0 custom toolCall",
      responsePayload: {
        stopReason: "stop",
        toolCalls: [],
        content: [
          {
            type: "text",
            text: "当前只激活了 pi 内置文件工具（read、bash、edit、write），原生 FC（0/3）和 MCP（0/3）均未注入，无法直接读取网页实时内存状态或 503 指标。",
          },
        ],
      },
    });
    store.ingestTextChunk(
      "当前仅保留了 `pi` 内置工具（`read`、`bash`、`edit`、`write`），原生 FC（`0/3`）和 MCP（`0/3`）自定义工具均未注入。你可以点击上方任意预设（例如「原生FC(3+0)」或「MCP(0+3)」）对比注入效果。",
      threadId,
    );
    store.finishTurn(threadId, { settle: true });
    return;
  }

  const pickChannel = (id: "get_lab_health" | "query_lab_logs" | "run_lab_remediation") => {
    if (mcpTools.includes(id)) return { via: "mcp" as const, name: `mcp__lab_ops__${id}` };
    if (nativeTools.includes(id)) return { via: "native" as const, name: id };
    return null;
  };

  const healthChan = pickChannel("get_lab_health");
  const logsChan = pickChannel("query_lab_logs");
  const remChan = pickChannel("run_lab_remediation");

  const hasFault =
    snapshot.activeFaults.error503 ||
    snapshot.activeFaults.slowQuery ||
    snapshot.activeFaults.cacheBloat;
  const logsOnly =
    prompt.includes("不要执行") || prompt.includes("只查") || prompt.includes("仅查看");

  store.ingestThoughtChunk(
    `当前激活原生 FC ${nativePayload.length}/3、MCP ${mcpPayload.length}/3（${[...nativePayload, ...mcpPayload].map((t) => t.name).join("、")}），开始排查。`,
    threadId,
  );
  await delay(200);

  if (healthChan) {
    const healthId = `sim-health-${Date.now()}`;
    const healthPayload = {
      status: snapshot.status,
      p95LatencyMs: snapshot.p95LatencyMs,
      errorRatePercent: snapshot.errorRatePercent,
      activeFaults: snapshot.activeFaults,
    };

    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: `模型返回 1 个 toolCall：${healthChan.name}`,
      toolLabel: "stop=toolUse",
      meta: healthChan.via === "mcp" ? "MCP" : "Native FC",
      responsePayload: {
        stopReason: "toolUse",
        content: [{ type: "toolCall", id: healthId, name: healthChan.name, arguments: {} }],
      },
    });

    store.ingestToolCall(
      {
        toolCallId: healthId,
        name: healthChan.name,
        title: `${healthChan.name}()`,
        status: "in_progress",
      },
      threadId,
    );
    await delay(220);

    const healthJson = JSON.stringify(healthPayload, null, 2);
    if (healthChan.via === "mcp") {
      pushTrace({
        mode: "sim-offline",
        kind: "mcp-jsonrpc",
        status: "success",
        title: "MCP stdio JSON-RPC 2.0：tools/call (get_lab_health)",
        toolLabel: healthChan.name,
        meta: "18 ms",
        requestPayload: {
          jsonrpc: "2.0",
          id: 101,
          method: "tools/call",
          params: { name: "get_lab_health", arguments: {} },
        },
        responsePayload: {
          jsonrpc: "2.0",
          id: 101,
          result: { content: [{ type: "text", text: healthJson }], isError: false },
        },
      });
    }

    pushTrace({
      mode: "sim-offline",
      kind: "tool-execution",
      status: "success",
      title: `工具执行结果：${healthChan.name}`,
      toolLabel: healthChan.name,
      meta: healthChan.via === "mcp" ? "MCP 18 ms" : "进程内 4 ms",
      requestPayload: { toolCallId: healthId, toolName: healthChan.name, arguments: {} },
      responsePayload: { isError: false, result: healthPayload },
    });

    store.ingestToolCall(
      {
        toolCallId: healthId,
        name: healthChan.name,
        title: `${healthChan.name}()`,
        status: "completed",
        contentText: healthJson,
      },
      threadId,
    );
  }

  const errLogs = snapshot.recentLogs.filter((l) => l.level === "error" || l.level === "warn");

  if (logsChan) {
    const logsId = `sim-logs-${Date.now()}`;
    const logArgs = { level: "error", limit: 5 };

    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: `模型返回 1 个 toolCall：${logsChan.name}`,
      toolLabel: "stop=toolUse",
      meta: logsChan.via === "mcp" ? "MCP" : "Native FC",
      responsePayload: {
        stopReason: "toolUse",
        content: [{ type: "toolCall", id: logsId, name: logsChan.name, arguments: logArgs }],
      },
    });

    store.ingestToolCall(
      {
        toolCallId: logsId,
        name: logsChan.name,
        title: `${logsChan.name}({"level":"error","limit":5})`,
        status: "in_progress",
      },
      threadId,
    );
    await delay(220);

    const logsJson = JSON.stringify(errLogs.slice(0, 5), null, 2);
    if (logsChan.via === "mcp") {
      pushTrace({
        mode: "sim-offline",
        kind: "mcp-jsonrpc",
        status: "success",
        title: "MCP stdio JSON-RPC 2.0：tools/call (query_lab_logs)",
        toolLabel: logsChan.name,
        meta: "21 ms",
        requestPayload: {
          jsonrpc: "2.0",
          id: 102,
          method: "tools/call",
          params: { name: "query_lab_logs", arguments: logArgs },
        },
        responsePayload: {
          jsonrpc: "2.0",
          id: 102,
          result: { content: [{ type: "text", text: logsJson }], isError: false },
        },
      });
    }

    pushTrace({
      mode: "sim-offline",
      kind: "tool-execution",
      status: "success",
      title: `工具执行结果：${logsChan.name}`,
      toolLabel: logsChan.name,
      meta: logsChan.via === "mcp" ? "MCP 21 ms" : "进程内 5 ms",
      requestPayload: { toolCallId: logsId, toolName: logsChan.name, arguments: logArgs },
      responsePayload: { isError: false, rows: errLogs.slice(0, 5) },
    });

    store.ingestToolCall(
      {
        toolCallId: logsId,
        name: logsChan.name,
        title: `${logsChan.name}({"level":"error","limit":5})`,
        status: "completed",
        contentText: logsJson,
      },
      threadId,
    );
  }

  if (!hasFault) {
    const replyText = healthChan
      ? `巡检完成（走 ${healthChan.via === "mcp" ? "MCP Server" : "原生 Function Calling"} 通道）：当前站点状态为 \`${snapshot.status}\`（P95 延迟 ${snapshot.p95LatencyMs} ms，5xx 错误率 ${snapshot.errorRatePercent}%），未检测到故障。`
      : `已检查最近 ${errLogs.length} 条日志（当前未注入 \`get_lab_health\`）。如需完整修复闭环，请点开「注入 503」与对应工具开关。`;
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "模型收敛输出最终回复",
      toolLabel: "stop=stop",
      meta: "final text",
      responsePayload: {
        stopReason: "stop",
        content: [{ type: "text", text: replyText }],
      },
    });
    store.ingestTextChunk(replyText, threadId);
    store.finishTurn(threadId, { settle: true });
    return;
  }

  if (logsOnly) {
    const replyText = `已按你的要求只查不改：当前状态为 \`${snapshot.status}\`，最近有 ${errLogs.length} 条告警/错误日志（错误率 ${snapshot.errorRatePercent}%，延迟 ${snapshot.p95LatencyMs} ms）。如需修复请发送 \`/fix\`。`;
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "模型收敛输出最终回复（只读排查）",
      toolLabel: "stop=stop",
      meta: "final text",
      responsePayload: { stopReason: "stop", content: [{ type: "text", text: replyText }] },
    });
    store.ingestTextChunk(replyText, threadId);
    store.finishTurn(threadId, { settle: true });
    return;
  }

  if (!remChan) {
    const replyText = `已定位到当前站点处于 \`${snapshot.status}\`（5xx 错误率 ${snapshot.errorRatePercent}%），但原生与 MCP 渠道均未注入 \`run_lab_remediation\`，因此仅有只读权限、无法发起恢复。请点亮任意渠道的恢复工具开关后重试。`;
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "模型发现异常但缺少 run_lab_remediation 注入",
      toolLabel: "stop=stop",
      meta: "read-only limit",
      responsePayload: { stopReason: "stop", content: [{ type: "text", text: replyText }] },
    });
    store.ingestTextChunk(replyText, threadId);
    store.finishTurn(threadId, { settle: true });
    return;
  }

  const remId = `sim-rem-${Date.now()}`;
  const reason = snapshot.activeFaults.error503
    ? "Detected 503 outage on /api/lab/trace"
    : snapshot.activeFaults.slowQuery
      ? "Detected high latency on /api/lab/logs"
      : "Detected memory cache bloat";
  const remArgs = { action: "reset_fault", reason };

  pushTrace({
    mode: "sim-offline",
    kind: "model-response",
    status: "success",
    title: `模型返回 1 个 toolCall：${remChan.name}`,
    toolLabel: "stop=toolUse",
    meta: remChan.via === "mcp" ? "MCP" : "Native FC",
    responsePayload: {
      stopReason: "toolUse",
      content: [{ type: "toolCall", id: remId, name: remChan.name, arguments: remArgs }],
    },
  });

  store.ingestToolCall(
    {
      toolCallId: remId,
      name: remChan.name,
      title: `${remChan.name}({"action":"reset_fault"})`,
      status: "pending",
    },
    threadId,
  );

  pushTrace({
    mode: "sim-offline",
    kind: "approval-gate",
    status: "running",
    title: `触发人工审批拦截：${remChan.name}`,
    toolLabel: "pi.on('tool_call')",
    meta: "awaiting confirm",
    requestPayload: {
      hook: "tool_call",
      toolName: remChan.name,
      arguments: remArgs,
    },
  });

  const requestId = offlinePermCounter++;
  const decision = await new Promise<string | null>((resolve) => {
    pendingOfflineResolver = resolve;
    store.requestPermission(
      {
        requestId,
        toolCallId: remId,
        summary: `确认执行教学网站恢复动作？\ntool=${remChan.name} | action=reset_fault | reason=${reason}`,
        options: [
          { optionId: "allow", name: "允许执行", kind: "allow_once" },
          { optionId: "deny", name: "拒绝拦截", kind: "reject_once" },
        ],
        toolCall: { name: remChan.name, input: remArgs },
      },
      threadId,
    );
  });
  pendingOfflineResolver = null;

  pushTrace({
    mode: "sim-offline",
    kind: "approval-gate",
    status: decision === "allow" ? "success" : "error",
    title: decision === "allow" ? "人工审批已放行执行" : "人工审批已拦截 (block: true)",
    toolLabel: "extension_ui_response",
    meta: decision === "allow" ? "confirmed=true" : "blocked",
    responsePayload: {
      type: "extension_ui_response",
      requestId,
      confirmed: decision === "allow",
      cancelled: decision === null,
    },
  });

  if (decision === "allow") {
    const resultText = useOpsSimStore.getState().applyRemediation("reset_fault", reason);
    if (remChan.via === "mcp") {
      pushTrace({
        mode: "sim-offline",
        kind: "mcp-jsonrpc",
        status: "success",
        title: "MCP stdio JSON-RPC 2.0：tools/call (run_lab_remediation)",
        toolLabel: remChan.name,
        meta: "14 ms",
        requestPayload: {
          jsonrpc: "2.0",
          id: 103,
          method: "tools/call",
          params: { name: "run_lab_remediation", arguments: remArgs },
        },
        responsePayload: {
          jsonrpc: "2.0",
          id: 103,
          result: { content: [{ type: "text", text: resultText }], isError: false },
        },
      });
    }

    pushTrace({
      mode: "sim-offline",
      kind: "tool-execution",
      status: "success",
      title: `工具执行结果：${remChan.name}`,
      toolLabel: remChan.name,
      meta: remChan.via === "mcp" ? "MCP 14 ms" : "进程内 4 ms",
      requestPayload: { toolCallId: remId, toolName: remChan.name, arguments: remArgs },
      responsePayload: { isError: false, text: resultText },
    });

    store.ingestToolCall(
      {
        toolCallId: remId,
        name: remChan.name,
        status: "completed",
        contentText: resultText,
      },
      threadId,
    );
    onOpsStateChanged();
    const replyText = `已通过审批并经 ${remChan.via === "mcp" ? "MCP 通道" : "原生 FC 通道"} 执行 \`${remChan.name}\`：${resultText} 站点已恢复绿色健康态。`;
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "模型收敛输出最终回复（修复完成）",
      toolLabel: "stop=stop",
      meta: "final text",
      responsePayload: { stopReason: "stop", content: [{ type: "text", text: replyText }] },
    });
    store.ingestTextChunk(replyText, threadId);
  } else {
    pushTrace({
      mode: "sim-offline",
      kind: "tool-execution",
      status: "error",
      title: `工具被门禁拦截：${remChan.name}`,
      toolLabel: remChan.name,
      meta: "blocked",
      requestPayload: { toolCallId: remId, toolName: remChan.name, arguments: remArgs },
      responsePayload: { isError: true, error: "Operator denied remediation action" },
    });
    store.ingestToolCall(
      {
        toolCallId: remId,
        name: remChan.name,
        status: "failed",
        contentText: "Blocked: Operator denied remediation action",
      },
      threadId,
    );
    const replyText = `操作员已拒绝执行 \`${remChan.name}\`，教学网站保持当前故障状态未改动。`;
    pushTrace({
      mode: "sim-offline",
      kind: "model-response",
      status: "success",
      title: "模型收到拦截提示并收敛回复",
      toolLabel: "stop=stop",
      meta: "final text",
      responsePayload: { stopReason: "stop", content: [{ type: "text", text: replyText }] },
    });
    store.ingestTextChunk(replyText, threadId);
  }
  store.finishTurn(threadId, { settle: true });
}

const transport: ChatTransportPort = {
  async sendText(threadId, text) {
    const runtimeId = labChatStore.getState().modelConfig.runtimeId as LabChatRuntimeId;
    const expanded = expandSlashCommand(text);

    if (runtimeId === "sim-offline") {
      await runOfflineSimulation(labChatStore, threadId, expanded);
      return;
    }

    const base = getCachedOpsApiBase() ?? (await resolveOpsApiBase());
    if (base === null) {
      labChatStore.appendSystem(
        "当前处于离线环境（未检测到 Vite 内嵌服务端或 127.0.0.1:39410）。请在本地运行 `bun run dev` 直连本机 pi，或将底部运行模式切为「离线模拟助手」。",
        threadId,
      );
      labChatStore.finishTurn(threadId, { settle: true });
      return;
    }

    ensureEventStream(runtimeId, labChatStore, base);
    try {
      const res = await fetch(buildOpsUrl(base, "/api/agent/prompt"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: runtimeId, message: expanded }),
      });
      if (!res.ok) {
        const body = await res.text();
        labChatStore.appendSystem(
          `真机请求失败 (${res.status})：${body || "请检查本地服务与 pi 状态"}`,
          threadId,
        );
        labChatStore.finishTurn(threadId, { settle: true });
      }
    } catch {
      labChatStore.appendSystem(
        "连接本地真机服务端失败。请在本地运行 `bun run dev`，或切换为「离线模拟助手」。",
        threadId,
      );
      labChatStore.finishTurn(threadId, { settle: true });
    }
  },

  async cancel(threadId) {
    const runtimeId = labChatStore.getState().modelConfig.runtimeId as LabChatRuntimeId;
    if (pendingOfflineResolver) {
      pendingOfflineResolver(null);
      pendingOfflineResolver = null;
    }
    if (runtimeId === "sim-offline") {
      labChatStore.finishTurn(threadId, { settle: true });
      return;
    }
    const base = getCachedOpsApiBase();
    if (base !== null) {
      try {
        await fetch(buildOpsUrl(base, "/api/agent/abort"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: runtimeId }),
        });
      } catch {
        // Ignore abort network error when offline
      }
    }
    labChatStore.finishTurn(threadId, { settle: true });
  },

  async respondPermission(requestId, optionId) {
    if (pendingOfflineResolver) {
      pendingOfflineResolver(optionId);
      pendingOfflineResolver = null;
      return;
    }
    const runtimeId = labChatStore.getState().modelConfig.runtimeId as LabChatRuntimeId;
    if (runtimeId === "sim-offline") return;
    const base = getCachedOpsApiBase() ?? (await resolveOpsApiBase());
    if (base === null) return;
    try {
      await fetch(buildOpsUrl(base, "/api/agent/permission"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: runtimeId, requestId, optionId }),
      });
    } catch (err) {
      console.error("[labChatRuntime] respondPermission failed:", err);
    }
  },
};

export const labChatStore: ChatSessionStore = createChatSessionStore({
  initialRuntimeId: "sim-offline",
  transport,
});

export async function refreshAgentBackendStatus(): Promise<AgentBackendStatus> {
  const base = await resolveOpsApiBase();
  if (base === null) {
    const next: AgentBackendStatus = {
      checked: true,
      online: false,
      available: false,
      piPath: null,
      piVersion: null,
      backendMode: "offline",
    };
    setAgentStatus(next);
    return next;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 500);
  try {
    const res = await fetch(buildOpsUrl(base, "/api/agent/status"), {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      readonly available?: boolean;
      readonly piPath?: string | null;
      readonly piVersion?: string | null;
    };
    const next: AgentBackendStatus = {
      checked: true,
      online: true,
      available: Boolean(data.available),
      piPath: data.piPath ?? null,
      piVersion: data.piVersion ?? null,
      backendMode: getBackendMode(base),
    };
    setAgentStatus(next);

    if (next.available && !autoSwitchedToLive) {
      autoSwitchedToLive = true;
      const state = labChatStore.getState();
      const active = state.threads.find((t) => t.id === state.activeThreadId);
      if (!active || active.feed.messages.length === 0) {
        labChatStore.selectRuntime("pi-live");
        ensureEventStream("pi-live", labChatStore, base);
      }
    }
    return next;
  } catch {
    const next: AgentBackendStatus = {
      checked: true,
      online: false,
      available: false,
      piPath: null,
      piVersion: null,
      backendMode: "offline",
    };
    setAgentStatus(next);
    return next;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function resetActiveLabChat(): Promise<void> {
  const runtimeId = labChatStore.getState().modelConfig.runtimeId as LabChatRuntimeId;
  if (pendingOfflineResolver) {
    pendingOfflineResolver(null);
    pendingOfflineResolver = null;
  }
  labChatStore.clearActiveThread();
  if (runtimeId === "pi-live") {
    const base = getCachedOpsApiBase();
    if (base === null) return;
    try {
      await fetch(buildOpsUrl(base, "/api/agent/reset"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: runtimeId }),
      });
    } catch {
      // Ignore reset network failure when offline
    }
  }
}

export function handleChatRuntimeChanged(runtimeId: string): void {
  if (runtimeId === "pi-live") {
    void resolveOpsApiBase().then((base) => {
      if (base !== null) {
        ensureEventStream("pi-live", labChatStore, base);
      }
    });
  } else {
    closeEventStream();
  }
}

export function selectLabChatRuntime(runtimeId: LabChatRuntimeId): void {
  labChatStore.selectRuntime(runtimeId);
  handleChatRuntimeChanged(runtimeId);
}
