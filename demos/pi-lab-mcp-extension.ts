import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { summarizeProviderPayload, type WireTraceRecord } from "./redact.ts";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const mcpServerPath = path.join(currentDir, "mcp-lab-ops-server.ts");
const bunBin = process.env.LAB_BUN_BIN ?? "bun";
const BASE_URL = process.env.LAB_OPS_URL ?? "http://127.0.0.1:39410";
const ALL_TOOL_IDS = ["get_lab_health", "query_lab_logs", "run_lab_remediation"] as const;
const OWN_MCP_SET = new Set<string>(ALL_TOOL_IDS.map((n) => `mcp__lab_ops__${n}`));

async function fetchEnabledMcpTools(): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300);
  try {
    const res = await fetch(`${BASE_URL}/api/ops/tool-config`, { signal: controller.signal });
    if (!res.ok) return ALL_TOOL_IDS.map((n) => `mcp__lab_ops__${n}`);
    const data = (await res.json()) as { readonly enabledTools?: unknown };
    if (!Array.isArray(data.enabledTools)) return ALL_TOOL_IDS.map((n) => `mcp__lab_ops__${n}`);
    return data.enabledTools
      .filter(
        (item): item is string =>
          item === "get_lab_health" || item === "query_lab_logs" || item === "run_lab_remediation",
      )
      .map((name) => `mcp__lab_ops__${name}`);
  } catch {
    return ALL_TOOL_IDS.map((n) => `mcp__lab_ops__${n}`);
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
  pi.registerMcpServer("lab_ops", {
    command: bunBin,
    args: ["run", mcpServerPath],
    env: {
      LAB_OPS_URL: process.env.LAB_OPS_URL ?? "http://127.0.0.1:39410",
    },
    exposure: "direct",
    description: "Live ops telemetry and remediation tools for agent-mcp-lab",
  });

  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName !== "mcp__lab_ops__run_lab_remediation") return undefined;
    if (!ctx.hasUI) {
      return { block: true, reason: "MCP remediation blocked: no interactive approval UI" };
    }
    const inputRecord = event.input as Record<string, unknown>;
    const action = typeof inputRecord.action === "string" ? inputRecord.action : "unknown";
    const reason = typeof inputRecord.reason === "string" ? inputRecord.reason : "(no reason provided)";
    const ok = await ctx.ui.confirm(
      "确认执行 MCP 恢复动作？",
      `tool=mcp__lab_ops__run_lab_remediation | action=${action} | reason=${reason}`,
    );
    if (!ok) {
      return { block: true, reason: "Operator denied MCP remediation action" };
    }
    return undefined;
  });

  pi.on("before_agent_start", async () => {
    const enabledMcp = await fetchEnabledMcpTools();
    const baseActive = pi.getActiveTools().filter((name) => !OWN_MCP_SET.has(name));
    pi.setActiveTools([...baseActive, ...enabledMcp]);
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

    postWireTrace({
      mode: "pi-mcp",
      kind: "provider-request",
      status: "success",
      title: `宿主拼装请求发送给模型（声明 ${activeNames.length} 个 MCP 工具）`,
      toolLabel: "before_provider_request",
      meta: `${activeNames.length} tools`,
      activeTools: activeNames,
      requestPayload: summary,
    });
    return undefined;
  });
}
