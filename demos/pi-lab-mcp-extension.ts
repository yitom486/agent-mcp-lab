import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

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
    if (!res.ok) return [];
    const data = (await res.json()) as { readonly mcpTools?: unknown };
    if (!Array.isArray(data.mcpTools)) return [];
    return data.mcpTools
      .filter(
        (item): item is string =>
          item === "get_lab_health" || item === "query_lab_logs" || item === "run_lab_remediation",
      )
      .map((name) => `mcp__lab_ops__${name}`);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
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
}
