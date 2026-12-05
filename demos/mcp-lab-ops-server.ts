import { redactSensitive, type WireTraceRecord } from "./redact.ts";

const BASE_URL = process.env.LAB_OPS_URL ?? "http://127.0.0.1:39410";

function emitMcpTrace(
  method: string,
  toolLabel: string,
  requestPayload: unknown,
  responsePayload: unknown,
  isError = false,
): void {
  const payload: Omit<WireTraceRecord, "id" | "timestamp"> = {
    mode: "pi-mcp",
    kind: "mcp-jsonrpc",
    status: isError ? "error" : "success",
    title: `MCP stdio JSON-RPC 2.0：${method}`,
    toolLabel,
    meta: "stdio",
    requestPayload: redactSensitive(requestPayload),
    responsePayload: redactSensitive(responsePayload),
  };
  void fetch(`${BASE_URL}/api/traces/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

interface JsonRpcRequest {
  readonly jsonrpc?: string;
  readonly id?: string | number | null;
  readonly method?: string;
  readonly params?: Record<string, unknown>;
}

interface McpToolDescriptor {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly annotations: {
    readonly readOnlyHint: boolean;
    readonly destructiveHint: boolean;
  };
}

const TOOLS: readonly McpToolDescriptor[] = [
  {
    name: "get_lab_health",
    description:
      "Read live health metrics, active faults, latency series, and memory usage from agent-mcp-lab.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "query_lab_logs",
    description:
      "Filter recent runtime logs from agent-mcp-lab by log level, route prefix, and limit.",
    inputSchema: {
      type: "object",
      properties: {
        level: {
          type: "string",
          enum: ["info", "warn", "error"],
          description: "Filter logs by severity level",
        },
        route: {
          type: "string",
          description: "Route substring or prefix filter",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Maximum log rows to return",
        },
      },
      required: [],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "run_lab_remediation",
    description:
      "Execute a state-mutating remediation action on agent-mcp-lab (reset_fault, clear_cache, or toggle_maintenance).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["reset_fault", "clear_cache", "toggle_maintenance"],
          description: "Remediation action to perform",
        },
        reason: {
          type: "string",
          description: "Root cause observed from health metrics or logs",
        },
      },
      required: ["action", "reason"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

function sendMessage(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(id: string | number | null, result: Record<string, unknown>): void {
  sendMessage({ jsonrpc: "2.0", id, result });
}

function sendError(id: string | number | null, code: number, message: string): void {
  sendMessage({ jsonrpc: "2.0", id, error: { code, message } });
}

function textResult(text: string, isError: boolean): Record<string, unknown> {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

async function callOpsTool(
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  try {
    if (name === "get_lab_health") {
      const res = await fetch(`${BASE_URL}/api/ops/health`);
      return textResult(await res.text(), !res.ok);
    }

    if (name === "query_lab_logs") {
      const level = args.level;
      if (level !== undefined && level !== "info" && level !== "warn" && level !== "error") {
        return textResult("Invalid 'level': must be 'info', 'warn', or 'error'.", true);
      }
      const route = args.route;
      if (route !== undefined && typeof route !== "string") {
        return textResult("Invalid 'route': must be a string.", true);
      }
      const limit = args.limit;
      if (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 50)) {
        return textResult("Invalid 'limit': must be an integer between 1 and 50.", true);
      }
      const qs = new URLSearchParams();
      if (typeof level === "string") qs.set("level", level);
      if (typeof route === "string" && route.trim()) qs.set("route", route.trim());
      if (typeof limit === "number") qs.set("limit", String(limit));
      const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
      const res = await fetch(`${BASE_URL}/api/ops/logs${suffix}`);
      return textResult(await res.text(), !res.ok);
    }

    if (name === "run_lab_remediation") {
      const action = args.action;
      const reason = args.reason;
      if (
        action !== "reset_fault" &&
        action !== "clear_cache" &&
        action !== "toggle_maintenance"
      ) {
        return textResult(
          "Invalid 'action': must be reset_fault, clear_cache, or toggle_maintenance.",
          true,
        );
      }
      if (typeof reason !== "string" || reason.trim().length === 0) {
        return textResult("Missing required 'reason' string.", true);
      }
      const res = await fetch(`${BASE_URL}/api/ops/remediate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      return textResult(await res.text(), !res.ok);
    }

    return textResult(`Unknown tool: ${name}`, true);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return textResult(`Failed to reach agent-mcp-lab ops server at ${BASE_URL}: ${message}`, true);
  }
}

async function handleRequest(req: JsonRpcRequest): Promise<void> {
  const method = req.method;
  const hasId = req.id !== undefined;
  const id = req.id ?? null;

  if (!method) {
    if (hasId) sendError(id, -32600, "Invalid Request: missing method");
    return;
  }

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return;
  }

  if (!hasId) {
    return;
  }

  switch (method) {
    case "initialize": {
      const requested = req.params?.protocolVersion;
      const negotiated =
        requested === "2025-11-25" || requested === "2025-03-26" || requested === "2024-11-05"
          ? requested
          : "2025-11-25";
      sendResult(id, {
        protocolVersion: negotiated,
        capabilities: { tools: {} },
        serverInfo: { name: "agent-mcp-lab-ops", version: "0.2.0" },
        instructions:
          "Use get_lab_health and query_lab_logs to inspect live telemetry before calling run_lab_remediation.",
      });
      return;
    }
    case "server/discover": {
      const result = {
        protocolVersion: "2026-07-28",
        serverInfo: { name: "agent-mcp-lab-ops", version: "0.2.0" },
        capabilities: { tools: {} },
        tools: TOOLS,
      };
      sendResult(id, result);
      emitMcpTrace(
        "server/discover",
        "2026-07-28",
        { jsonrpc: "2.0", id, method, params: req.params ?? {} },
        { jsonrpc: "2.0", id, result },
      );
      return;
    }
    case "ping": {
      sendResult(id, {});
      return;
    }
    case "tools/list": {
      const result = { tools: TOOLS };
      sendResult(id, result);
      emitMcpTrace(
        "tools/list",
        "mcp_discovery",
        { jsonrpc: "2.0", id, method, params: req.params ?? {} },
        { jsonrpc: "2.0", id, result },
      );
      return;
    }
    case "tools/call": {
      const toolName = req.params?.name;
      if (typeof toolName !== "string" || !toolName) {
        sendError(id, -32602, "Invalid params: missing tool name");
        return;
      }
      const rawArgs = req.params?.arguments;
      const args =
        rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
          ? (rawArgs as Record<string, unknown>)
          : {};
      const result = await callOpsTool(toolName, args);
      sendResult(id, result);
      emitMcpTrace(
        `tools/call (${toolName})`,
        `mcp__lab_ops__${toolName}`,
        { jsonrpc: "2.0", id, method, params: { name: toolName, arguments: args } },
        { jsonrpc: "2.0", id, result },
        Boolean(result.isError),
      );
      return;
    }
    default: {
      sendError(id, -32601, `Method not found: ${method}`);
    }
  }
}

const decoder = new TextDecoder();
let buffer = "";

process.stdin.on("data", (chunk: Buffer | Uint8Array | string) => {
  const text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
  buffer += text;
  while (true) {
    const idx = buffer.indexOf("\n");
    if (idx === -1) break;
    const line = buffer.slice(0, idx).replace(/\r$/, "");
    buffer = buffer.slice(idx + 1);
    if (!line.trim()) continue;
    let parsed: JsonRpcRequest;
    try {
      parsed = JSON.parse(line) as JsonRpcRequest;
    } catch {
      sendError(null, -32700, "Parse error");
      continue;
    }
    void handleRequest(parsed).catch((err) => {
      process.stderr.write(`[mcp-lab-ops] unexpected error: ${String(err)}\n`);
      if (parsed.id !== undefined) {
        sendError(parsed.id ?? null, -32603, "Internal error");
      }
    });
  }
});

process.stdin.on("end", () => {
  const remaining = buffer.trim();
  if (remaining) {
    try {
      const parsed = JSON.parse(remaining) as JsonRpcRequest;
      void handleRequest(parsed).finally(() => process.exit(0));
      return;
    } catch {
      sendError(null, -32700, "Parse error");
    }
  }
  process.exit(0);
});

process.stdin.resume();
