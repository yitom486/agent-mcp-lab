/* -------------------------------------------------------------------------- */
/* Module 0: Pure LLM vs Function Calling Scenarios                           */
/* -------------------------------------------------------------------------- */

export interface FlowStepTrace {
  readonly id: string;
  readonly actor: "user" | "llm" | "host" | "tool";
  readonly title: string;
  readonly caption: string;
  readonly payload: string;
  readonly isHallucination?: boolean;
}

export interface Module0Scenario {
  readonly id: string;
  readonly label: string;
  readonly userPrompt: string;
  readonly noToolAnswer: string;
  readonly noToolReason: string;
  readonly steps: readonly FlowStepTrace[];
}

export const MODULE0_SCENARIOS: readonly Module0Scenario[] = [
  {
    id: "site-503",
    label: "场景 A：排查当前教学网站 503 故障",
    userPrompt: "这个教学网站现在是不是出故障了？帮我查一下 /api/lab/trace 最近报错原因。",
    noToolAnswer:
      "网站目前运行正常，可能是您的本地浏览器缓存问题，建议按 Ctrl+F5 刷新或检查 Nginx 502 配置。",
    noToolReason:
      "模型在无网隔间里看不到你本机运行中进程的内存状态与实时日志，只能靠常见运维话术猜谜（典型幻觉）。",
    steps: [
      {
        id: "s1",
        actor: "user",
        title: "1. 用户提问 + 宿主附带工具清单",
        caption: "宿主把问题和可用工具的 JSON Schema 一起发给大模型。",
        payload: `{
  "messages": [{ "role": "user", "content": "查一下 /api/lab/trace 最近报错原因" }],
  "tools": [
    { "name": "get_lab_health", "parameters": { "type": "object", "properties": {} } },
    { "name": "query_lab_logs", "parameters": { "type": "object", "properties": { "level": { "enum": ["info","warn","error"] } } } }
  ]
}`,
      },
      {
        id: "s2",
        actor: "llm",
        title: "2. 模型产出 toolCall 意图（不执行代码）",
        caption: "模型发现自己不知道实时日志，于是停下文本生成，输出结构化调用单。",
        payload: `{
  "role": "assistant",
  "stopReason": "toolUse",
  "content": [
    { "type": "toolCall", "id": "call_01", "name": "query_lab_logs", "arguments": { "level": "error", "route": "/api/lab/trace" } }
  ]
}`,
      },
      {
        id: "s3",
        actor: "host",
        title: "3. 控制权反转：宿主校验并在本机执行",
        caption: "宿主程序校验参数合法后，查询内存日志环，拿到真实 503 故障记录。",
        payload: `// Host executes query_lab_logs({ level: "error", route: "/api/lab/trace" })
{
  "toolCallId": "call_01",
  "isError": false,
  "result": [
    { "time": "12:28:11", "status": 503, "durationMs": 18, "msg": "Fault injected: error503 activated by operator" }
  ]
}`,
      },
      {
        id: "s4",
        actor: "llm",
        title: "4. 结果回注模型，生成有据可查的最终答复",
        caption: "宿主把 ToolResultMessage 写回对话后再次请求模型，模型基于真实证据回答。",
        payload: `{
  "role": "assistant",
  "stopReason": "stop",
  "content": "已定位原因：/api/lab/trace 在 12:28:11 返回 503，日志显示人为开启了 error503 故障注入开关。建议执行 reset_fault 恢复。"
}`,
      },
    ],
  },
  {
    id: "repo-diff",
    label: "场景 B：核对本机 Git 最近改动",
    userPrompt: "昨天我在这个仓库里一共改了几个文件？分别改了哪块？",
    noToolAnswer:
      "您昨天主要更新了 src/index.ts 和 README.md，新增了用户登录模块和单元测试。",
    noToolReason: "模型无法读取你本地硬盘上的 .git 历史，纯靠猜文件名瞎编。",
    steps: [
      {
        id: "r1",
        actor: "user",
        title: "1. 发送用户提问与只读工具声明",
        caption: "宿主随请求附带 bash / read 等工具 Schema。",
        payload: `{
  "messages": [{ "role": "user", "content": "昨天我在这个仓库里一共改了几个文件？" }],
  "tools": [{ "name": "bash", "parameters": { "type": "object", "properties": { "command": { "type": "string" } }, "required": ["command"] } }]
}`,
      },
      {
        id: "r2",
        actor: "llm",
        title: "2. 模型生成只读 git 查询命令",
        caption: "模型选择 bash 工具并填入参数。",
        payload: `{
  "role": "assistant",
  "content": [{ "type": "toolCall", "id": "call_02", "name": "bash", "arguments": { "command": "git status -sb" } }]
}`,
      },
      {
        id: "r3",
        actor: "host",
        title: "3. 宿主在工作目录执行命令并回传结果",
        caption: "真实 stdout 包装进 toolResult 回注上下文。",
        payload: `{
  "role": "toolResult",
  "toolCallId": "call_02",
  "isError": false,
  "content": [{ "type": "text", "text": "## No commits yet on main\\n?? AGENTS.md\\n?? README.md\\n?? docs/mcp-course-outline.md" }]
}`,
      },
      {
        id: "r4",
        actor: "llm",
        title: "4. 模型按真实输出归纳总结",
        caption: "不再瞎编“登录模块”，准确列出仓库文件。",
        payload: `{
  "role": "assistant",
  "content": "当前仓库尚无提交记录，工作区有 3 份核心追踪文件：AGENTS.md、README.md 与 docs/mcp-course-outline.md。"
}`,
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* Module 1: pi Native Tool Modes & Provider Dialect Summary                  */
/* -------------------------------------------------------------------------- */

export type NativeToolKey = "write" | "read" | "bash";
export type ToolTestMode = "normal" | "missing-param" | "business-error" | "truncated";

export interface ToolModeSimulation {
  readonly status: "success" | "error";
  readonly inputJson: string;
  readonly rawOutputSummary: string;
  readonly modelResultText: string;
  readonly isError: boolean;
  readonly modelNextTurnHint: string;
}

export interface NativeToolFixture {
  readonly key: NativeToolKey;
  readonly label: string;
  readonly sourcePath: string;
  readonly purpose: string;
  readonly schemaJson: string;
  readonly modes: Record<ToolTestMode, ToolModeSimulation>;
}

export const NATIVE_TOOL_FIXTURES: readonly NativeToolFixture[] = [
  {
    key: "write",
    label: "write（极简有锁写入）",
    sourcePath: "../pi/packages/coding-agent/src/core/tools/write.ts",
    purpose: "新建或全量覆写文件，自带按文件路径串行化队列锁（withFileMutationQueue）与取消信号检查。",
    schemaJson: `{
  "type": "object",
  "properties": {
    "path": { "type": "string", "description": "Path to the file to write" },
    "content": { "type": "string", "description": "Content to write to the file" }
  },
  "required": ["path", "content"]
}`,
    modes: {
      normal: {
        status: "success",
        inputJson: `{\n  "path": "notes/summary.md",\n  "content": "# MCP Lab Summary\\n..."\n}`,
        rawOutputSummary: "成功创建目录并写入 128 字节（串行写锁保护）",
        modelResultText: "Successfully wrote to notes/summary.md",
        isError: false,
        modelNextTurnHint: "写入完成，模型可直接向用户汇报结果。",
      },
      "missing-param": {
        status: "error",
        inputJson: `{\n  "path": "notes/summary.md"\n  // 缺少 content 字段\n}`,
        rawOutputSummary: "在调用 execute() 前即被 TypeBox validateToolArguments 拦截",
        modelResultText: "Validation failed for tool \"write\":\n  - content: Required",
        isError: true,
        modelNextTurnHint: "模型收到 isError: true 与字段名提示后，下一轮自动补齐 content 参数重发。",
      },
      "business-error": {
        status: "error",
        inputJson: `{\n  "path": "/readonly-root/config.json",\n  "content": "{}"\n}`,
        rawOutputSummary: "ops.writeFile 抛出 EACCES，宿主捕获并转为 toolResult",
        modelResultText: "Error: EACCES permission denied writing /readonly-root/config.json",
        isError: true,
        modelNextTurnHint: "会话不会崩溃；模型改写到当前工作区相对路径重试。",
      },
      truncated: {
        status: "success",
        inputJson: `{\n  "path": "notes/large.md",\n  "content": "/* 85 KB 生成文本 */"\n}`,
        rawOutputSummary: "write 返回体极短，不把已写内容再回传给模型省 Token",
        modelResultText: "Successfully wrote to notes/large.md",
        isError: false,
        modelNextTurnHint: "只回传确认文本，避免把刚写的 85 KB 重复送进下一轮历史。",
      },
    },
  },
  {
    key: "read",
    label: "read（分段只读与截断）",
    sourcePath: "../pi/packages/coding-agent/src/core/tools/read.ts",
    purpose: "流式按行读取文件或识别图片，配合 offset/limit 与 truncateHead 防止大文件撑爆上下文。",
    schemaJson: `{
  "type": "object",
  "properties": {
    "path": { "type": "string" },
    "offset": { "type": "number", "description": "1-indexed start line" },
    "limit": { "type": "number", "description": "Max lines to read" }
  },
  "required": ["path"]
}`,
    modes: {
      normal: {
        status: "success",
        inputJson: `{\n  "path": "src/data/modules.ts",\n  "offset": 1,\n  "limit": 40\n}`,
        rawOutputSummary: "流式仅读取前 40 行（约 1.4 KB），不加载后续内容",
        modelResultText: "1: export type ModuleId = 0 | 1 | 2 | 3 | 4 | 5;\n...",
        isError: false,
        modelNextTurnHint: "上下文轻盈，如需后文模型可带 offset: 41 续读。",
      },
      "missing-param": {
        status: "error",
        inputJson: `{\n  "offset": 10\n  // 缺少 path\n}`,
        rawOutputSummary: "Schema 校验拦截",
        modelResultText: "Validation failed for tool \"read\":\n  - path: Required",
        isError: true,
        modelNextTurnHint: "模型补传 path 参数。",
      },
      "business-error": {
        status: "error",
        inputJson: `{\n  "path": "src/not-exist.ts"\n}`,
        rawOutputSummary: "fs.access 检查不可读",
        modelResultText: "ENOENT: no such file or directory: src/not-exist.ts",
        isError: true,
        modelNextTurnHint: "模型收到报错后先调 ls/find 核对真实文件名，再发起 read。",
      },
      truncated: {
        status: "success",
        inputJson: `{\n  "path": "logs/server-dump.log"\n  // 未指定 limit，文件共 85 KB / 1,800 行\n}`,
        rawOutputSummary: "原始文件 85 KB，经 truncateHead 截断保护",
        modelResultText: "[Line 1..420 shown, 50 KB cap reached]\n... Use offset=421 to continue reading.",
        isError: false,
        modelNextTurnHint: "上下文保住了上限，模型可根据提示传 offset=421 按需续读。",
      },
    },
  },
  {
    key: "bash",
    label: "bash（进程控制与双视图）",
    sourcePath: "../pi/packages/coding-agent/src/core/tools/bash.ts",
    purpose: "执行 Shell 命令并回收整棵进程树；对模型限制 50 KB，对 codemode 脚本开放 1 MiB。",
    schemaJson: `{
  "type": "object",
  "properties": {
    "command": { "type": "string" },
    "timeout": { "type": "number", "description": "Timeout in seconds" }
  },
  "required": ["command"]
}`,
    modes: {
      normal: {
        status: "success",
        inputJson: `{\n  "command": "bun run typecheck",\n  "timeout": 30\n}`,
        rawOutputSummary: "exit_code: 0, wall_time: 1.4s",
        modelResultText: "$ tsc --noEmit\n(exit code 0, 0 errors)",
        isError: false,
        modelNextTurnHint: "命令通过，模型继续下一步验证。",
      },
      "missing-param": {
        status: "error",
        inputJson: `{\n  "timeout": 10\n  // 缺少 command\n}`,
        rawOutputSummary: "Schema 校验拦截",
        modelResultText: "Validation failed for tool \"bash\":\n  - command: Required",
        isError: true,
        modelNextTurnHint: "模型补传 command 字符串。",
      },
      "business-error": {
        status: "error",
        inputJson: `{\n  "command": "bun test failing.test.ts"\n}`,
        rawOutputSummary: "exit_code: 1（进程非零退出转为 isError，codemode 脚本仍拿完整对象）",
        modelResultText: "Command exited with code 1:\nExpected 200, received 503 at trace.test.ts:14",
        isError: true,
        modelNextTurnHint: "模型看到具体报错行号后定位源码修复。",
      },
      truncated: {
        status: "success",
        inputJson: `{\n  "command": "cat huge-trace.jsonl"\n  // 产生 1.2 MB stdout\n}`,
        rawOutputSummary: "完整输出写临时文件；模型只收尾部 50 KB（codemode 脚本最高可拿 1 MiB）",
        modelResultText: "...[truncated: showing last 50 KB of 1.2 MB]...\nFull output saved to /tmp/pi-bash-91a2.log",
        isError: false,
        modelNextTurnHint: "防止一次 grep/cat 失手打爆上下文，完整文件可用 read 分段查看。",
      },
    },
  },
];

export const SCHEMA_DIALECT_NOTES: readonly {
  readonly provider: string;
  readonly fieldName: string;
  readonly quirk: string;
  readonly piFix: string;
}[] = [
  {
    provider: "OpenAI Strict Mode",
    fieldName: "parameters + strict: true",
    quirk: "禁用 $ref/oneOf/allOf；每个对象必须带 additionalProperties: false 且 required 列出全字段。",
    piFix: "makeStrictJsonSchema 自动把可选字段改写成 anyOf: [T, null] 并补全 required。",
  },
  {
    provider: "Anthropic Messages",
    fieldName: "input_schema",
    quirk: "明确拒收根节点上的 anyOf / oneOf / allOf（直接返回 HTTP 400）。",
    piFix: "convertTools 只提取白名单顶层属性组装 input_schema，剥离根节点联合关键字。",
  },
  {
    provider: "Google Gemini",
    fieldName: "parametersJsonSchema / parameters",
    quirk: "忽略 const 关键字只认 enum；旧版 OpenAPI 子集必须剥离 $schema / $defs。",
    piFix: "StringEnum 直接输出 { type: \"string\", enum }，并在发送前将 const 递归改写为单值 enum。",
  },
];

/* -------------------------------------------------------------------------- */
/* Module 3: Raw RPC vs SDK, Evolution Timeline, Transport Chaos, Config Lab  */
/* -------------------------------------------------------------------------- */

export const RAW_JSONRPC_SNIPPET = `import * as readline from "node:readline";
const rl = readline.createInterface({ input: process.stdin });

rl.on("line", async (line) => {
  const req = JSON.parse(line); // 1. 自己按行读 stdin（stdout 绝不能打普通 log）
  if (req.method === "initialize") {
    return reply(req.id, { protocolVersion: "2025-11-25", capabilities: { tools: {} } });
  }
  if (req.method === "tools/list") {
    return reply(req.id, { tools: [HEALTH_TOOL, LOGS_TOOL, REMEDIATE_TOOL] });
  }
  if (req.method === "tools/call") {
    // 2. 还要手写参数校验、isError 捕获、2026-07-28 server/discover、取消与进度...
    const result = await dispatchOpsTool(req.params.name, req.params.arguments);
    return reply(req.id, result);
  }
});
function reply(id: unknown, result: unknown) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\\n");
}`;

export const OFFICIAL_SDK_SNIPPET = `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({ name: "lab-ops", version: "1.0.0" });

// 同一套业务函数零改动注册，SDK 自动扛下握手、Schema 校验、异常封包与版本兼容
server.registerTool("get_lab_health", { description: "Read health" }, getLabHealth);
server.registerTool("query_lab_logs", { inputSchema: LogsSchema }, queryLabLogs);
server.registerTool("run_lab_remediation", { inputSchema: RemediateSchema }, runRemediation);

await server.connect(new StdioServerTransport());`;

export interface McpEvolutionMilestone {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly meta: string;
  readonly summary: string;
}

export const MCP_EVOLUTION_TIMELINE: readonly McpEvolutionMilestone[] = [
  {
    id: "2024-11-05",
    date: "2024-11-05",
    title: "初代：Stdio + 双端点 HTTP+SSE",
    meta: "强有状态长连接 · 借鉴 LSP",
    summary:
      "本地走 stdin/stdout；远端拆成 GET /sse（收推送）+ POST /messages?sessionId=（发请求），强绑定长连接与会话状态。",
  },
  {
    id: "2025-03-26",
    date: "2025-03-26",
    title: "Streamable HTTP 登场",
    meta: "淘汰双端点 SSE · 单端点 /mcp",
    summary:
      "所有请求收口到 POST /mcp：短请求直接返回普通 JSON，长耗时才按需升级成 SSE 流并支持 Last-Event-ID 断线续传。",
  },
  {
    id: "2025-11-25",
    date: "2025-11-25",
    title: "OAuth 2.1 + 进度续期完善",
    meta: "有状态生态成熟版",
    summary:
      "标准化 RFC 9728/8414/PKCE 认证、notifications/progress 重置超时、结构化 outputSchema 与资源模板。",
  },
  {
    id: "2026-07-28",
    date: "2026-07-28",
    title: "无状态修订版（Stateless）",
    meta: "跳过 initialize · server/discover",
    summary:
      "为适配 Serverless/K8s 多副本，跳过握手会话：请求头带 Mcp-Method/Mcp-Name，反向要输入改走 input_required 多轮往返。",
  },
];

export type TransportKind = "stdio" | "legacy-sse" | "streamable-http" | "stateless-2026";

export interface TransportSpec {
  readonly id: TransportKind;
  readonly label: string;
  readonly badge: string;
  readonly connections: string;
  readonly statefulLevel: string;
  readonly summary: string;
  readonly onGatewayDisconnect: { readonly ok: boolean; readonly text: string };
  readonly onTwoReplicas: { readonly ok: boolean; readonly text: string };
}

export const TRANSPORT_SPECS: readonly TransportSpec[] = [
  {
    id: "stdio",
    label: "Stdio 本地管道",
    badge: "本地默认",
    connections: "宿主 spawn 子进程（stdin / stdout）",
    statefulLevel: "随进程生命周期绑定",
    summary: "无端口、零网络配置；注意日志必须走 stderr，退出时需按进程组 (-pid) 回收。",
    onGatewayDisconnect: {
      ok: true,
      text: "纯本机管道不经过公网网关，无代理 60s 超时断开风险（桌面重启走会话恢复）。",
    },
    onTwoReplicas: {
      ok: true,
      text: "每个 Agent 会话各自拉起独立子进程或连窗口专属管道，天然隔离不串台。",
    },
  },
  {
    id: "legacy-sse",
    label: "旧版双端点 HTTP+SSE",
    badge: "已淘汰 (pi 拒收)",
    connections: "长挂 GET /sse + 分离 POST /messages?sessionId=...",
    statefulLevel: "强绑定内存会话",
    summary: "2024-11-05 初代远程传输。双端点分裂且必须保持长连接，在现代云网关下极易崩溃。",
    onGatewayDisconnect: {
      ok: false,
      text: "撞墙失败！Nginx/CDN 60s 超时掐断 GET /sse，服务端 sessionId 失效且无标准断点续传。",
    },
    onTwoReplicas: {
      ok: false,
      text: "撞墙失败！GET /sse 落在副本 A，下一笔 POST /messages 被负载均衡转给副本 B -> 直接返回 404 Session Not Found。",
    },
  },
  {
    id: "streamable-http",
    label: "Streamable HTTP",
    badge: "现代远程标准",
    connections: "统一单端点 POST /mcp（按需升级 SSE）",
    statefulLevel: "可选 Mcp-Session-Id",
    summary: "普通调用直接一问一答普通 JSON；长任务才流式升级 SSE，配合 Last-Event-ID 断线续传。",
    onGatewayDisconnect: {
      ok: true,
      text: "恢复通畅：携带 Last-Event-ID 重连即可补拉丢失事件，短请求根本不挂长连接。",
    },
    onTwoReplicas: {
      ok: true,
      text: "恢复通畅：无状态短请求任意副本都能响应；需推送时再通过会话 ID 或外置存储路由。",
    },
  },
  {
    id: "stateless-2026",
    label: "2026-07-28 无状态修订",
    badge: "Serverless 优先",
    connections: "无会话 HTTP（Mcp-Method / Mcp-Name 头 + _meta）",
    statefulLevel: "完全无状态",
    summary: "彻底跳过 initialize 握手，每次请求自带能力与协议版本，专为 Workers / Lambda 与网关设计。",
    onGatewayDisconnect: {
      ok: true,
      text: "完全无影响：没有长连接也没有内存会话可丢，下次请求直接带 _meta 重发即可。",
    },
    onTwoReplicas: {
      ok: true,
      text: "天然任意扩容：网关直接按 Mcp-Method / Mcp-Name 头路由与限流，多副本零粘性需求。",
    },
  },
];

export const MCP_CONFIG_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly json: string;
}[] = [
  {
    id: "valid",
    label: "合规配置（Env + Stdio）",
    json: `{
  "mcpServers": {
    "lab-ops": {
      "command": "bun",
      "args": ["run", "demos/mcp-lab-ops-server.ts"],
      "exposure": "direct"
    },
    "sentry": {
      "url": "https://mcp.sentry.dev/mcp",
      "headers": { "Authorization": "Bearer \${SENTRY_TOKEN}" },
      "exposure": "codemode"
    }
  }
}`,
  },
  {
    id: "legacy-sse-err",
    label: "反例：启用已淘汰 type: sse",
    json: `{
  "mcpServers": {
    "old-service": {
      "type": "sse",
      "url": "https://legacy.example.com/sse"
    }
  }
}`,
  },
  {
    id: "collision-err",
    label: "反例：命名碰撞 + 明文密钥",
    json: `{
  "mcpServers": {
    "my-db": {
      "command": "npx",
      "args": ["-y", "@acme/db-mcp"]
    },
    "my_db": {
      "url": "https://db.example.com/mcp",
      "headers": { "Authorization": "Bearer sk-live-98123secret" }
    }
  }
}`,
  },
];

export interface McpValidationIssue {
  readonly severity: "error" | "warning" | "info";
  readonly message: string;
}

export interface McpValidationResult {
  readonly issues: readonly McpValidationIssue[];
  readonly normalizedTools: readonly {
    readonly server: string;
    readonly exposedName: string;
    readonly transport: string;
  }[];
}

function fnv1aHex8(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function validateMcpConfigText(raw: string): McpValidationResult {
  const issues: McpValidationIssue[] = [];
  const normalizedTools: { server: string; exposedName: string; transport: string }[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      issues: [
        {
          severity: "error",
          message: `JSON 语法错误：${err instanceof Error ? err.message : "无法解析"}`,
        },
      ],
      normalizedTools: [],
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      issues: [{ severity: "error", message: "顶层必须是 JSON 对象" }],
      normalizedTools: [],
    };
  }

  const root = parsed as Record<string, unknown>;
  const servers = root.mcpServers;
  if (typeof servers !== "object" || servers === null || Array.isArray(servers)) {
    return {
      issues: [{ severity: "error", message: "缺少 mcpServers 对象字段" }],
      normalizedTools: [],
    };
  }

  const seenSanitized = new Map<string, string>();
  for (const [serverName, entryVal] of Object.entries(servers as Record<string, unknown>)) {
    if (typeof entryVal !== "object" || entryVal === null || Array.isArray(entryVal)) {
      issues.push({ severity: "error", message: `server "${serverName}": 配置项必须是对象` });
      continue;
    }
    const entry = entryVal as Record<string, unknown>;
    if (entry.type === "sse") {
      issues.push({
        severity: "error",
        message: `server "${serverName}": pi 明确拒绝 type: "sse"（已淘汰的双端点传输），请升级为 Streamable HTTP URL。`,
      });
    }
    if (entry.command !== undefined && entry.url !== undefined) {
      issues.push({
        severity: "error",
        message: `server "${serverName}": command (stdio) 与 url (HTTP) 不能同时设置。`,
      });
    }
    if (typeof entry.headers === "object" && entry.headers !== null) {
      for (const [hk, hv] of Object.entries(entry.headers as Record<string, unknown>)) {
        if (typeof hv === "string" && !hv.includes("${") && !hv.startsWith("!") && /(token|key|secret|bearer)/i.test(hk + hv)) {
          issues.push({
            severity: "warning",
            message: `server "${serverName}": 请求头 ${hk} 疑似明文密钥，建议改用 \${ENV_VAR} 或 !command 动态求值。`,
          });
        }
      }
    }

    const cleanServer = serverName.replace(/[^A-Za-z0-9_]/g, "_");
    const sampleTool = "query_status";
    const candidate = `mcp__${cleanServer}__${sampleTool}`;
    const existingOwner = seenSanitized.get(candidate);
    let finalName = candidate;
    if (existingOwner && existingOwner !== serverName) {
      const suffix = fnv1aHex8(`${serverName}:${sampleTool}`);
      finalName = `${candidate.slice(0, 55)}_${suffix}`;
      issues.push({
        severity: "warning",
        message: `server "${serverName}" 与 "${existingOwner}" 清洗后命名均撞为 ${candidate}，自动拼 8 位哈希后缀防碰撞：${finalName}`,
      });
    } else {
      seenSanitized.set(candidate, serverName);
    }

    normalizedTools.push({
      server: serverName,
      exposedName: finalName,
      transport: entry.command ? "stdio" : entry.type === "sse" ? "sse (rejected)" : "streamable-http",
    });
  }

  if (issues.length === 0) {
    issues.push({
      severity: "info",
      message: "校验通过：配置符合 pi-mcp 规则，无传输冲突、明文密钥或命名碰撞。",
    });
  }

  return { issues, normalizedTools };
}

export interface RpcSequenceScript {
  readonly id: string;
  readonly label: string;
  readonly steps: readonly {
    readonly from: "Agent / pi" | "Transport" | "Bridge / Pipe" | "montree / Server";
    readonly to: "Agent / pi" | "Transport" | "Bridge / Pipe" | "montree / Server";
    readonly method: string;
    readonly note: string;
    readonly json: string;
  }[];
}

export const RPC_SEQUENCE_SCRIPTS: readonly RpcSequenceScript[] = [
  {
    id: "handshake-2025",
    label: "1. 2025-11-25 标准握手与调用",
    steps: [
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "initialize",
        note: "保守协商：先发 initialize，老服务端正常应答",
        json: `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","clientInfo":{"name":"pi","version":"1.7.0"}}}`,
      },
      {
        from: "montree / Server",
        to: "Agent / pi",
        method: "result (capabilities)",
        note: "返回 tools / resources / prompts 能力声明",
        json: `{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-11-25","capabilities":{"tools":{"listChanged":true},"resources":{"listChanged":false}}}}`,
      },
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "notifications/initialized",
        note: "Notification 无 id，确认握手完成",
        json: `{"jsonrpc":"2.0","method":"notifications/initialized"}`,
      },
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "tools/call",
        note: "调用工具并可选附带 progressToken",
        json: `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"montree_get_selection","arguments":{}}}`,
      },
    ],
  },
  {
    id: "stateless-2026",
    label: "2. 2026-07-28 无状态发现",
    steps: [
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "server/discover",
        note: "无握手，直接在 _meta 携带版本与客户端信息",
        json: `{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"protocolVersion":"2026-07-28","clientInfo":{"name":"pi","version":"1.7.0"}}}}`,
      },
      {
        from: "montree / Server",
        to: "Agent / pi",
        method: "result (discover)",
        note: "一次性返回协议版本与工具目录摘要",
        json: `{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2026-07-28","tools":[{"name":"montree_read"},{"name":"montree_codemode"}]}}`,
      },
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "tools/call (+Mcp-* headers)",
        note: "HTTP 头带 Mcp-Method/Mcp-Name，网关可直接鉴权路由",
        json: `POST /mcp  Headers: Mcp-Method: tools/call, Mcp-Name: montree_read\n{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"montree_read","arguments":{"scope":"viewport"}}}`,
      },
    ],
  },
  {
    id: "is-error-trunc",
    label: "3. isError 自愈 + 20 KB 中间截断",
    steps: [
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "tools/call (bad arg)",
        note: "业务参数缺失，注意它不会抛 JSON-RPC 协议崩溃",
        json: `{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"montree_propose_mark","arguments":{"note":"高亮"}}}`,
      },
      {
        from: "montree / Server",
        to: "Agent / pi",
        method: "result (isError: true)",
        note: "走合法 result 返回 isError: true 让模型自我纠正",
        json: `{"jsonrpc":"2.0","id":7,"result":{"isError":true,"content":[{"type":"text","text":"montree_propose_mark 需要 excerpt、marks 之一，或有选区时仅传 note"}]}}`,
      },
      {
        from: "Transport",
        to: "Agent / pi",
        method: "limitMcpContent (20 KB)",
        note: "大输出按 UTF-8 字符边界做头尾各 10 KB 中间截断，完整版落临时文件",
        json: `[First 10 KB preserved] ... 42,180 chars truncated (full output: /tmp/pi-mcp-88a1.txt) ... [Last 10 KB preserved]`,
      },
    ],
  },
  {
    id: "window-recovery",
    label: "4. montree 窗口管道与断线恢复",
    steps: [
      {
        from: "Bridge / Pipe",
        to: "montree / Server",
        method: "auth handshake",
        note: "5s 内发送首行 24 字节随机令牌接入所属窗口管道",
        json: `{"token":"a9f2d8...48hex...c1"}\n<-- {"ready":true}`,
      },
      {
        from: "montree / Server",
        to: "Agent / pi",
        method: "connection broken",
        note: "长会话检测到已发现工具的管道关闭，标记需恢复",
        json: `[acp-mcp.log] mcp.client.closed server=montree authenticated=true -> trigger resume`,
      },
      {
        from: "Agent / pi",
        to: "montree / Server",
        method: "session/resume -> tools/list",
        note: "重新下发当前窗口管道并等 tools/list (最多 10s)，严禁退回无工具 session/new",
        json: `{"method":"session/resume","params":{"sessionId":"win-a-01","mcpServers":[{"name":"montree","env":[{"name":"MONTREE_MCP_PIPE","value":"\\\\.\\pipe\\montree-9f"}]}]}}`,
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* Module 4: montree 38 Tools Inventory + Context Calculator                  */
/* -------------------------------------------------------------------------- */

export type MontreeScopeFilter = "global-unisolated" | "main-flat" | "main-profiled" | "toc-scope" | "translation-scope";
export type MontreeDocProfile = "reader" | "text" | "table" | "docx" | "pptx";
export type MontreeCodeModeSetting = "read-only" | "full" | "off";

export interface MontreeToolItem {
  readonly name: string;
  readonly scope: "main" | "toc" | "translation";
  readonly approxBytes: number;
  readonly category: "top-read" | "top-ui-identity" | "codemode-read" | "profile-write" | "resource-guide" | "scoped-toc" | "scoped-translation";
  readonly profile?: MontreeDocProfile | "lifecycle";
  readonly readOnly: boolean;
}

export const MONTREE_38_TOOLS: readonly MontreeToolItem[] = [
  // Main scope: 9 reading/research tools
  { name: "montree_read", scope: "main", approxBytes: 1900, category: "top-read", readOnly: true },
  { name: "montree_get_selection", scope: "main", approxBytes: 1100, category: "top-read", readOnly: true },
  { name: "montree_capture_viewport", scope: "main", approxBytes: 1050, category: "top-read", readOnly: true },
  { name: "montree_inspect_content", scope: "main", approxBytes: 1500, category: "codemode-read", readOnly: true },
  { name: "montree_list_marks", scope: "main", approxBytes: 1200, category: "codemode-read", readOnly: true },
  { name: "montree_cross_reference", scope: "main", approxBytes: 1350, category: "codemode-read", readOnly: true },
  { name: "montree_suggest_chapters", scope: "main", approxBytes: 1250, category: "top-ui-identity", readOnly: true },
  { name: "montree_create_bookmark", scope: "main", approxBytes: 980, category: "codemode-read", readOnly: false },
  { name: "montree_propose_mark", scope: "main", approxBytes: 1750, category: "top-ui-identity", readOnly: false },
  { name: "montree_generate_diagram", scope: "main", approxBytes: 1950, category: "top-ui-identity", readOnly: true },
  // 2 remaining visual tools (3 total visual)
  { name: "montree_list_images", scope: "main", approxBytes: 1050, category: "codemode-read", readOnly: true },
  { name: "montree_browser_diagnostics", scope: "main", approxBytes: 980, category: "codemode-read", readOnly: true },
  // 21 document / guide / generative-ui tools
  { name: "montree_markdown_guide", scope: "main", approxBytes: 850, category: "resource-guide", readOnly: true },
  { name: "montree_diagram_guide", scope: "main", approxBytes: 950, category: "resource-guide", readOnly: true },
  { name: "montree_present_guide", scope: "main", approxBytes: 900, category: "resource-guide", readOnly: true },
  { name: "montree_present", scope: "main", approxBytes: 4200, category: "top-ui-identity", readOnly: true },
  { name: "montree_render_ui", scope: "main", approxBytes: 3800, category: "top-ui-identity", readOnly: true },
  { name: "montree_text_read", scope: "main", approxBytes: 1450, category: "codemode-read", readOnly: true },
  { name: "montree_text_edit", scope: "main", approxBytes: 1850, category: "profile-write", profile: "text", readOnly: false },
  { name: "montree_text_propose", scope: "main", approxBytes: 1650, category: "top-ui-identity", profile: "text", readOnly: false },
  { name: "montree_table_read", scope: "main", approxBytes: 1300, category: "codemode-read", readOnly: true },
  { name: "montree_table_edit", scope: "main", approxBytes: 1600, category: "profile-write", profile: "table", readOnly: false },
  { name: "montree_ppt_read", scope: "main", approxBytes: 1200, category: "codemode-read", readOnly: true },
  { name: "montree_ppt_edit_text", scope: "main", approxBytes: 1400, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_ppt_edit", scope: "main", approxBytes: 1700, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_ppt_delete", scope: "main", approxBytes: 1100, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_ppt_chart_edit", scope: "main", approxBytes: 1550, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_ppt_design_edit", scope: "main", approxBytes: 1500, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_ppt_animation_edit", scope: "main", approxBytes: 1450, category: "profile-write", profile: "pptx", readOnly: false },
  { name: "montree_docx_read", scope: "main", approxBytes: 1250, category: "codemode-read", readOnly: true },
  { name: "montree_docx_edit_text", scope: "main", approxBytes: 1400, category: "profile-write", profile: "docx", readOnly: false },
  { name: "montree_document_undo", scope: "main", approxBytes: 850, category: "profile-write", profile: "lifecycle", readOnly: false },
  { name: "montree_document_save", scope: "main", approxBytes: 850, category: "profile-write", profile: "lifecycle", readOnly: false },
  // TOC scope: 4 tools (2.7 KB)
  { name: "toc_list_draft", scope: "toc", approxBytes: 620, category: "scoped-toc", readOnly: true },
  { name: "toc_replace_all", scope: "toc", approxBytes: 880, category: "scoped-toc", readOnly: false },
  { name: "toc_upsert_entry", scope: "toc", approxBytes: 650, category: "scoped-toc", readOnly: false },
  { name: "toc_delete_entry", scope: "toc", approxBytes: 610, category: "scoped-toc", readOnly: false },
  // Translation scope: 1 tool (0.9 KB)
  { name: "montree_translation_emit", scope: "translation", approxBytes: 920, category: "scoped-translation", readOnly: false },
];

export const VERIFIED_PROFILE_METRICS: Record<
  MontreeDocProfile,
  Record<MontreeCodeModeSetting, { readonly count: number; readonly kb: number }>
> = {
  reader: { off: { count: 33, kb: 46.9 }, "read-only": { count: 10, kb: 20.5 }, full: { count: 9, kb: 20.4 } },
  text: { off: { count: 33, kb: 46.9 }, "read-only": { count: 14, kb: 24.3 }, full: { count: 10, kb: 21.6 } },
  table: { off: { count: 33, kb: 46.9 }, "read-only": { count: 13, kb: 23.8 }, full: { count: 9, kb: 20.4 } },
  docx: { off: { count: 33, kb: 46.9 }, "read-only": { count: 13, kb: 23.3 }, full: { count: 9, kb: 20.4 } },
  pptx: { off: { count: 33, kb: 46.9 }, "read-only": { count: 18, kb: 32.2 }, full: { count: 9, kb: 20.4 } },
};

export interface ContextStrategyCalc {
  readonly turnCategories: readonly string[];
  readonly directTokens: readonly number[];
  readonly deferredTokens: readonly number[];
  readonly skillsCliTokens: readonly number[];
  readonly codemodeTokens: readonly number[];
  readonly finalBreakdown: {
    readonly strategy: string;
    readonly schemaTokens: number;
    readonly observationTokens: number;
    readonly summaryTokens: number;
    readonly kvCacheHit: "stable" | "broken" | "partial";
    readonly permissionNote: string;
  }[];
}

export function computeContextComparison(serverCount: number, turns: number): ContextStrategyCalc {
  const toolsPerServer = 12;
  const schemaPerTool = 210; // tokens avg
  const flatSchema = serverCount * toolsPerServer * schemaPerTool;

  const turnCategories: string[] = [];
  const directTokens: number[] = [];
  const deferredTokens: number[] = [];
  const skillsCliTokens: number[] = [];
  const codemodeTokens: number[] = [];

  for (let t = 1; t <= turns; t++) {
    turnCategories.push(`第 ${t} 轮`);
    // direct: full schema + O(t) raw intermediate blobs kept in transcript
    const directObs = t * 2200;
    directTokens.push(Math.round(flatSchema + directObs));
    // deferred: small base + loaded tools grow per turn + raw observations
    deferredTokens.push(Math.round(450 + t * 840 + t * 2100));
    // skills + cli: bash schema + on-demand SKILL.md + filtered stdout
    skillsCliTokens.push(Math.round(520 + (t >= 1 ? 650 : 0) + t * 340));
    // codemode: fixed ~1,100 codemode entry + concise final summary only
    codemodeTokens.push(Math.round(1150 + t * 290));
  }

  return {
    turnCategories,
    directTokens,
    deferredTokens,
    skillsCliTokens,
    codemodeTokens,
    finalBreakdown: [
      {
        strategy: "direct（全量平铺）",
        schemaTokens: flatSchema,
        observationTokens: turns * 2200,
        summaryTokens: 320,
        kvCacheHit: "stable",
        permissionNote: "工具粒度可控，但 Schema + 原始结果爆炸",
      },
      {
        strategy: "deferred（延迟检索）",
        schemaTokens: 450 + turns * 840,
        observationTokens: turns * 2100,
        summaryTokens: 320,
        kvCacheHit: "broken",
        permissionNote: "动态修改前置 tools 数组会击穿 KV Cache",
      },
      {
        strategy: "Skills + CLI（Bash）",
        schemaTokens: 520 + 650,
        observationTokens: turns * 340,
        summaryTokens: 280,
        kvCacheHit: "stable",
        permissionNote: "极省 Token，但裸终端权限过粗、够不到桌面内存态",
      },
      {
        strategy: "Code Mode（pi/montree）",
        schemaTokens: 1150,
        observationTokens: turns * 290,
        summaryTokens: 260,
        kvCacheHit: "stable",
        permissionNote: "沙箱内过滤聚合 + 不改前置声明 + 走回单工具审批",
      },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Module 5: Four-Layer Stack, OAuth Steps, Real Trace                        */
/* -------------------------------------------------------------------------- */

export const FOUR_LAYER_STACK: readonly {
  readonly layer: string;
  readonly title: string;
  readonly example: string;
  readonly pros: string;
  readonly boundary: string;
}[] = [
  {
    layer: "L1 · 模型底层接口",
    title: "Function Calling",
    example: "OpenAI tools / Anthropic input_schema",
    pros: "模型唯一能直接看懂和触发的工具输出形式。",
    boundary: "本身不负责跨进程通信与多宿主复用。",
  },
  {
    layer: "L2 · 单宿主原生层",
    title: "宿主扩展 API",
    example: "pi.registerTool() / ExtensionAPI",
    pros: "开发最快、零序列化开销、可直接操作内存与 TUI 交互。",
    boundary: "绑定单个开放宿主，无法注入闭源商业 Agent。",
  },
  {
    layer: "L3 · 跨宿主协议层",
    title: "MCP + 命名空间 + Code Mode",
    example: "montree 3 作用域服务 / pi-mcp + pi-codemode",
    pros: "跨进程安全隔离、跨语言复用、按任务拆包并锁住中间膨胀。",
    boundary: "需要按协议管理会话、鉴权与进程回收。",
  },
  {
    layer: "L4 · 生态分发层",
    title: "官方插件市场 Plugin",
    example: "Antigravity / Claude Code / Cursor Plugin",
    pros: "一键安装：把 MCP Server + Skills + Rules + Hooks + 托管 OAuth 打包交付。",
    boundary: "插件包壳绑定平台生态（底层 MCP 与 SKILL.md 可复用）。",
  },
];

export const OAUTH_STEPS: readonly {
  readonly step: number;
  readonly title: string;
  readonly spec: string;
  readonly description: string;
  readonly trace: string;
}[] = [
  {
    step: 1,
    title: "未认证请求触发 401",
    spec: "Streamable HTTP",
    description: "远端 MCP 服务未配静态 Token，返回 401 与 WWW-Authenticate 头。",
    trace: `HTTP/1.1 401 Unauthorized\nWWW-Authenticate: Bearer resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource"`,
  },
  {
    step: 2,
    title: "受保护资源发现",
    spec: "RFC 9728",
    description: "客户端解析出授权服务器地址与所需 scope，避免硬编码登录地址。",
    trace: `GET /.well-known/oauth-protected-resource -> { "authorization_servers": ["https://auth.example.com"], "scopes_supported": ["mcp:read"] }`,
  },
  {
    step: 3,
    title: "授权服务器元数据校验",
    spec: "RFC 8414",
    description: "拉取 authorization_endpoint 与 token_endpoint，并严格校验 issuer 一致性防钓鱼。",
    trace: `ASSERT metadata.issuer === "https://auth.example.com" // 校验通过`,
  },
  {
    step: 4,
    title: "客户端身份识别",
    spec: "CIMD / DCR",
    description: "优先使用发布的 Client ID Metadata Document（如 pi.dev/oauth/client.json），不支持则动态注册。",
    trace: `client_id = "https://pi.dev/oauth/client.json" (or dynamic POST /register)`,
  },
  {
    step: 5,
    title: "PKCE + Loopback 回调",
    spec: "RFC 8252",
    description: "在 127.0.0.1 开临时回调端口拉起浏览器授权（SSH 无浏览器环境可手动粘贴回调 URL）。",
    trace: `GET http://127.0.0.1:49218/callback?code=ac_91x...&state=st_04`,
  },
  {
    step: 6,
    title: "并发 401 共享 Refresh 锁",
    spec: "pi-mcp/oauth",
    description: "多路并发请求同时遇 401 过期时，共享同一把刷新锁防止重复 refresh_token 互相作废。",
    trace: `withRefreshLock(serverUrl) -> single POST /token (grant_type=refresh_token)`,
  },
];
