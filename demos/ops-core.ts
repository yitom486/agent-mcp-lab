import { type ChildProcessWithoutNullStreams, spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  redactSensitive,
  type WireTraceKind,
  type WireTraceMode,
  type WireTraceRecord,
} from "./redact.ts";

export type OpsLogLevel = "info" | "warn" | "error";
export type FaultKey = "error503" | "slowQuery" | "cacheBloat" | "maintenanceMode";
export type RemediationAction = "reset_fault" | "clear_cache" | "toggle_maintenance";
export type LiveAgentMode = "pi-live" | "pi-native" | "pi-mcp";
export type LabToolName = "get_lab_health" | "query_lab_logs" | "run_lab_remediation";
export type RuntimeLabel = "vite-embedded" | "local-bun";

export interface LabToolConfig {
  readonly nativeTools: readonly LabToolName[];
  readonly mcpTools: readonly LabToolName[];
}

export interface OpsLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly level: OpsLogLevel;
  readonly route: string;
  readonly statusCode: number;
  readonly durationMs: number;
  readonly message: string;
}

export interface OpsHealthSnapshot {
  readonly source: "local-bun";
  readonly runtimeLabel: RuntimeLabel;
  readonly status: "healthy" | "degraded" | "outage";
  readonly uptimeSeconds: number;
  readonly memoryRssMb: number;
  readonly heapUsedMb: number;
  readonly p95LatencyMs: number;
  readonly errorRatePercent: number;
  readonly activeFaults: {
    readonly error503: boolean;
    readonly slowQuery: boolean;
    readonly cacheBloat: boolean;
    readonly maintenanceMode: boolean;
  };
  readonly latencySeries: readonly number[];
  readonly recentLogs: readonly OpsLogEntry[];
}

type AgentSseEvent =
  | {
      readonly type: "status";
      readonly mode: LiveAgentMode;
      readonly running: boolean;
      readonly available: boolean;
      readonly piVersion: string | null;
      readonly runtimeLabel: RuntimeLabel;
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

type TraceStreamMessage =
  | { readonly type: "snapshot"; readonly traces: readonly WireTraceRecord[] }
  | { readonly type: "trace"; readonly record: WireTraceRecord }
  | { readonly type: "clear" };

interface RpcSession {
  readonly mode: "pi-live";
  proc: ChildProcessWithoutNullStreams | null;
  running: boolean;
  seq: number;
  lastPendingToolCall: { id: string; name: string; args: Record<string, unknown> } | null;
  lastConfirmMode: WireTraceMode;
  readonly pendingConfirms: Map<number, string>;
  readonly subscribers: Set<(event: AgentSseEvent) => void>;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

function resolveWhich(cmd: string): string | null {
  try {
    const res = spawnSync("which", [cmd], { encoding: "utf8" });
    if (res.status === 0 && typeof res.stdout === "string") {
      const first = res.stdout.trim().split(/\r?\n/)[0]?.trim();
      return first || null;
    }
  } catch {
    // ignore lookup failure
  }
  return null;
}

function detectPiBinary(): { piPath: string | null; piVersion: string | null } {
  const candidates = [
    process.env.PI_BIN,
    resolveWhich("pi"),
    path.join(os.homedir(), ".local/bin/pi"),
    path.join(os.homedir(), ".pi/bin/pi"),
    "/usr/local/bin/pi",
  ].filter((item): item is string => typeof item === "string" && item.length > 0);

  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      const out = spawnSync(candidate, ["--version"], { encoding: "utf8" });
      if (out.status === 0) {
        const version = (out.stdout ?? "").trim() || null;
        return { piPath: candidate, piVersion: version };
      }
    } catch {
      continue;
    }
  }
  return { piPath: null, piVersion: null };
}

function detectBunBinary(): string {
  const isBunProcess = typeof (process.versions as Record<string, unknown>).bun === "string";
  const candidates = [
    process.env.LAB_BUN_BIN,
    isBunProcess ? process.execPath : null,
    resolveWhich("bun"),
    path.join(os.homedir(), ".bun/bin/bun"),
    "/usr/local/bin/bun",
  ].filter((item): item is string => typeof item === "string" && item.length > 0);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return "bun";
}

function isLabToolName(value: unknown): value is LabToolName {
  return (
    value === "get_lab_health" ||
    value === "query_lab_logs" ||
    value === "run_lab_remediation"
  );
}

function isWireTraceKind(value: unknown): value is WireTraceKind {
  return (
    value === "provider-request" ||
    value === "model-response" ||
    value === "tool-execution" ||
    value === "mcp-jsonrpc" ||
    value === "approval-gate" ||
    value === "injection-change"
  );
}

function isWireTraceMode(value: unknown): value is WireTraceMode {
  return (
    value === "pi-live" ||
    value === "pi-native" ||
    value === "pi-mcp" ||
    value === "sim-offline"
  );
}

function parseMode(raw: unknown): LiveAgentMode | null {
  return raw === "pi-live" || raw === "pi-native" || raw === "pi-mcp" ? "pi-live" : null;
}

function classifyToolTraceMode(toolName?: string): WireTraceMode {
  if (!toolName) return "pi-live";
  if (toolName.startsWith("mcp__")) return "pi-mcp";
  if (isLabToolName(toolName)) return "pi-native";
  return "pi-live";
}

function extractTextFromResult(result: unknown): string {
  if (!result || typeof result !== "object") return typeof result === "string" ? result : "";
  const rec = result as Record<string, unknown>;
  const content = rec.content;
  if (Array.isArray(content)) {
    const texts: string[] = [];
    for (const block of content) {
      if (block && typeof block === "object") {
        const text = (block as Record<string, unknown>).text;
        if (typeof text === "string" && text) texts.push(text);
      }
    }
    if (texts.length > 0) return texts.join("\n");
  }
  return JSON.stringify(result, null, 2);
}

function sendNodeJson(res: ServerResponse, data: unknown, status = 200): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...CORS_HEADERS,
  });
  res.end(body);
}

function sendNodeText(res: ServerResponse, text: string, status = 200): void {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    ...CORS_HEADERS,
  });
  res.end(text);
}

async function readNodeJsonBody(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        if (!raw) {
          resolve(null);
          return;
        }
        const parsed = JSON.parse(raw);
        resolve(
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null,
        );
      } catch {
        resolve(null);
      }
    });
    req.on("error", () => resolve(null));
  });
}

function attachLineReader(
  readable: NodeJS.ReadableStream,
  onLine: (line: string) => void,
): void {
  const decoder = new TextDecoder();
  let buffer = "";
  readable.on("data", (chunk: Buffer | Uint8Array | string) => {
    buffer += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    while (true) {
      const idx = buffer.indexOf("\n");
      if (idx === -1) break;
      const line = buffer.slice(0, idx).replace(/\r$/, "");
      buffer = buffer.slice(idx + 1);
      if (line.trim()) onLine(line);
    }
  });
  readable.on("end", () => {
    const tail = buffer.trim();
    if (tail) onLine(tail);
  });
}

export interface LabOpsControllerOptions {
  readonly selfBaseUrl?: string;
  readonly runtimeLabel?: RuntimeLabel;
}

export interface LabOpsController {
  readonly piPath: string | null;
  readonly piVersion: string | null;
  readonly runtimeLabel: RuntimeLabel;
  setSelfBaseUrl: (url: string) => void;
  handleNodeRequest: (req: IncomingMessage, res: ServerResponse) => Promise<boolean>;
  shutdown: () => void;
}

export function createLabOpsController(
  options?: LabOpsControllerOptions,
): LabOpsController {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const extNativePath = path.join(currentDir, "pi-lab-ops-extension.ts");
  const extMcpPath = path.join(currentDir, "pi-lab-mcp-extension.ts");
  const runtimeLabel: RuntimeLabel = options?.runtimeLabel ?? "vite-embedded";
  let selfBaseUrl = options?.selfBaseUrl ?? "http://127.0.0.1:39410";

  const piInfo = detectPiBinary();
  const bunBin = detectBunBinary();
  const startedAtMs = Date.now();

  let faultState: Record<FaultKey, boolean> = {
    error503: false,
    slowQuery: false,
    cacheBloat: false,
    maintenanceMode: false,
  };

  let logs: OpsLogEntry[] = [
    {
      id: "ops-init-1",
      timestamp: nowTimeLabel(),
      level: "info",
      route: "/api/ops/health",
      statusCode: 200,
      durationMs: 4,
      message: `Ops telemetry engine ready (${runtimeLabel})`,
    },
    {
      id: "ops-init-2",
      timestamp: nowTimeLabel(),
      level: "info",
      route: "/api/lab/trace",
      statusCode: 200,
      durationMs: 12,
      message: "Ready for native pi extension and MCP stdio telemetry calls",
    },
  ];

  let toolConfig: LabToolConfig = {
    nativeTools: ["get_lab_health", "query_lab_logs", "run_lab_remediation"],
    mcpTools: [],
  };

  let wireTraces: WireTraceRecord[] = [];
  const traceSubscribers = new Set<(msg: TraceStreamMessage) => void>();

  const unifiedSession: RpcSession = {
    mode: "pi-live",
    proc: null,
    running: false,
    seq: 1,
    lastPendingToolCall: null,
    lastConfirmMode: "pi-live",
    pendingConfirms: new Map(),
    subscribers: new Set(),
  };

  const sessions = new Map<"pi-live", RpcSession>([["pi-live", unifiedSession]]);

  function getSession(_mode: LiveAgentMode): RpcSession {
    return unifiedSession;
  }

  function broadcastAgent(session: RpcSession, event: AgentSseEvent): void {
    for (const listener of session.subscribers) {
      listener(event);
    }
  }

  function pushWireTrace(
    input: Omit<WireTraceRecord, "id" | "timestamp">,
  ): WireTraceRecord {
    const record: WireTraceRecord = {
      ...input,
      id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTimeLabel(),
      requestPayload:
        input.requestPayload !== undefined
          ? redactSensitive(input.requestPayload)
          : undefined,
      responsePayload:
        input.responsePayload !== undefined
          ? redactSensitive(input.responsePayload)
          : undefined,
    };
    wireTraces = [record, ...wireTraces].slice(0, 60);
    for (const listener of traceSubscribers) {
      listener({ type: "trace", record });
    }
    return record;
  }

  function clearWireTraces(): void {
    wireTraces = [];
    for (const listener of traceSubscribers) {
      listener({ type: "clear" });
    }
  }

  function appendLog(
    level: OpsLogLevel,
    route: string,
    statusCode: number,
    durationMs: number,
    message: string,
  ): void {
    const entry: OpsLogEntry = {
      id: `ops-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTimeLabel(),
      level,
      route,
      statusCode,
      durationMs,
      message,
    };
    logs = [entry, ...logs].slice(0, 50);
  }

  function getHealthSnapshot(): OpsHealthSnapshot {
    const mem = process.memoryUsage();
    const baseRss = Math.max(1, Math.round(mem.rss / (1024 * 1024)));
    const baseHeap = Math.max(1, Math.round(mem.heapUsed / (1024 * 1024)));
    const status: OpsHealthSnapshot["status"] = faultState.error503
      ? "outage"
      : faultState.slowQuery || faultState.cacheBloat || faultState.maintenanceMode
        ? "degraded"
        : "healthy";
    const baseLatency = faultState.slowQuery ? 1520 : 18;
    const latencySeries = [
      14,
      17,
      15,
      19,
      16,
      faultState.slowQuery ? 640 : 17,
      faultState.slowQuery ? 1460 : 18,
      baseLatency,
    ];
    return {
      source: "local-bun",
      runtimeLabel,
      status,
      uptimeSeconds: Math.max(1, Math.floor((Date.now() - startedAtMs) / 1000)),
      memoryRssMb: faultState.cacheBloat ? baseRss + 320 : baseRss,
      heapUsedMb: faultState.cacheBloat ? baseHeap + 260 : baseHeap,
      p95LatencyMs: baseLatency,
      errorRatePercent: faultState.error503 ? 37.5 : 0,
      activeFaults: { ...faultState },
      latencySeries,
      recentLogs: logs.slice(0, 20),
    };
  }

  function applyFaultToggle(fault: FaultKey, enabled: boolean): OpsHealthSnapshot {
    faultState = { ...faultState, [fault]: enabled };
    appendLog(
      enabled ? (fault === "error503" ? "error" : "warn") : "info",
      fault === "error503"
        ? "/api/lab/trace"
        : fault === "slowQuery"
          ? "/api/lab/logs"
          : "/api/ops/health",
      enabled && fault === "error503" ? 503 : 200,
      enabled && fault === "slowQuery" ? 1540 : 14,
      enabled ? `Fault injected: ${fault} activated` : `Fault cleared: ${fault} restored`,
    );
    return getHealthSnapshot();
  }

  function applyRemediation(action: RemediationAction, reason: string): string {
    switch (action) {
      case "reset_fault":
        faultState = {
          error503: false,
          slowQuery: false,
          cacheBloat: false,
          maintenanceMode: faultState.maintenanceMode,
        };
        appendLog("info", "/api/ops/remediate", 200, 11, `Remediation reset_fault executed (${reason})`);
        return "All injected faults cleared; service returned to healthy.";
      case "clear_cache":
        faultState = { ...faultState, cacheBloat: false };
        appendLog("info", "/api/ops/remediate", 200, 16, `Cache cleared (${reason})`);
        return "In-memory trace cache purged; heap pressure released.";
      case "toggle_maintenance": {
        const nextMode = !faultState.maintenanceMode;
        faultState = { ...faultState, maintenanceMode: nextMode };
        appendLog(
          nextMode ? "warn" : "info",
          "/api/ops/remediate",
          200,
          8,
          `Maintenance mode ${nextMode ? "enabled" : "disabled"} (${reason})`,
        );
        return `Maintenance mode is now ${nextMode ? "ON" : "OFF"}.`;
      }
      default: {
        const exhaustive: never = action;
        return `Unknown action: ${String(exhaustive)}`;
      }
    }
  }

  function handleRpcRecord(session: RpcSession, record: Record<string, unknown>): void {
    const type = record.type;
    if (typeof type !== "string") return;

    switch (type) {
      case "agent_start": {
        session.running = true;
        broadcastAgent(session, {
          type: "status",
          mode: session.mode,
          running: true,
          available: piInfo.piPath !== null,
          piVersion: piInfo.piVersion,
          runtimeLabel,
        });
        return;
      }
      case "message_update": {
        const nested = record.assistantMessageEvent;
        if (!nested || typeof nested !== "object") return;
        const ev = nested as Record<string, unknown>;
        if (ev.type === "text_delta" && typeof ev.delta === "string") {
          broadcastAgent(session, { type: "text_delta", text: ev.delta });
        } else if (ev.type === "thinking_delta" && typeof ev.delta === "string") {
          broadcastAgent(session, { type: "thinking_delta", text: ev.delta });
        } else if (ev.type === "toolcall_end" && ev.toolCall && typeof ev.toolCall === "object") {
          const tc = ev.toolCall as Record<string, unknown>;
          const id = typeof tc.id === "string" ? tc.id : "";
          const name = typeof tc.name === "string" ? tc.name : "";
          const args =
            tc.arguments && typeof tc.arguments === "object" && !Array.isArray(tc.arguments)
              ? (tc.arguments as Record<string, unknown>)
              : {};
          session.lastPendingToolCall = { id, name, args };
        }
        return;
      }
      case "tool_execution_start": {
        const toolCallId = typeof record.toolCallId === "string" ? record.toolCallId : `tc-${Date.now()}`;
        const toolName = typeof record.toolName === "string" ? record.toolName : "tool";
        const args =
          record.args && typeof record.args === "object" && !Array.isArray(record.args)
            ? (record.args as Record<string, unknown>)
            : {};
        session.lastPendingToolCall = { id: toolCallId, name: toolName, args };
        broadcastAgent(session, { type: "tool_start", toolCallId, toolName, args });
        return;
      }
      case "tool_execution_end": {
        const toolCallId = typeof record.toolCallId === "string" ? record.toolCallId : "";
        const toolName = typeof record.toolName === "string" ? record.toolName : "tool";
        const isError = Boolean(record.isError);
        const durationMs = typeof record.durationMs === "number" ? record.durationMs : undefined;
        const text = extractTextFromResult(record.result);
        broadcastAgent(session, { type: "tool_end", toolCallId, toolName, text, isError, durationMs });
        pushWireTrace({
          mode: classifyToolTraceMode(toolName),
          kind: "tool-execution",
          status: isError ? "error" : "success",
          title: `工具执行结果：${toolName}`,
          toolLabel: toolName,
          meta: durationMs !== undefined ? `${durationMs} ms` : undefined,
          requestPayload: {
            toolCallId,
            toolName,
            arguments: session.lastPendingToolCall?.id === toolCallId ? session.lastPendingToolCall.args : {},
          },
          responsePayload: {
            isError,
            durationMs,
            result: record.result,
          },
        });
        return;
      }
      case "extension_ui_request": {
        const method = record.method;
        const uiId = typeof record.id === "string" ? record.id : "";
        if (method === "confirm" && uiId) {
          const requestId = session.seq++;
          session.pendingConfirms.set(requestId, uiId);
          const title = typeof record.title === "string" ? record.title : "确认执行操作";
          const message = typeof record.message === "string" ? record.message : "";
          const gateMode = classifyToolTraceMode(session.lastPendingToolCall?.name);
          session.lastConfirmMode = gateMode;
          broadcastAgent(session, {
            type: "permission_request",
            requestId,
            toolCallId: session.lastPendingToolCall?.id,
            toolName: session.lastPendingToolCall?.name,
            title,
            message,
            args: session.lastPendingToolCall?.args,
            options: [
              { optionId: "allow", name: "允许执行", kind: "allow_once" },
              { optionId: "deny", name: "拒绝拦截", kind: "reject_once" },
            ],
          });
          pushWireTrace({
            mode: gateMode,
            kind: "approval-gate",
            status: "running",
            title: `触发人工审批拦截：${session.lastPendingToolCall?.name ?? "tool"}`,
            toolLabel: "pi.on('tool_call')",
            meta: "awaiting confirm",
            requestPayload: {
              hook: "tool_call",
              toolName: session.lastPendingToolCall?.name,
              args: session.lastPendingToolCall?.args,
              prompt: { title, message },
            },
          });
        } else if (method === "notify" && typeof record.message === "string") {
          broadcastAgent(session, { type: "system", text: record.message });
        }
        return;
      }
      case "message_end": {
        const msg = record.message;
        if (msg && typeof msg === "object") {
          const rec = msg as Record<string, unknown>;
          if (rec.role === "assistant") {
            if (rec.stopReason === "error" && typeof rec.errorMessage === "string") {
              broadcastAgent(session, { type: "error", message: rec.errorMessage });
            }
            const blocks = Array.isArray(rec.content) ? (rec.content as unknown[]) : [];
            const toolCallNames = blocks
              .map((b) => {
                if (!b || typeof b !== "object") return null;
                const block = b as Record<string, unknown>;
                return block.type === "toolCall" && typeof block.name === "string"
                  ? block.name
                  : null;
              })
              .filter((n): n is string => Boolean(n));
            const summaryTitle =
              toolCallNames.length > 0
                ? `模型返回 ${toolCallNames.length} 个 toolCall：${toolCallNames.join(", ")}`
                : rec.stopReason === "error"
                  ? "模型返回错误"
                  : "模型收敛输出最终回复";
            const usage = rec.usage as Record<string, unknown> | undefined;
            const totalTokens = usage && typeof usage.totalTokens === "number" ? usage.totalTokens : undefined;
            const responseMode: WireTraceMode = toolCallNames.some((n) => n.startsWith("mcp__"))
              ? "pi-mcp"
              : toolCallNames.some((n) => isLabToolName(n))
                ? "pi-native"
                : "pi-live";
            pushWireTrace({
              mode: responseMode,
              kind: "model-response",
              status: rec.stopReason === "error" ? "error" : "success",
              title: summaryTitle,
              toolLabel: typeof rec.stopReason === "string" ? `stop=${rec.stopReason}` : "assistant",
              meta: totalTokens !== undefined ? `${totalTokens} tok` : undefined,
              responsePayload: {
                model: rec.model,
                provider: rec.provider,
                stopReason: rec.stopReason,
                usage: rec.usage,
                content: rec.content,
                errorMessage: rec.errorMessage,
              },
            });
          }
        }
        return;
      }
      case "agent_settled": {
        session.running = false;
        broadcastAgent(session, { type: "turn_settled", aborted: Boolean(record.aborted) });
        return;
      }
      case "response": {
        const success = record.success === true;
        const command = typeof record.command === "string" ? record.command : "";
        if (!success) {
          const errorText = typeof record.error === "string" ? record.error : `RPC command ${command} failed`;
          session.running = false;
          broadcastAgent(session, { type: "error", message: errorText });
          return;
        }
        if (command === "prompt" && record.data && typeof record.data === "object") {
          const disposition = (record.data as Record<string, unknown>).disposition;
          if (disposition === "handled") {
            session.running = false;
            broadcastAgent(session, { type: "turn_settled", aborted: false });
          }
        }
        return;
      }
      case "extension_error": {
        const errorText = typeof record.error === "string" ? record.error : "Extension execution error";
        broadcastAgent(session, { type: "error", message: `pi extension error: ${errorText}` });
        return;
      }
      default:
        return;
    }
  }

  function ensurePiProcess(session: RpcSession): ChildProcessWithoutNullStreams {
    if (session.proc) return session.proc;
    if (!piInfo.piPath) {
      throw new Error("pi CLI binary not found on this machine");
    }

    const args = [
      "--mode",
      "rpc",
      "--no-session",
      "--no-extensions",
      "--no-skills",
      "--no-prompt-templates",
      "--no-themes",
      "--no-context-files",
      "-e",
      "builtin:mcp",
      "-e",
      extNativePath,
      "-e",
      extMcpPath,
    ];

    const proc = spawn(piInfo.piPath, args, {
      cwd: path.resolve(currentDir, ".."),
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        LAB_BUN_BIN: bunBin,
        LAB_OPS_URL: selfBaseUrl,
      },
    });

    session.proc = proc;

    attachLineReader(proc.stdout, (line) => {
      try {
        const parsed = JSON.parse(line) as Record<string, unknown>;
        handleRpcRecord(session, parsed);
      } catch (err) {
        console.error(`[ops-core:${session.mode}] failed to parse JSONL line:`, line, err);
      }
    });

    attachLineReader(proc.stderr, (line) => {
      console.error(`[pi:${session.mode}:stderr] ${line}`);
    });

    proc.on("exit", (code) => {
      if (session.proc === proc) {
        session.proc = null;
        session.pendingConfirms.clear();
        if (session.running || (code !== null && code !== 0)) {
          session.running = false;
          broadcastAgent(session, {
            type: "error",
            message: `pi (${session.mode}) exited with code ${code ?? "signal"}`,
          });
        }
      }
    });

    return proc;
  }

  function sendRpcCommand(session: RpcSession, payload: Record<string, unknown>): void {
    const proc = ensurePiProcess(session);
    proc.stdin.write(`${JSON.stringify(payload)}\n`, "utf8");
  }

  return {
    piPath: piInfo.piPath,
    piVersion: piInfo.piVersion,
    runtimeLabel,

    setSelfBaseUrl(nextUrl: string) {
      selfBaseUrl = nextUrl;
    },

    async handleNodeRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const pathname = url.pathname;
      const isApiRoute =
        pathname.startsWith("/api/ops/") ||
        pathname.startsWith("/api/agent/") ||
        pathname === "/api/traces" ||
        pathname.startsWith("/api/traces/");

      if (!isApiRoute) return false;

      if (req.method === "OPTIONS") {
        res.writeHead(204, CORS_HEADERS);
        res.end();
        return true;
      }

      if (req.method === "GET" && pathname === "/api/ops/health") {
        sendNodeJson(res, getHealthSnapshot());
        return true;
      }

      if (req.method === "GET" && pathname === "/api/ops/logs") {
        const level = url.searchParams.get("level");
        const route = url.searchParams.get("route");
        const limitParam = Number(url.searchParams.get("limit") ?? "20");
        const limit = Number.isFinite(limitParam) ? Math.min(50, Math.max(1, limitParam)) : 20;
        const filtered = logs
          .filter((item) => (!level || item.level === level) && (!route || item.route.includes(route)))
          .slice(0, limit);
        sendNodeJson(res, { total: filtered.length, logs: filtered });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/ops/fault") {
        const body = await readNodeJsonBody(req);
        const fault = body?.fault;
        const enabled = body?.enabled;
        if (
          (fault !== "error503" &&
            fault !== "slowQuery" &&
            fault !== "cacheBloat" &&
            fault !== "maintenanceMode") ||
          typeof enabled !== "boolean"
        ) {
          sendNodeJson(res, { error: "Invalid fault payload" }, 400);
          return true;
        }
        sendNodeJson(res, applyFaultToggle(fault, enabled));
        return true;
      }

      if (req.method === "POST" && pathname === "/api/ops/remediate") {
        const body = await readNodeJsonBody(req);
        const action = body?.action;
        const reason = body?.reason;
        if (
          (action !== "reset_fault" &&
            action !== "clear_cache" &&
            action !== "toggle_maintenance") ||
          typeof reason !== "string"
        ) {
          sendNodeText(res, "Invalid remediation payload", 400);
          return true;
        }
        sendNodeText(res, applyRemediation(action, reason));
        return true;
      }

      if (req.method === "GET" && pathname === "/api/ops/tool-config") {
        sendNodeJson(res, toolConfig);
        return true;
      }

      if (req.method === "POST" && pathname === "/api/ops/tool-config") {
        const body = await readNodeJsonBody(req);
        if (!body) {
          sendNodeJson(res, { error: "Invalid tool-config payload" }, 400);
          return true;
        }
        let nextNative: LabToolName[] = [...toolConfig.nativeTools];
        let nextMcp: LabToolName[] = [...toolConfig.mcpTools];

        if ("nativeTools" in body) {
          if (!Array.isArray(body.nativeTools) || !body.nativeTools.every(isLabToolName)) {
            sendNodeJson(res, { error: "Invalid nativeTools payload" }, 400);
            return true;
          }
          nextNative = Array.from(new Set(body.nativeTools));
        } else if ("enabledTools" in body) {
          if (!Array.isArray(body.enabledTools) || !body.enabledTools.every(isLabToolName)) {
            sendNodeJson(res, { error: "Invalid enabledTools payload" }, 400);
            return true;
          }
          nextNative = Array.from(new Set(body.enabledTools));
        }

        if ("mcpTools" in body) {
          if (!Array.isArray(body.mcpTools) || !body.mcpTools.every(isLabToolName)) {
            sendNodeJson(res, { error: "Invalid mcpTools payload" }, 400);
            return true;
          }
          nextMcp = Array.from(new Set(body.mcpTools));
        }

        toolConfig = { nativeTools: nextNative, mcpTools: nextMcp };
        const mcpPrefixed = nextMcp.map((n) => `mcp__lab_ops__${n}`);
        const traceMode: WireTraceMode =
          nextMcp.length > 0 && nextNative.length === 0
            ? "pi-mcp"
            : nextNative.length > 0 && nextMcp.length === 0
              ? "pi-native"
              : "pi-live";
        pushWireTrace({
          mode: traceMode,
          kind: "injection-change",
          status: "success",
          title: `动态工具配置已更新（原生 FC ${nextNative.length}/3 · MCP ${nextMcp.length}/3）`,
          toolLabel: "pi.setActiveTools",
          meta: `FC ${nextNative.length} · MCP ${nextMcp.length}`,
          activeTools: [...nextNative, ...mcpPrefixed],
          requestPayload: {
            endpoint: "POST /api/ops/tool-config",
            nativeTools: nextNative,
            mcpTools: nextMcp,
          },
          responsePayload: {
            nativeToolNames: nextNative,
            mcpToolNames: mcpPrefixed,
          },
        });
        sendNodeJson(res, toolConfig);
        return true;
      }

      if (req.method === "GET" && pathname === "/api/traces") {
        sendNodeJson(res, { traces: wireTraces });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/traces/clear") {
        clearWireTraces();
        sendNodeJson(res, { ok: true });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/traces/ingest") {
        const body = await readNodeJsonBody(req);
        if (
          !body ||
          !isWireTraceMode(body.mode) ||
          !isWireTraceKind(body.kind) ||
          typeof body.title !== "string" ||
          typeof body.toolLabel !== "string"
        ) {
          sendNodeJson(res, { error: "Invalid trace payload" }, 400);
          return true;
        }
        const status =
          body.status === "running" || body.status === "error" || body.status === "success"
            ? body.status
            : "success";
        const record = pushWireTrace({
          mode: body.mode,
          kind: body.kind,
          status,
          title: body.title,
          toolLabel: body.toolLabel,
          meta: typeof body.meta === "string" ? body.meta : undefined,
          activeTools: Array.isArray(body.activeTools)
            ? body.activeTools.filter((t): t is string => typeof t === "string")
            : undefined,
          requestPayload: body.requestPayload,
          responsePayload: body.responsePayload,
        });
        sendNodeJson(res, { ok: true, id: record.id });
        return true;
      }

      if (req.method === "GET" && pathname === "/api/traces/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          ...CORS_HEADERS,
        });
        res.flushHeaders?.();

        const sendMsg = (msg: TraceStreamMessage) => {
          try {
            res.write(`data: ${JSON.stringify(msg)}\n\n`);
          } catch {
            cleanup();
          }
        };
        const heartbeat = setInterval(() => {
          try {
            res.write(": ping\n\n");
          } catch {
            cleanup();
          }
        }, 20000);
        const cleanup = () => {
          clearInterval(heartbeat);
          traceSubscribers.delete(sendMsg);
        };
        req.on("close", cleanup);
        traceSubscribers.add(sendMsg);
        sendMsg({ type: "snapshot", traces: wireTraces });
        return true;
      }

      if (req.method === "GET" && pathname === "/api/agent/status") {
        const activeModes = Array.from(sessions.values())
          .filter((s) => s.proc !== null)
          .map((s) => s.mode);
        sendNodeJson(res, {
          available: piInfo.piPath !== null,
          piPath: piInfo.piPath,
          piVersion: piInfo.piVersion,
          runtimeLabel,
          activeModes,
        });
        return true;
      }

      if (req.method === "GET" && pathname === "/api/agent/events") {
        const mode = parseMode(url.searchParams.get("mode") ?? "pi-live");
        if (!mode) {
          sendNodeJson(res, { error: "Invalid mode" }, 400);
          return true;
        }
        const session = getSession(mode);
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          ...CORS_HEADERS,
        });
        res.flushHeaders?.();

        const pushEvent = (event: AgentSseEvent) => {
          try {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
          } catch {
            cleanup();
          }
        };
        const heartbeat = setInterval(() => {
          try {
            res.write(": ping\n\n");
          } catch {
            cleanup();
          }
        }, 20000);
        const cleanup = () => {
          clearInterval(heartbeat);
          session.subscribers.delete(pushEvent);
        };
        req.on("close", cleanup);
        session.subscribers.add(pushEvent);
        pushEvent({
          type: "status",
          mode,
          running: session.running,
          available: piInfo.piPath !== null,
          piVersion: piInfo.piVersion,
          runtimeLabel,
        });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/agent/prompt") {
        const body = await readNodeJsonBody(req);
        const mode = parseMode(body?.mode);
        const message = body?.message;
        if (!mode || typeof message !== "string" || !message.trim()) {
          sendNodeJson(res, { error: "Invalid prompt payload" }, 400);
          return true;
        }
        const session = getSession(mode);
        try {
          session.running = true;
          sendRpcCommand(session, {
            id: `prompt-${Date.now()}`,
            type: "prompt",
            message: message.trim(),
          });
          sendNodeJson(res, { ok: true });
        } catch (err) {
          session.running = false;
          const msg = err instanceof Error ? err.message : String(err);
          sendNodeJson(res, { error: msg }, 500);
        }
        return true;
      }

      if (req.method === "POST" && pathname === "/api/agent/abort") {
        const body = await readNodeJsonBody(req);
        const mode = parseMode(body?.mode);
        if (!mode) {
          sendNodeJson(res, { error: "Invalid mode" }, 400);
          return true;
        }
        const session = getSession(mode);
        if (session.proc) {
          sendRpcCommand(session, { id: `abort-${Date.now()}`, type: "abort" });
        }
        sendNodeJson(res, { ok: true });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/agent/reset") {
        const body = await readNodeJsonBody(req);
        const mode = parseMode(body?.mode);
        if (!mode) {
          sendNodeJson(res, { error: "Invalid mode" }, 400);
          return true;
        }
        const session = getSession(mode);
        session.pendingConfirms.clear();
        if (session.proc) {
          sendRpcCommand(session, { id: `reset-${Date.now()}`, type: "new_session" });
        }
        sendNodeJson(res, { ok: true });
        return true;
      }

      if (req.method === "POST" && pathname === "/api/agent/permission") {
        const body = await readNodeJsonBody(req);
        const mode = parseMode(body?.mode);
        const requestId = body?.requestId;
        const optionId = body?.optionId;
        if (!mode || typeof requestId !== "number") {
          sendNodeJson(res, { error: "Invalid permission payload" }, 400);
          return true;
        }
        const session = getSession(mode);
        const uiId = session.pendingConfirms.get(requestId);
        if (!uiId) {
          sendNodeJson(res, { error: "Pending confirmation expired or not found" }, 404);
          return true;
        }
        session.pendingConfirms.delete(requestId);
        if (optionId === null) {
          sendRpcCommand(session, { type: "extension_ui_response", id: uiId, cancelled: true });
        } else {
          sendRpcCommand(session, {
            type: "extension_ui_response",
            id: uiId,
            confirmed: optionId === "allow",
          });
        }
        pushWireTrace({
          mode: session.lastConfirmMode,
          kind: "approval-gate",
          status: optionId === "allow" ? "success" : "error",
          title: optionId === "allow" ? "人工审批已放行执行" : "人工审批已拦截 (block: true)",
          toolLabel: "extension_ui_response",
          meta: optionId === "allow" ? "confirmed=true" : "blocked",
          responsePayload: {
            type: "extension_ui_response",
            requestId,
            confirmed: optionId === "allow",
            cancelled: optionId === null,
          },
        });
        sendNodeJson(res, { ok: true });
        return true;
      }

      sendNodeJson(res, { error: "Not found" }, 404);
      return true;
    },

    shutdown() {
      for (const session of sessions.values()) {
        if (session.proc) {
          try {
            session.proc.stdin.end();
          } catch {
            // Ignore stdin end errors during exit
          }
          session.proc = null;
        }
      }
    },
  };
}
