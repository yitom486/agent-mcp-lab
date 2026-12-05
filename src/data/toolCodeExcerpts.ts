import type { CodeExcerpt } from "@/data/modules";

export const NATIVE_DYNAMIC_EXCERPT: CodeExcerpt = {
  id: "real-native-dynamic",
  title: "模式 A（原生 Function Calling）：pi.registerTool + 动态开关 + 审批门禁",
  filename: "demos/pi-lab-ops-extension.ts",
  sourceRef: "demos/pi-lab-ops-extension.ts#L84-L162",
  language: "typescript",
  code: `pi.registerTool({
  name: "run_lab_remediation",
  label: "Lab Remediation",
  description: "Execute a state-mutating remediation action on agent-mcp-lab.",
  parameters: Type.Object({
    action: StringEnum(["reset_fault", "clear_cache", "toggle_maintenance"]),
    reason: Type.String({ description: "Root cause observed from health/logs" }),
  }),
  async execute(_toolCallId, params) {
    const res = await fetchJsonText(\`\${BASE_URL}/api/ops/remediate\`, { method: "POST", body: JSON.stringify(params) });
    return { content: [{ type: "text", text: res.text }], isError: !res.ok };
  },
});

pi.on("before_agent_start", async () => {
  const custom = await fetchEnabledTools();
  const base = pi.getActiveTools().filter((n) => !OWN_TOOL_SET.has(n));
  pi.setActiveTools([...base, ...custom]); // 保留 pi 内置工具，仅开关自定义工具
});

pi.on("tool_call", async (event, ctx) => {
  if (event.toolName !== "run_lab_remediation") return undefined;
  const ok = await ctx.ui.confirm("确认执行教学网站恢复动作？", JSON.stringify(event.input));
  if (!ok) return { block: true, reason: "Operator denied remediation action" };
});`,
  callouts: [
    {
      id: "native-register",
      label: "1. 进程内原生注册",
      explanation: "用 TypeBox 定义强约束 Schema，execute() 在 pi 进程内部直接执行，不经过 JSON-RPC 子进程序列化。",
      highlightLines: [1, 2, 5, 6, 7, 8],
    },
    {
      id: "native-dynamic",
      label: "2. before_agent_start 动态开关",
      explanation: "先用 pi.getActiveTools() 保留 read/bash/edit/write 内置工具，再按按钮状态热插拔我们的 3 个自定义工具。",
      highlightLines: [15, 16, 17, 18, 19],
    },
    {
      id: "native-gate",
      label: "3. 写前统一审批拦截",
      explanation: "拦截 run_lab_remediation 调用并通过 ctx.ui.confirm 转发到网页审批卡；拒绝则返回 block 阻止落盘。",
      highlightLines: [21, 22, 23, 24],
    },
  ],
};

export const MCP_SERVER_EXCERPT: CodeExcerpt = {
  id: "real-mcp-server",
  title: "模式 B（MCP 服务端）：零依赖 stdio JSON-RPC 2.0 请求分发",
  filename: "demos/mcp-lab-ops-server.ts",
  sourceRef: "demos/mcp-lab-ops-server.ts#L195-L265",
  language: "typescript",
  code: `switch (method) {
  case "initialize":
    return sendResult(id, { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo });
  case "server/discover": // 2026-07-28 无状态发现
    return sendResult(id, { protocolVersion: "2026-07-28", tools: TOOLS });
  case "tools/list":
    return sendResult(id, { tools: TOOLS });
  case "tools/call": {
    const toolName = req.params?.name as string;
    const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
    const result = await callOpsTool(toolName, args);
    return sendResult(id, result); // { content: [{ type: "text", text }], isError }
  }
  default:
    return sendError(id, -32601, \`Method not found: \${method}\`);
}`,
  callouts: [
    {
      id: "mcp-discover",
      label: "1. 双版本能力发现",
      explanation: "兼容 2025-11-25 initialize 握手与 2026-07-28 server/discover 无状态探测，任何兼容 Agent 都可直接挂接。",
      highlightLines: [2, 3, 4, 5, 6, 7],
    },
    {
      id: "mcp-call",
      label: "2. tools/call 跨进程隔离执行",
      explanation: "工具跑在独立 Bun 子进程里，结果包装成标准 CallToolResult（含 isError 自愈标志）按换行 JSONL 返回宿主。",
      highlightLines: [8, 9, 10, 11, 12],
    },
  ],
};

export const MCP_HOST_EXCERPT: CodeExcerpt = {
  id: "real-mcp-host",
  title: "模式 B（pi 宿主侧）：动态挂载 MCP Server + 命名空间 + 同款门禁",
  filename: "demos/pi-lab-mcp-extension.ts",
  sourceRef: "demos/pi-lab-mcp-extension.ts#L38-L82",
  language: "typescript",
  code: `pi.registerMcpServer("lab_ops", {
  command: bunBin,
  args: ["run", mcpServerPath],
  exposure: "direct",
  description: "Live ops telemetry and remediation tools for agent-mcp-lab",
});

pi.on("before_agent_start", async () => {
  const enabledMcp = await fetchEnabledMcpTools();
  const base = pi.getActiveTools().filter((n) => !OWN_MCP_SET.has(n));
  pi.setActiveTools([...base, ...enabledMcp]);
});

pi.on("tool_call", async (event, ctx) => {
  if (event.toolName !== "mcp__lab_ops__run_lab_remediation") return undefined;
  const ok = await ctx.ui.confirm("确认执行 MCP 恢复动作？", JSON.stringify(event.input));
  if (!ok) return { block: true, reason: "Operator denied MCP remediation action" };
});`,
  callouts: [
    {
      id: "mcp-register",
      label: "1. 拉起独立 MCP 子进程",
      explanation: "宿主负责派生 bun run demos/mcp-lab-ops-server.ts，并通过命名空间自动给工具加上 mcp__lab_ops__ 前缀。",
      highlightLines: [1, 2, 3, 4, 5, 6],
    },
    {
      id: "mcp-dynamic-and-gate",
      label: "2. 同样支持动态启停与审批拦截",
      explanation: "保留 pi 内置工具的同时仅动态启停 mcp__lab_ops__* 自定义工具，并用同一套 tool_call 钩子强制审批。",
      highlightLines: [8, 9, 10, 11, 14, 15, 16, 17],
    },
  ],
};
