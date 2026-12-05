import { StringEnum } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { summarizeProviderPayload, type WireTraceRecord } from "./redact.ts";

const BASE_URL = process.env.LAB_OPS_URL ?? "http://127.0.0.1:39410";
const ALL_NATIVE_TOOLS = ["get_lab_health", "query_lab_logs", "run_lab_remediation"] as const;
const OWN_TOOL_SET = new Set<string>(ALL_NATIVE_TOOLS);

async function fetchJsonText(url: string, init?: RequestInit): Promise<{ ok: boolean; text: string }> {
  const res = await fetch(url, init);
  const text = await res.text();
  return { ok: res.ok, text };
}

async function fetchNativeTools(): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300);
  try {
    const res = await fetch(`${BASE_URL}/api/ops/tool-config`, { signal: controller.signal });
    if (!res.ok) return [...ALL_NATIVE_TOOLS];
    const data = (await res.json()) as { readonly nativeTools?: unknown };
    if (!Array.isArray(data.nativeTools)) return [...ALL_NATIVE_TOOLS];
    return data.nativeTools.filter(
      (item): item is string =>
        item === "get_lab_health" || item === "query_lab_logs" || item === "run_lab_remediation",
    );
  } catch {
    return [...ALL_NATIVE_TOOLS];
  } finally {
    clearTimeout(timer);
  }
}

function postWireTrace(record: Omit<WireTraceRecord, "id" | "timestamp">): void {
  void fetch(`${BASE_URL}/api/traces/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(record),
  }).catch(() => {});
}

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "get_lab_health",
    label: "Lab Health",
    description:
      "Read live health metrics, active faults, latency series, and memory usage from the agent-mcp-lab runtime.",
    parameters: Type.Object({}),
    async execute() {
      const result = await fetchJsonText(`${BASE_URL}/api/ops/health`);
      return {
        content: [{ type: "text", text: result.text }],
        details: { ok: result.ok },
        isError: !result.ok,
      };
    },
  });

  pi.registerTool({
    name: "query_lab_logs",
    label: "Lab Logs",
    description:
      "Filter recent runtime logs from agent-mcp-lab by log level, route prefix, and row limit.",
    parameters: Type.Object({
      level: Type.Optional(StringEnum(["info", "warn", "error"])),
      route: Type.Optional(Type.String({ description: "Route prefix filter, e.g. /api/lab/trace" })),
      limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
    }),
    async execute(_toolCallId, params) {
      const qs = new URLSearchParams();
      if (params.level) qs.set("level", params.level);
      if (params.route) qs.set("route", params.route);
      if (typeof params.limit === "number") qs.set("limit", String(params.limit));
      const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
      const result = await fetchJsonText(`${BASE_URL}/api/ops/logs${suffix}`);
      return {
        content: [{ type: "text", text: result.text }],
        details: { ok: result.ok },
        isError: !result.ok,
      };
    },
  });

  pi.registerTool({
    name: "run_lab_remediation",
    label: "Lab Remediation",
    description:
      "Execute a state-mutating remediation action on agent-mcp-lab (reset_fault, clear_cache, or toggle_maintenance).",
    parameters: Type.Object({
      action: StringEnum(["reset_fault", "clear_cache", "toggle_maintenance"]),
      reason: Type.String({ description: "Root cause observed from health/logs" }),
    }),
    async execute(_toolCallId, params) {
      const result = await fetchJsonText(`${BASE_URL}/api/ops/remediate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      return {
        content: [{ type: "text", text: result.text }],
        details: { ok: result.ok, action: params.action },
        isError: !result.ok,
      };
    },
  });

  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName !== "run_lab_remediation") return undefined;
    if (!ctx.hasUI) {
      return { block: true, reason: "Remediation blocked: no interactive approval UI" };
    }
    const inputRecord = event.input as Record<string, unknown>;
    const action = typeof inputRecord.action === "string" ? inputRecord.action : "unknown";
    const reason = typeof inputRecord.reason === "string" ? inputRecord.reason : "(no reason provided)";
    const ok = await ctx.ui.confirm(
      "确认执行教学网站恢复动作？",
      `action=${action} | reason=${reason}`,
    );
    if (!ok) {
      return { block: true, reason: "Operator denied remediation action" };
    }
    return undefined;
  });

  pi.on("before_agent_start", async () => {
    const enabledNative = await fetchNativeTools();
    const baseActive = pi.getActiveTools().filter((name) => !OWN_TOOL_SET.has(name));
    pi.setActiveTools([...baseActive, ...enabledNative]);
    return undefined;
  });

  pi.on("before_provider_request", (event) => {
    const summary = summarizeProviderPayload(event.payload);
    const rawTools = Array.isArray(summary.tools) ? summary.tools : [];
    const activeNames = rawTools
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const rec = item as Record<string, unknown>;
        return typeof rec.name === "string"
          ? rec.name
          : rec.function && typeof rec.function === "object" && typeof (rec.function as Record<string, unknown>).name === "string"
            ? ((rec.function as Record<string, unknown>).name as string)
            : null;
      })
      .filter((name): name is string => Boolean(name));

    const nativeCount = activeNames.filter((n) => OWN_TOOL_SET.has(n)).length;
    const mcpCount = activeNames.filter((n) => n.startsWith("mcp__lab_ops__")).length;
    const builtinCount = Math.max(0, activeNames.length - nativeCount - mcpCount);
    const traceMode =
      mcpCount > 0 && nativeCount === 0
        ? "pi-mcp"
        : nativeCount > 0 && mcpCount === 0
          ? "pi-native"
          : "pi-live";

    postWireTrace({
      mode: traceMode,
      kind: "provider-request",
      status: "success",
      title: `宿主拼装请求发给模型（内置 ${builtinCount} + 原生 FC ${nativeCount} + MCP ${mcpCount}）`,
      toolLabel: "before_provider_request",
      meta: `${activeNames.length} tools`,
      activeTools: activeNames,
      requestPayload: summary,
    });
    return undefined;
  });
}
