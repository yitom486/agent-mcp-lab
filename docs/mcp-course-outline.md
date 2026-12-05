# Agent 工具调用、Function Calling 与 MCP 实战：90–120 分钟双案例技术分享大纲

目标：以两个互补的真实开源工程作为双案例——**`pi`（原生工具扩展 / MCP Client / Codemode 沙箱引擎）** 与 **`montree`（MCP 2.0 Server / 真实桌面产品 / `@earendil-works/pi-codemode` 消费方）**，并用「AI 运维当前教学网站（`agent-mcp-lab`）」作为贯穿上下半场的“一鱼两吃”现场实操主线，打通「为什么需要工具 -> Function Calling 最小闭环与工具工程法则 -> 手搓裸 JSON-RPC 到 MCP SDK -> MCP 演进与双端实践 -> 命名空间、任务作用域隔离与 Code Mode 治理 -> 四层能力栈与双层安全边界」的完整认知链路。

说明：**Agent Loop 运行时细节**（双层循环、Steering/Follow-up 队列、上下文压缩 Compaction、流式事件与分支会话树）以及**沙箱深度对比**（QuickJS-WASI vs Docker / Micro-VM）均留作后续独立专题，本场只保留工具调用所需的最小心智模型，不展开底层状态机代码。

## 课程结构与时间分配

节奏不卡死，整体按 **90–120 分钟（约两小时）** 弹性展开，视现场 Live Demo 深入程度与 Q&A 互动自由伸缩。以下按 120 分钟宽松节奏作为参考基线：

- **基础、工具工程与原生注入（~42%，50 min）**：先讲清大模型为什么需要工具与 Function Calling 本质，精读 `pi` 原生内置工具源码提炼工程设计法则，并亲手打造本地 AI 运维工具直接原生注入 `pi`。
- **MCP 演进、JSON-RPC 与双端工程（~27%，32 min）**：在切入 MCP 时补充 JSON-RPC 2.0 前置知识，现场对照「30 行手搓裸 JSON-RPC -> 官方 MCP SDK 声明式封装」，串讲传输与协议演进（Stdio / 旧 HTTP+SSE 为何淘汰 / Streamable HTTP / `2026-07-28` 无状态修订），并剖析命名空间、任务作用域隔离与 `pi`/`montree` 双端工程细节。
- **上下文优化、安全边界与衍生专题预告（~31%，38 min）**：串联「MCP 平铺争议 -> `Skills + CLI` 反叛与局限 -> 命名空间/任务隔离/分层目录/Code Mode 拯救 MCP」，用 `montree` 实测 38 工具跨 3 作用域（主聊天 33 项 46.9 KB 压至 10 项 20.5 KB）与 `pi` 五大压缩机制讲透上下文治理，最后收束四层能力栈、安全防线与双端实测。

## 双案例分工总览

| 角色 | 代表项目 | 核心解决的问题 | 关键源码锚点 |
| --- | --- | --- | --- |
| **原生工具与 Client 侧** | `../pi` | 原生内置工具设计、`ExtensionAPI`（`pi.registerTool`）原生注入、多传输 MCP Client、协议兼容降级、命名空间与名称/输出/OAuth 治理、`exposure` 与 `codemode` 引擎 | `packages/coding-agent/src/core/tools/`、`packages/coding-agent/examples/extensions/`、`packages/mcp/`、`packages/codemode/` |
| **MCP 2.0 Server / 应用侧** | `../montree` | Electron 多窗口 stdio 桥接与管道令牌鉴权、按任务作用域隔离 MCP 工具包（`montree` / `montree-toc` / `translation`）、MCP 2.0 工具/资源/提示词分层、`montree_codemode` 落地与演进 | `docs/mcp/`、`apps/desktop/electron/services/acp/mcp/` |
| **一鱼两吃现场 Demo** | `agent-mcp-lab`（`demos/`） | 本地教学网站自身运行态观测与可控故障开关；上半场通过 `pi.registerTool()` 原生注入 `pi`，下半场先后以 30 行裸 JSON-RPC 与官方 MCP SDK 封装为 stdio MCP Server 同时接入 `pi` 与 Antigravity / Codex | `demos/`（及教学网站内置实时运维面板） |

## 主讲节奏总览（参考基线 120 分钟，90–120 分钟弹性）

| 时段 | 模块 | 时长 | 核心目标 |
| --- | --- | --- | --- |
| 00-12 min | 模块 0：背景、为什么需要工具与 Function Calling 本质 | 12 分钟 | 拆清 LLM 能力边界、「结构化输出 + 控制权反转」本质与最小闭环 |
| 12-30 min | 模块 1：`pi` 原生内置工具剖析与工具工程设计法则 | 18 分钟 | 从 `write` / `read` / `bash` 提炼 Schema（含跨模型方言边界）、截断与 `isError` 自愈法则 |
| 30-50 min | 模块 2：手搓本地 AI 运维工具并原生注入 `pi`（Meta Demo） | 20 分钟 | 围绕教学网站实时运行态手搓 3 个运维工具并原生注入 `pi`，实现大屏故障自愈 |
| 50-82 min | 模块 3：MCP 演进史、JSON-RPC、命名空间与双端实战 | 32 分钟 | 30 行手搓 JSON-RPC 到 MCP SDK；三代传输/协议演进；命名空间与 `pi`/`montree` 实战 |
| 82-105 min | 模块 4：上下文膨胀争议、任务隔离与 Code Mode 深度剖析 | 23 分钟 | `Skills + CLI` vs `Code Mode`；`montree` 38 工具/3 作用域实战与 `pi` 五大压缩机制 |
| 105-120 min | 模块 5：四层能力栈、安全边界与衍生专题预告（含 Q&A） | 15 分钟 | 厘清 Function Calling / 原生注入 / MCP / Plugin 边界、OAuth 2.1 与双层门禁、实测收尾 |

---

## 模块 0：背景、为什么需要工具与 Function Calling 本质（00-12 min，12 分钟）

### 讲透的核心问题
打破“模型自己在执行代码或调接口”的误解。讲清大模型为什么必须借助工具，以及一次 Function Calling 最小闭环里模型与宿主到底各自干了什么（Agent 循环队列与运行时内部状态机留作衍生专题，此处只建立最小心智模型）。

### 核心拆解（问题 -> 实例 -> 机制 -> 取舍）
1. **为什么大模型需要工具调用（四个硬边界）**：
   - **知识冻结**：参数只反映训练截止前的分布，不知道此刻本机内存、日志或业务系统里发生了什么。
   - **无外部副作用**：语言模型只能生成 token，无法直接读磁盘、写文件、重启服务或执行变更。
   - **精确检索与计算弱**：面对长日志统计、精确过滤与数值聚合容易产生幻觉。
   - **私有上下文不可见**：本地运行态指标、未公开代码库与桌面窗口状态不在预训练语料中。
2. **工具调用的本质**：
   - 模型**永远不执行任何代码**。
   - 本质是两步控制权移交：**受约束的结构化输出（`toolCall`: 函数名 + JSON 参数） + 控制权反转（交给宿主程序校验并执行，再将 `toolResult` 回注下一轮上下文）**。
3. **Function Calling 最小闭环**：
   - 声明工具（`name` / `description` / JSON Schema）-> 模型选择工具并填写 JSON 参数 -> 宿主程序执行函数 -> 结构化或文本结果回流模型形成最终答复。

### 视觉交互元素
- **动态流向对比图（自定义 SVG + `motion/react`）**：一键切换「纯大模型硬答（直接暴露幻觉节点）」vs「Function Calling 闭环（数据包沿 `User -> LLM -> Host Tool -> LLM` 发光流转，点击任意节点查看该步真实 JSON 载荷）」。

---

## 模块 1：`pi` 原生内置工具剖析与工具工程设计法则（12-30 min，18 分钟）

### 讲透的核心问题
同样是写一个函数给模型调用，生产级工具和“玩具脚本”的区别在哪里？从 `pi` 最精炼的内置编码工具源码中提炼可复用的工具设计准则（不深挖底层队列与流式内部状态）。

### 核心拆解
1. **精读 `../pi/packages/coding-agent/src/core/tools/` 三个代表范本**：
   - **`write.ts`（96 行极简范本）**：用 `Type.Object` 声明强类型 Schema；通过 `promptSnippet` / `promptGuidelines` 向系统提示词贡献使用约束；用 `constrainedSampling` 引导结构化输出；具备按路径并发串行化与取消信号防护。
   - **`read.ts`（只读边界与上下文保护）**：避免一次性读爆上下文，提供 `offset` / `limit` 分段参数与 `truncateHead` 输出上限保护；同时支持文本、图片多模态以及面向脚本调用的 `readOutputSchema`。
   - **`bash.ts`（有副作用工具的边界控制）**：显式 `timeout` 参数、执行异常统一反馈、以及 `operations` 依赖注入设计（同一套工具定义可无缝切到本地或远端 SSH 执行）；区分模型可见截断视图与脚本可见完整输出。
2. **工具工程设计四条法则**：
   - **避免与 `read` / `grep` 职能重叠**：不要手搓“读取静态 Markdown 文件”的工具；真正有价值的工具必须操作实时运行态（内存、进程、窗口状态）或提供明确的语义与校验边界。
   - **Schema 收敛明确（兼顾各家方言差异）**：用枚举、有限过滤参数和清晰字段描述降低模型选错参数概率。顺带点明：OpenAI、Anthropic 与 Gemini 实际吃的 JSON Schema 子集并不完全一致（如 `const` vs `enum`、根节点是否允许 `anyOf`、Strict 模式下 `additionalProperties: false` 与全量 `required`），`pi` 提供 `StringEnum` 等克制写法，并由宿主底层适配层替工具作者兜底转译。
   - **业务失败走 `isError: true` 自愈**：参数合法但查询/校验未命中时，把可理解的错误信息返回给模型自我纠偏，而不是直接中断会话。
   - **单次输出设上限、长结果可续读**：防止一次查询打满上下文。

### 视觉交互元素
- **交互式原生工具解剖器 + 入参/报错试验器**：切换 `write` / `read` / `bash`，高亮联动 TypeBox Schema 与对应 JSON 入参；支持一键切换「正常执行 / 缺参校验失败（`isError: true`） / 超大输出触发截断」三种模式，实时预览工具返回值与模型收到的文本差异。

---

## 模块 2：手搓本地 AI 运维工具并原生注入 `pi`（Meta Demo）（30-50 min，20 分钟）

### 讲透的核心问题
避开脱离实际的“查天气”和与 `read` 冲突的“查静态文档”，设计一个 100% 本地可运行、模型靠猜必错、且能直接在讲台大屏看到“红变绿”闭环的 Function Calling 实战案例。

### 核心拆解
1. **案例设计：AI 运维当前教学网站（`agent-mcp-lab`）**
   - 教学网站可选连接本地 Bun 观测接口，暴露当前教学服务本身的真实进程指标（RSS/Heap、运行时长、路由计数、延迟与错误日志）以及网页端可控故障开关（慢查询延迟 +1500ms、`/api/lab/trace` 503 熔断、内存缓存膨胀）。
   - 与 `read` 零冲突：这些状态存在于运行中进程内存与控制面，磁盘上没有任何文件可 `read`。
2. **手搓 3 个职责分明的本地运维工具**：
   - `get_lab_health`（只读快照）：返回进程健康度、延迟分位、当前激活故障与告警列表。
   - `query_lab_logs`（带约束的结构化查询）：参数为 `level`（`info | warn | error`）、`route`、`limit`（上限保护），用来演练 Schema 枚举约束、大结果截断与错误自愈。
   - `run_lab_remediation`（带副作用的恢复操作）：参数为 `action`（`reset_fault | clear_cache | toggle_maintenance`）与 `reason`，配合 `beforeToolCall` 人工确认拦截与禁用自动重试。
3. **原生注入 `pi` vs Codex / Antigravity 宿主边界**：
   - **Codex / Antigravity**：不开放进程内 `registerTool` API，扩展自定义工具只能通过 MCP Server（或间接调 shell）。
   - **`pi` 原生注入**：通过单文件 Extension `export default function (pi: ExtensionAPI) { pi.registerTool(...); }`（对照 `hello.ts`、`dynamic-tools.ts`、`permission-gate.ts`、`todo.ts`），用 `pi -e ./ops-tool.ts` 直接启动注入，或放在 `.pi/extensions/` 下支持 `/reload` 热重载；配合 `pi.on("tool_call", ...)` 现场拦截危险恢复动作。SDK 脚本对照 `05-tools.ts` / `06-extensions.ts`。
4. **现场闭环与关键转折**：
   - 网页注入 503 故障（仪表盘变红）-> `pi` 自动多轮调用 `get_lab_health` -> `query_lab_logs` 定位根因 -> `run_lab_remediation` 弹窗审批批准 -> 教学网站大屏当场由红变绿。
   - **转折抛出**：在单一开放宿主内原生 `pi.registerTool()` 确实最快最简单，但它强绑定了 `pi` 进程内 API；如果想把这套工具隔离运行并零重写交给 Codex、Antigravity 或 Claude Desktop，怎么办？——切入 MCP。

### 视觉交互元素
- **站内实时运维监控与故障注入实验台**：实时显示延迟/内存/错误率卡片、滚动日志流与一键故障注入开关（含红绿告警动效与工具调用轨迹条）；连本地 Bun 服务时走 `@tanstack/react-query` 轮询与 `useMutation`，离线浏览时无缝降级为 `zustand` 前端模拟态。

---

## 模块 3：MCP 演进史、JSON-RPC、命名空间与双端实战（50-82 min，32 分钟）

### 讲透的核心问题
搞清「模型 SDK 适配各家 Schema 方言」与「MCP 解耦外部工具与 Agent 宿主」的职责边界；用 30 行手搓裸 JSON-RPC 彻底祛魅，再看官方 MCP SDK 如何惊艳降维；讲透传输与协议演进、MCP 极易被低估的**命名空间与任务作用域隔离**实践，以及 `pi`/`montree` 双端的真实工程细节。

### 核心拆解
1. **前置知识：为什么在 MCP 这里才讲 JSON-RPC 2.0 + 手搓祛魅（6 min）**
   - **划清两层解耦边界**：模型 SDK（如 `pi-ai`）负责解耦「宿主 <-> 各家大模型」（抹平各家 JSON Schema 方言与消息格式）；商业/闭源 Agent 只收 MCP，因为 MCP 解耦的是「外部工具 <-> 各家 Agent 宿主」（跨进程安全隔离、跨语言复用、统一 `inputSchema` 契约）。
   - **JSON-RPC 2.0 极简内核**：Function Calling 不走 JSON-RPC；工具移出进程后才需要一套**传输无关**的消息信封（`Request` / `Response` / `Notification` / Server 反向调用 Client），以及「Transport 成帧」与「Client 请求 ID 配对」解耦、协议错误 vs 业务报错 `isError: true`。
   - **30–40 行手搓裸 JSON-RPC -> 官方 MCP SDK 惊艳对照**：先用 `readline` 读 `stdin` 手工 `switch (method)` 回写 `stdout` 跑通 `initialize` / `tools/list` / `tools/call`（瞬间祛魅），再指出真实生产要面对两代握手、Schema 校验、进度、取消与 SSE 升级的样板地狱，最后切到 `@modelcontextprotocol/server` 十几行完成同一套 AI 运维工具的封装并同时连上 `pi` 与 Antigravity / Codex。
2. **MCP 协议与传输演进史（核心故事线，8 min）**：
   - **三代传输对比与旧版 `HTTP+SSE` 淘汰原因**：
     - **`Stdio`**：本地子进程 `stdin/stdout` 通信，无端口、随宿主生灭，适合本地工具与桌面应用桥接。
     - **旧版双端点 `HTTP+SSE`（`2024-11-05`）为何被淘汰**：客户端必须长期挂着一条 `GET /sse` 收下行，再往 `POST /messages?sessionId=...` 发上行——① 双端点分裂且强制长连接；② 彻底劝退 Serverless（Workers/Lambda）并强迫多副本部署维护粘性会话；③ 网络/代理超时断线即丢失上下文；④ 网关与链路追踪难以关联一次完整 RPC。
     - **`Streamable HTTP`（单端点 `/mcp`）**：所有消息统一发往单端点 `POST /mcp`——短平快请求直接返回普通 HTTP JSON，只有长耗时或需要推送时才按需将响应升级为 SSE 流，配合 `Last-Event-ID` 断线续传（解释为何 `pi` 明确拒绝配置 `type: "sse"`）。
   - **从「强有状态」演进到「无状态优先」**：
     - **`2024-11-05`**：借鉴 LSP 长连接心智，强依赖 `initialize` 握手与持久会话。
     - **`2025-03-26` ~ `2025-11-25`**：废除双端点 SSE，改为单端点 Streamable HTTP + 可选 `Mcp-Session-Id`。
     - **`2026-07-28`（无状态修订版）**：跳过 `initialize` 握手，每次请求在 `_meta` 携带协议版本与能力；用 `server/discover` 替代握手发现；HTTP 携带 `Mcp-Method` / `Mcp-Name` / `Mcp-Param-*` 头方便网关路由与鉴权；服务端反向要输入改走 `resultType: "input_required"` 多轮无状态往返，推送改用 `subscriptions/listen`。
     - **架构张力对照**：云端 MCP 为适配 Serverless 拼命**去状态化**；而 `montree` 这类桌面产品窗口天然有状态，反而在应用层通过管道绑定和恢复逻辑把状态牢牢守住。
3. **极易被低估的 MCP 2.0 核心实践：命名空间与任务作用域隔离（6 min）**：
   - **Client 侧命名空间隔离（`pi`）**：`createMcpToolName` 统一格式化为 `mcp__<server>__<tool>`（清洗为 `[A-Za-z0-9_]`、超 64 字符或 `a-b`/`a_b` 碰撞拼接 8 位 SHA-256 哈希），并用 `mcpNamespace(server)`、`describeNamespace()`、`searchTools(query, { namespace })` 与 `--tools read,codemode,'mcp__<ns>__*'` 按需划定当前任务的命名空间边界。
   - **Server/Host 侧按 AI 任务界面隔离工具包（`montree`）**：绝不把全产品几十个工具塞进一个全局大池子共享——不同 AI 功能（主聊天伴读与编辑 `montree` vs 扫描版 PDF 目录制作 `montree-toc` vs AI 划词翻译 `translation`）分别在服务端创建独立作用域的 MCP 端点与工具包，彼此双向不可见，天然把噪声、误调用风险和上下文成本砍在源头。这也是后续新增扫描、OCR 等独立 AI 功能时的关键架构准则。
4. **双端工程细节对照（`pi` Client vs `montree` Server，12 min）**：
   - **`pi` Client 侧治理**：两级配置（`~/.pi/agent/mcp.json` 与 `.pi/mcp.json`）+ project trust + `${ENV_VAR}` / `!command`；`initialize` 失败后再探测 `server/discover`；`stdout` 纯净红线与 POSIX 进程组清理（`-pid` / `taskkill /T /F`）；`normalizeMcpInputSchema` 与 20 KB UTF-8 中间截断。
   - **`montree` Server 侧多窗口桥接**：为何放弃全局 HTTP 端口而选 `mcp-stdio.js` -> 窗口专属 Named Pipe / Unix Socket + 5 秒令牌鉴权 + `WSLENV` 跨环境透传；连接健康三态与断线 `resume -> load` 恢复（严禁退回无工具 `session/new`）；`stdio-server.ts` 双版本握手兼容与隐私日志 `acp-mcp.log`。

### 视觉交互元素
- **交互式 MCP 演进时间轴 & 传输动画拓扑图**：切换 `Stdio` / `旧 HTTP+SSE（高亮双端点断连与多副本 404 撞墙动画）` / `Streamable HTTP` / `2026-07-28 无状态`，直观对比连接数、有状态包袱与断线行为。
- **双标签接入实验室**：Tab A 为 `pi` `mcp.json` 实时规则校验器（检测 `command`/`url` 冲突、`sse` 禁用、`-` 与 `_` 命名碰撞、明文密钥警告）；Tab B 为 `montree` 多窗口管道、任务作用域（`montree` / `montree-toc` / `translation`）与 WSL 隔离拓扑模拟器。
- **JSON-RPC 报文单步时序播放器**：四泳道（`Agent / pi <-> Transport <-> Bridge / Pipe <-> montree / Server`）带消息飞线动画与 5 个剧本（`2025-11-25` 握手、`2026-07-28` 无状态发现、进度续期与取消、`isError` + 20 KB 中间截断、断线会话恢复）。

---

## 模块 4：上下文膨胀争议、任务隔离与 Code Mode 深度剖析（82-105 min，23 分钟）

### 讲透的核心问题
为什么 MCP 爆火后遭到猛烈质疑？`Skills + CLI（Bash）` 反叛流派做对了什么、又卡在哪里？MCP 如何靠**「任务作用域隔离 + 分层目录 + Resources + Code Mode」**实现自我拯救？

### 核心拆解
1. **MCP 上下文争议与 `Skills + CLI` 之争（6 min）**：
   - **底层真相**：无论原生 Function Calling 还是默认平铺的 MCP，发给模型的都是完整 `tools` 描述与 JSON Schema；MCP 降低了挂载门槛，多个 Server 平铺叠加 + 多步中间结果回灌，引爆静态 Schema 膨胀与 `O(N^2)` 动态雪球消耗。
   - **`Skills + CLI（Bash）` 反叛流派的优势与天花板**：
     - 优势：平时只挂一个 `bash`，需要时按需读 `SKILL.md`（渐进披露），并用 `cli | jq | head` 在外部过滤掉 95% 中间噪音。
     - 天花板：权限过粗（裸终端难做单工具级只读审批与参数校验）、够不到应用内存态与 UI 绑定卡片（桌面窗口选区、逐句审阅 Diff、交互展示）、缺乏托管 OAuth 2.1 与跨平台环境脆弱。
   - **MCP 的融合拯救**：把 `Skills` 的渐进披露变成「任务隔离 + 分层目录 + Resources」，把 `CLI + 管道` 的本地过滤变成「QuickJS-WASI Code Mode 沙箱」，同时守住强类型校验、OAuth 与细粒度权限门禁。
2. **`montree` 真实规模演进、任务作用域隔离与分层数据（9 min）**：
   - **真实规模演进（对照 `evolution.md`、`architecture.md`、`montree-mcp-server.ts`、`codemode-tool.ts`）**：
     - 早期 `v0.5.0` 阅读里程碑：从早期工具膨胀到五工具参数合并，再到 `v0.5.0` 分层，阅读场景顶层从 **19 项 / 29.9 KB 降至 9 项 / 15.5 KB**（工具数 -53%，体积 -48%）。
     - 随多格式编辑（Markdown/表格/PPTX/Word）与 Generative UI 接入，当前 `v0.5.4-rc.1` **全应用跨 3 个任务作用域共 38 个独立 MCP 工具（若全量不隔离约 50.5 KB）**，靠两级治理彻底控住体积：
       1. **第一级：按 AI 任务作用域拆包（`createScopedToolServer`）**：
          - **主聊天作用域（`montree`）**：共 **33 项 / 46.9 KB**（9 阅读 + 3 视觉诊断 + 21 文档编辑/指南/Generative UI）。
          - **扫描版 PDF 目录制作副会话（`montree-toc`）**：独立注入 **4 项 / 2.7 KB**（`toc_list_draft`、`toc_replace_all`、`toc_upsert_entry`、`toc_delete_entry`），与主会话双向不可见，写入仅进内存草稿。
          - **AI 翻译专用会话（`translation`）**：独立注入 **1 项 / 0.9 KB**（`montree_translation_emit`），直接拒绝 `montree_read` 等工作区快照访问。
       2. **第二级：主聊天内的「文档档位动态裁剪 + Code Mode 三层分流」**：
          - 主聊天从全量平铺（`profile=all, mode=off`：**33 项 / 46.9 KB**）开启「文档档位过滤 + `read-only` Code Mode」后，阅读档位（`reader`）直接压至 **10 项 / 20.5 KB**（工具数 **-70%**、体积 **-56%**；`mode=full` 为 **9 项 / 20.4 KB**），文本/表格/Word/PPTX 档位分别按需仅挂 **14 / 13 / 13 / 18 项**（23.3–32.2 KB）。
   - **克制的分层取舍原则（不搞一刀切）**：
     - **高频单步留顶层**：`montree_read`、`montree_get_selection`、`montree_capture_viewport`。
     - **绑定 UI 身份的工具必须留顶层**：`montree_present`、`montree_render_ui`、`montree_generate_diagram`、`montree_propose_mark`、`montree_suggest_chapters`、`montree_text_propose`——依赖顶层 `__acpToolCallId` 关联卡片与审阅界面。
     - **低频可组合能力进 `montree_codemode`**：只挂一行名称索引，脚本内按需 `searchTools` / `ALL_TOOLS` / `describeTool` 并发编排。
     - **长规范与实时状态搬进 Resources**：`montree://guides/*`、`montree://document/*` 按需读取。
   - **严谨数据边界**：目录字节下降不能直接线性换算成等比例 Token 或延迟下降，真实收益取决于宿主注入方式、缓存命中以及是否触发额外搜索调用。
3. **`pi` 客户端治理与 Code Mode 五大上下文压缩机制（8 min）**：
   - **四档 `exposure` + `toolExposure` 通配符**：`direct` / `deferred`（`tool_search`） / `codemode`（默认） / `hidden`，配合 `codemode.inlineBudget = 3000` 估算 token 上限与 `namespace` 过滤检索。
   - **沙箱高上限 + 摘要回传**：`bash` 进脚本上限 1 MiB（进模型 50 KB）、MCP 进脚本拿完整 `CallToolResult` / `structuredContent`（进模型 20 KB 中间截断），脚本用 `Promise.all` 并发过滤聚合后只 `return` 精简摘要（`montree_codemode` 默认输出上限 12,000 字符）。
   - **Prompt Cache（KV Cache）保护**：后台 MCP Server 连上时只等 `direct` 服务（最多 10 秒），非 `direct` 摘要以对话流**追加更新段落**告知模型，**不改动前置静态工具声明**；`codemode` 不依赖 active tool set，分支/恢复不断链。
   - **跨轮小状态外置**：`store(key, value)` / `load(key)` 将游标、ID 列表（单值 256 KB / 总量 1 MB）持久化到会话分支，不反复占用聊天文本。

### 视觉交互元素
- **双视角上下文压缩可视化实验台**：
  - **视角一（`montree` 38 工具全盘拆解）**：支持切换两层维度——① **任务作用域隔离**（对比「38 项全混用 50.5 KB」vs「主聊天 / `montree-toc` 2.7 KB / `translation` 0.9 KB」独立注入）；② **主聊天内部分层**（切换「全量平铺 33 项 / 46.9 KB」、「`v0.5.0` 19->9」、「`v0.5.4-rc.1` 阅读档位 + Code Mode 10 项 / 20.5 KB」），工具卡片动态飞入对应分区并实时刷新字节条。
  - **视角二（`pi` 暴露策略、`Skills + CLI` 与 KV Cache 对比仪）**：同一多步排障任务下实时对比 `direct` / `deferred` / `Skills + Bash` / `codemode` 在工具声明体积、中间结果累计柱状图、权限粒度与 Prompt Cache 命中上的差异。

---

## 模块 5：四层能力栈、安全边界与衍生专题预告（含 Q&A）（105-120 min，15 分钟）

### 讲透的核心问题
收束“Function Calling / 原生注入 / MCP / 官方插件市场”的完整认知地图，讲清外部接入和沙箱编排下的重试与双层权限防线，并以双端实测闭环收尾。

### 核心拆解
1. **收束认知：Agent 工具生态四层能力栈对照（3 min）**：
   - **底层模型接口（Function Calling）**：模型真正看见的 `tools` 数组与 `toolCall` 往返（原生和 MCP 最终都会落到这一层）。
   - **单宿主原生层（如 `pi.registerTool`）**：直入宿主进程、贴近内存与 UI，最快最直接，但绑定宿主生态。
   - **跨宿主协议层（MCP）**：跨进程、跨语言、跨 Agent 的标准协议（配合命名空间、任务隔离与 Code Mode 解决规模化上下文痛点）。
   - **生态分发层（官方插件市场 Plugin）**：面向用户的一键能力包——通常把 **MCP Server（手脚）+ Skills/Rules（操作 SOP）+ Hooks + 子代理 + 托管 OAuth** 打包交付。
2. **幂等重试边界、OAuth 2.1 与双层权限防线（7 min）**：
   - **幂等重试边界**：`resources/read` 遇 HTTP 408 / 429 / 5xx 自动重试；`tools/call` 可能有副作用，**绝不自动重试**。
   - **远端 OAuth 2.1 链路**：`401` -> RFC 9728 -> RFC 8414（校验 `issuer`）-> CIMD / DCR -> PKCE + Loopback 回调（SSH 支持粘贴 URL）-> 并发 401 共享 Refresh 锁与 `insufficient_scope` Step-up。
   - **`pi` 沙箱防绕过**：不盲信 `readOnlyHint`；`codemode` 内嵌调用禁止直调 `tool.execute()`，必须经 `runToolCall()`（带 `parentToolCallId`）走回统一拦截管线。
   - **`montree` 双开关解耦**：**ACP 审批范围**与 **Code Mode 编排范围**（`read-only` / `full` / `off`）独立控制；`read-only` 沙箱限制 128 MiB 内存、最多 2 并发 worker、12,000 字符输出，所有写入最终仍由处理器校验文档类型/版本与前端逐句审阅界面把关。
3. **双端实战闭环走读、三条结论与衍生专题预告（5 min）**：
   - **`pi` 50 行极简闭环**（`../pi/packages/agent/examples/mcp-codemode/main.ts`）+ **`montree` 2026-12-02 真实会话日志**（`../montree/docs/mcp/architecture.md#L81-L85`：未提工具名，只读审批 `montree_codemode`，沙箱内 `origin=script` 调用 `montree_list_marks`，约 2 秒完成）。
   - **三条带走结论**：① Function Calling 是内功，MCP 是跨宿主安全协议；② 命名空间 + 按任务作用域拆包 + 分层目录 + Code Mode，从源头和过程同时压住上下文膨胀并保住 KV Cache；③ 权限与边界不能只守第一跳。
   - **两大独立衍生专题预告 + Q&A**：
     - **独立专题 A：Agent Loop 与运行时状态机**（双层循环、Steering/Follow-up 队列、Compaction 压缩、分支会话树与流式事件）。
     - **独立专题 B：沙箱体系深度对比**（代码级 QuickJS-WASI vs 系统级 Docker / Docker Sandboxes / OpenShell / Gondolin Micro-VM）。

### 视觉交互元素
- **四层能力栈交互对照图 + OAuth 2.1 步进流程图**。
- **双层权限门禁发光路径矩阵模拟器**：切换 `pi`（直接调用 vs `codemode` 嵌套走 `runToolCall`）和 `montree`（任务作用域 × ACP 审批档位 × Code Mode `read-only` / `full` / `off`），实时点亮请求链路各跳的「放行 / 人工确认 / 拦截」结果。

---

## Web 教学应用布局与视觉交互蓝图

教学网站同时服务**讲台大屏现场演示**与**课后自主交互探索**，采用「全局运维状态栏 + 可折叠导航 + 实验台主导视野」工作台布局：

```text
+-----------------------------------------------------------------------------+
| 顶部全局控制栏 (52px)                                                        |
| [agent-mcp-lab]  [模块进度]  [视角: 全景 | pi | montree]  [亮/暗] [演讲模式] |
|                                    [运维状态胶囊: 正常 / 503告警 (点击注入)]  |
+----------------------+------------------------------------------------------+
| 左侧章节导航 (240px)  | 主工作区 (每个模块结构一致，视觉焦点在交互台)          |
| (演讲模式一键收起)    |                                                      |
|                      |  [A] 头部摘要条：核心问题 + 源码锚点快捷跳转            |
| 0. 工具调用本质       |                                                      |
| 1. pi 原生工具法则    |  [B] 核心视觉交互实验台 (占屏 55%~65%，动画与状态联动)  |
| 2. 手搓 AI 运维       |      - 模块0: 纯模型 vs Function Calling 动态流向图    |
| 3. MCP 演进与命名空间 |      - 模块1: write/read/bash 解剖与入参报错试验器     |
| 4. 上下文与 CodeMode  |      - 模块2: 本站实时运维面板 & 故障注入演练台        |
| 5. 能力栈与安全矩阵   |      - 模块3: 传输演进动画 + 裸RPC/SDK对照 + 播放器    |
|                      |      - 模块4: montree 38工具/3作用域 + pi Cache仪    |
|                      |      - 模块5: 四层能力栈 + OAuth步进 + 权限发光矩阵  |
|                      |                                                      |
|                      |  [C] 精炼讲义区 (@tanstack/markdown 渲染)             |
|                      |      - 按「问题 -> 示例/轨迹 -> 机制 -> 取舍」折叠/分Tab|
|                      |      - 配套真实 pi / montree 高亮源码切片             |
|                      |                                                      |
|                      |  [D] 底部章节切换条 (上一模块 / 下一模块，支持键盘切换) |
+----------------------+------------------------------------------------------+
```

- **视觉组件体系**：交互拓扑与报文飞线动画使用自定义 SVG + `motion/react` + `beui`（`src/components/motion/`），表单与控件统一使用 `shadcn/ui`（`src/components/ui/`），共享同一套 Tailwind v4 设计 token。
- **演讲模式（Presentation Mode）**：一键收起左侧边栏、放大关键交互实验台并切换高对比度主题，保证大屏演示清晰不拥挤。
- **全局运维状态胶囊**：右上角常驻当前教学网站的健康状态（连本地 Bun 服务时走 `@tanstack/react-query`，离线自动走 `zustand` 模拟态），可在任意模块一键打开抽屉注入故障并观察恢复。
- **关键源码切片铁律（10–25 行 + 行高亮联动）**：绝不整文件展示。每处只保留决定核心机制的 10–25 行关键代码并标注源文件路径与行号，配合「讲解要点 <-> 高亮 2–3 行（其余行压暗）」的 Code Spotlight 联动，以及左右双栏同屏对照（例如 ~18 行裸 JSON-RPC 对照 ~10 行官方 MCP SDK）。
- **交互性远强于 PPT 的六大实验台标准**：拒绝网页版线性幻灯片与长篇文档墙，每个模块必须提供可改参数、可造故障、实时重算的微型沙箱：
  - 模块 0：可切换提问场景的发光流向画布，点击任意节点直透原始 JSON 载荷，对比纯模型幻觉与 Function Calling 闭环。
  - 模块 1：原生工具动手试验器，临场勾选缺必填参、80 KB 大文件或业务校验未命中，实时观测 `isError: true` 自愈与头部截断结果。
  - 模块 2：站内真实运维故障注入演练台，网页一键触发 503 / 慢查询 / 缓存膨胀，人工审批弹窗可点拒绝或批准，修复后大屏与顶栏胶囊实时由红转绿。
  - 模块 3：传输撞墙模拟器（一键触发网关 60s 断连或扩到 2 副本无粘性负载均衡，直观演示旧双端点 `HTTP+SSE` 404 撞墙与 `Streamable HTTP` / `2026-07-28` 恢复）+ 可实时编辑并算出 8 位 SHA-256 防碰撞后缀的 `mcp.json` 校验器 + 四泳道 JSON-RPC 播放器。
  - 模块 4：挂载 Server 数量与轮次滑块实时重算 `direct` / `deferred` / `Skills + CLI` / `codemode` 的 Token 堆积曲线与 KV Cache 命中灯，配合 `montree` 38 工具活体动效分流器与体积条重算。
  - 模块 5：实时拨动 `pi`（直调 vs `codemode` 嵌套 `runToolCall`）与 `montree`（作用域 × ACP 审批 × Code Mode）开关，发射模拟请求观察 SVG 链路上的放行、人工确认或拦截亮灯。
