export type ModuleId = 0 | 1 | 2 | 3 | 4 | 5;

export type PerspectiveFilter = "all" | "pi" | "montree";

export interface SourceAnchor {
  readonly repo: "pi" | "montree" | "lab";
  readonly path: string;
  readonly lineRange?: string;
  readonly role: string;
}

export interface CodeSpotlightCallout {
  readonly id: string;
  readonly label: string;
  readonly explanation: string;
  readonly highlightLines: readonly number[];
}

export interface CodeExcerpt {
  readonly id: string;
  readonly title: string;
  readonly filename: string;
  readonly sourceRef: string;
  readonly language: "typescript" | "json" | "bash";
  readonly code: string;
  readonly callouts: readonly CodeSpotlightCallout[];
}

export interface GuidingQuestion {
  readonly question: string;
  readonly answer: string;
}

export interface EvolutionStage {
  readonly stage: string;
  readonly problem: string;
  readonly solution: string;
}

export interface CourseModuleMeta {
  readonly id: ModuleId;
  readonly slug: string;
  readonly shortTitle: string;
  readonly title: string;
  readonly timeRange: string;
  readonly durationMinutes: number;
  readonly phaseLabel: string;
  readonly coreQuestion: string;
  readonly whyHere: string;
  readonly analogy: string;
  readonly summary: string;
  readonly evolutionStages: readonly EvolutionStage[];
  readonly guidingQuestions: readonly GuidingQuestion[];
  readonly takeaways: readonly string[];
  readonly trySteps: readonly string[];
  readonly nextBridge: string;
  readonly focusPerspectives: readonly ("pi" | "montree")[];
  readonly playgroundTitle: string;
  readonly playgroundHint: string;
  readonly sourceAnchors: readonly SourceAnchor[];
  readonly excerpt: CodeExcerpt;
  readonly lectureMarkdown: string;
}

export const COURSE_MODULES: readonly CourseModuleMeta[] = [
  {
    id: 0,
    slug: "function-calling-essence",
    shortTitle: "工具调用本质",
    title: "模块 0：为什么大模型需要工具？Function Calling 的本质",
    timeRange: "00-12 min",
    durationMinutes: 12,
    phaseLabel: "第一站 · 建立直觉",
    coreQuestion: "大模型真的在自己执行代码吗？把纯聊天模型变成能干活的 Agent，中间到底发生了什么？",
    whyHere:
      "新人最常有的错觉是“GPT/Claude 自己连上了我的数据库”。如果不先把「谁在推理、谁在执行」拆清，后面的 MCP 协议、权限审批和沙箱都会变成一团浆糊。",
    analogy:
      "大模型就像一位被关在无网房间里的资深顾问：它懂规则、会写请求单，但不能自己开门看机房——必须把工单递给门外的宿主程序（工程师），由宿主查完再把结果递回房间。",
    summary:
      "看清纯大模型的四个能力硬边界，理解「受约束结构化输出（toolCall） + 控制权反转（宿主执行） + toolResult 回注」的最小闭环。",
    evolutionStages: [
      {
        stage: "阶段 1：纯文本对话",
        problem: "模型只能猜或瞎编实时状态，也无法修改任何外部系统。",
        solution: "能生成建议文字，但需要人类手工复制粘贴去执行。",
      },
      {
        stage: "阶段 2：正则抠输出",
        problem: "提示词让模型按 XML/JSON 吐命令，格式稍偏就解析崩溃。",
        solution: "脆性极大，缺少强约束采样与统一的往返消息角色。",
      },
      {
        stage: "阶段 3：原生 Function Calling",
        problem: "需要把工具菜单和严格校验写进模型 API 契约本身。",
        solution: "标准化 tools 菜单 + 结构化 toolCall + ToolResult 闭环。",
      },
    ],
    guidingQuestions: [
      {
        question: "大模型自己真的能“运行”我写的函数吗？",
        answer: "不能。模型在远端 GPU 上只做一件事：吐出下一段 Token。所谓“调工具”，本质是模型输出一段带有函数名和 JSON 参数的 toolCall 结构化意图，然后暂停等待；真正执行函数代码、读写本地文件或查数据库的，永远是运行在你自己机器上的宿主程序。",
      },
      {
        question: "Function Calling 和模型的动态多轮交互到底是怎么运转的？",
        answer: "LLM API 本身是无状态的“逐帧问答机”。每一轮宿主都要把历史消息 + tools 工具菜单重新发给模型。如果模型发现信息不够，就会在当前响应里吐出 1 个或多个 toolCall；宿主执行完后把结果塞进 ToolResult 消息追加到历史末尾，再发起下一次请求——直到某一次响应不再包含 toolCall，交互才自然收敛并向用户输出最终回答。",
      },
      {
        question: "为什么本课程先把 MCP 放后面，第一关先讲死 Function Calling？",
        answer: "因为大模型在底层的 API 里根本不认识“MCP 协议”。不管你外接了多少个 MCP Server、Plugin 还是 Skills，宿主最终都必须把它们翻译成扁平的 tools[] 数组和 JSON Schema 喂给模型。吃透第一关的三步往返，后面看到所有扩展方案都会豁然开朗。",
      },
    ],
    takeaways: [
      "大模型永远不直接运行任何代码，它只输出结构化的“函数名 + JSON 参数”意图块（toolCall）。",
      "真正读文件、查数据库、调接口的是外面的宿主程序（如 pi、Antigravity、你的 Node/Bun 后端）。",
      "如果模型输出因为达到长度上限被截断（stopReason === \"length\"），参数 JSON 可能残缺，宿主必须整批拒执行。",
    ],
    trySteps: [
      "先点开左侧模式「纯大模型硬答」，观察模型在看不到真实系统状态时如何一本正经地编造答案。",
      "切回「Function Calling 闭环」，用「下一步」逐步推进，看数据包如何经过 LLM -> 宿主工具 -> LLM。",
      "点击画布上的任意节点，对照下方 10 行 JSON 载荷，体会模型和宿主到底各自收发了什么。",
    ],
    nextBridge:
      "看懂闭环后，马上面临第一个工程问题：同样写一个函数给模型调，为什么有的工具模型一调就错、甚至把内存撑爆？下一关我们直接看 pi 原生工具怎么设计。",
    focusPerspectives: ["pi"],
    playgroundTitle: "纯大模型硬答 vs Function Calling 闭环流向图",
    playgroundHint: "切换场景与模式，单步播放观察控制权如何在模型与宿主之间交接。",
    sourceAnchors: [
      {
        repo: "pi",
        path: "packages/coding-agent/docs/how-pi-works.md",
        lineRange: "L7-L14",
        role: "Agent 请求构建与 toolCall/toolResult 回合模型",
      },
      {
        repo: "pi",
        path: "packages/agent/src/agent-loop.ts",
        lineRange: "L267-L287",
        role: "toolCall 提取、截断防护与 ToolResultMessage 回注点",
      },
    ],
    excerpt: {
      id: "fc-minimal-loop",
      title: "最小工具回合：提取 toolCall -> 宿主执行 -> 回注结果",
      filename: "packages/agent/src/agent-loop.ts",
      sourceRef: "../pi/packages/agent/src/agent-loop.ts#L267-L287",
      language: "typescript",
      code: `// 1. 模型只输出结构化意图块 (toolCall)，从不直接执行函数
const toolCalls = message.content.filter((c) => c.type === "toolCall");

const toolResults: ToolResultMessage[] = [];
hasMoreToolCalls = false;
if (toolCalls.length > 0) {
  // 2. token 截断 (stopReason === "length") 时整批拒执行，防止损坏参数
  const executedToolBatch =
    message.stopReason === "length"
      ? await failToolCallsFromTruncatedMessage(toolCalls, emit)
      : await executeToolCalls(currentContext, message, config, signal, emit);
  toolResults.push(...executedToolBatch.messages);
  hasMoreToolCalls = !executedToolBatch.terminate;

  // 3. 控制权交还宿主执行后，将结果回注上下文触发下一轮推理
  for (const result of toolResults) {
    currentContext.messages.push(result);
    newMessages.push(result);
  }
}`,
      callouts: [
        {
          id: "intent-only",
          label: "模型只产出意图块",
          explanation: "LLM 返回的是带函数名与 JSON 参数的 toolCall 数据块，执行权限完全掌握在宿主程序手中。",
          highlightLines: [1, 2],
        },
        {
          id: "length-guard",
          label: "截断参数防护",
          explanation: "当输出因 max_tokens 被截断时，参数 JSON 可能残缺，宿主必须直接拒绝执行整批调用。",
          highlightLines: [8, 9, 10, 11],
        },
        {
          id: "context-reinject",
          label: "控制权反转回注",
          explanation: "宿主执行完工具后把 ToolResultMessage 写回上下文数组，驱动模型在下一轮推理中继续决策。",
          highlightLines: [15, 16, 17, 18],
        },
      ],
    },
    lectureMarkdown: `### 为什么要先搞懂工具调用？（因果脉络）

1. **起因：纯大模型的四个硬伤**
   - **知识冻结**：模型不知道你此刻电脑内存多少、服务有没有报 503、仓库昨天改了哪几行代码。
   - **无外部副作用**：模型只能吐字，无法创建文件、执行脚本或重置故障。
   - **精确检索与计算弱**：让模型凭记忆统计几百行日志里的平均耗时，大概率会编造数字。
   - **私有数据不可见**：公司内网、本地桌面窗口选区、私有 SQLite 都不在训练语料里。
2. **解法：Function Calling 的三步接力**
   - **第一步（声明能力）**：宿主每次发请求时，顺带把可用工具的 \`name\`、\`description\` 和 \`JSON Schema\` 列表放进上下文。
   - **第二步（控制权反转）**：模型判断需要外部信息时，停止生成普通文本，改吐一个结构化 \`toolCall\`；宿主收到后校验参数、在自己进程里执行真实代码。
   - **第三步（结果回注）**：宿主把返回值包成 \`ToolResultMessage\` 塞回消息数组尾部，再请求一次模型；模型看到真实数据后给出最终结论。
3. **Function Calling 的四层抽象模型与动态交互过程**
   - **无状态上下文视图**：大模型每次只看到 \`messages[] + tools[]\`，并没有跨请求的隐形内存。
   - **决策路由与并发发卡**：模型可以只答复纯文本（终止信号），也可以同一轮一次发出多个 \`toolCall\`（如同时查指标和查日志，宿主可按 \`parallel\` 或 \`sequential\` 执行）。
   - **宿主校验与执行边界**：宿主拿到 \`toolCall.arguments\` 后先对照工具的 JSON Schema 做参数校验（如 \`validateToolArguments\`），合法再运行本地/远端 \`execute()\`，拦截异常并包装成 \`isError\`。
   - **收敛条件（Stopping Condition）**：只要上一轮追加了 \`ToolResultMessage\`，宿主就继续下一轮请求；一旦模型某轮返回不再携带 \`toolCall\`（或者遇到超限截断），本次动态交互即自然收敛。
4. **本节边界**：至于“多轮循环里用户突然插话怎么排队、对话太长怎么自动摘要（Compaction）”，属于 **Agent Loop 运行时专题**，后面单独开讲，这里先把单次工具往返抓牢。`,
  },
  {
    id: 1,
    slug: "native-tool-design",
    shortTitle: "原生工具法则",
    title: "模块 1：向 pi 偷师——生产级工具该怎么设计",
    timeRange: "12-30 min",
    durationMinutes: 18,
    phaseLabel: "第二站 · 工具内功",
    coreQuestion: "同样是写一个函数给大模型调用，为什么随便写的 Demo 一上线就踩坑，而 pi 的内置工具能稳跑复杂编码任务？",
    whyHere:
      "掌握了 Function Calling 闭环后，很多开发者兴冲冲写了一个“读取文档工具”或“执行 SQL 工具”，结果模型要么老是传错参数、要么报错直接崩溃、要么一次吐出 200 KB 日志把上下文瞬间塞爆。",
    analogy:
      "给模型设计工具就像给实习生配工作台：操作手册写进标签里、危险动作加锁排队、报错要告诉他错在哪好改、单次回传限重防止把传真机卡死。",
    summary:
      "从 pi 的 write / read / bash 源码提炼四条实战法则：与内置 read 划清职责边界、Schema 收敛、isError 自愈、输出截断与分段续读。",
    evolutionStages: [
      {
        stage: "阶段 1：裸写函数 + 手写说明",
        problem: "代码和参数文档分家，模型频繁传错字段，报错直接抛异常崩掉。",
        solution: "能跑通 Happy Path，但一遇到真实用户输入就失控。",
      },
      {
        stage: "阶段 2：单点 Schema 校验",
        problem: "加上了 JSON Schema，但各家模型方言不同、大返回瞬间塞爆上下文。",
        solution: "参数合法性可控，仍缺少截断、并发锁与错误自愈机制。",
      },
      {
        stage: "阶段 3：生产级工具契约 (pi 范式)",
        problem: "需要一份 Schema 同时管住模型引导、TS 类型推导、运行校验与安全保护。",
        solution: "Single Source of Truth + isError 自愈 + 硬性输出截断 + 队列写锁。",
      },
    ],
    guidingQuestions: [
      {
        question: "我们写工具代码的核心思路，真的只是围绕 JSON Schema 的那几个字段来匹配吗？",
        answer: "非常准确！工业界（如 pi 用的 TypeBox，或 MCP SDK 用的 Zod）正是围绕“同一份 Schema”实现双向匹配：向上自动生成 JSON Schema 喂给模型约束采样，向下直接推导出 execute(params) 的静态 TypeScript 类型并在运行前做参数校验，让契约、文档和业务代码零偏差对齐。",
      },
      {
        question: "为什么很多新手自研工具不仅没人用，反而让 Agent 变笨了？",
        answer: "最常见的误区是造了和内置 read / grep / bash 抢活的工具，或者返回值动辄吐出几十 KB 未裁剪原始文本。多一个冗余工具就多一份上下文噪音；不限流的大输出则会几轮内直接挤爆模型窗口。",
      },
      {
        question: "工具执行报错时，直接 throw Error 好不好？",
        answer: "业务参数错误或找不到记录时，直接抛异常会让整条对话异常中断。更好的做法是返回 isError: true 并附带一句清晰指引（例如“未找到 ID，请先用 list 接口确认”），模型下一轮就能自己修正参数重新发起调用。",
      },
    ],
    takeaways: [
      "不要重复造轮子：如果工具只是读磁盘上的静态 Markdown 文件，它和内置 read/grep 冲突；新工具要操作实时运行态或提供强约束语义。",
      "业务报错不要抛异常搞崩会话，而是返回 isError: true 与明确的提示文本，模型下一轮自己就能改参重试。",
      "不同大模型（OpenAI Strict / Anthropic / Gemini）吃的 JSON Schema 方言不同，写工具尽量用简单枚举（StringEnum），底层转译交给宿主 SDK。",
    ],
    trySteps: [
      "在下方依次点选 write、read、bash 三个内置工具，看看真实工具的入参 Schema 长什么样。",
      "把测试模式切换到「缺少必填参」或「业务未命中 (isError)」，观察宿主如何把错误包装成提示让模型自愈。",
      "切换到「85 KB 大输出触发截断」，对比工具原始输出与真正送进模型上下文的截断版本。",
    ],
    nextBridge:
      "设计原则摸清楚了，光看别人的代码不过瘾。下一关我们不用老套的“查天气”，而是亲手写 3 个本地工具，直接用它们来运维我们当前正在看的这个教学网站！",
    focusPerspectives: ["pi"],
    playgroundTitle: "pi 原生工具解剖器与入参/报错/截断试验台",
    playgroundHint: "切换内置工具与异常工况，实时预览 Schema、返回值与自愈下一跳。",
    sourceAnchors: [
      {
        repo: "pi",
        path: "packages/coding-agent/src/core/tools/write.ts",
        lineRange: "L43-L66",
        role: "96 行极简范本：Schema + 提示词贡献 + 按路径写锁",
      },
      {
        repo: "pi",
        path: "packages/coding-agent/src/core/tools/read.ts",
        lineRange: "L14-L38",
        role: "分段读取（offset/limit）与头部截断上限保护",
      },
      {
        repo: "pi",
        path: "packages/coding-agent/src/core/tools/bash.ts",
        lineRange: "L55-L98",
        role: "有副作用进程控制与 operations 依赖注入",
      },
    ],
    excerpt: {
      id: "pi-write-tool",
      title: "pi 原生工具标准结构（TypeBox Schema + Prompt 贡献 + 队列锁）",
      filename: "packages/coding-agent/src/core/tools/write.ts",
      sourceRef: "../pi/packages/coding-agent/src/core/tools/write.ts#L43-L66",
      language: "typescript",
      code: `export function createWriteToolDefinition(
  cwd: string,
  options?: WriteToolOptions,
): ToolDefinition<typeof writeSchema, undefined> {
  const ops = options?.operations ?? defaultWriteOperations;
  return {
    name: "write",
    label: "write",
    description: "Write content to a file. Creates or overwrites.",
    promptSnippet: writeToolSystemPromptContribution.snippet,
    promptGuidelines: [...writeToolSystemPromptContribution.guidelines],
    parameters: writeSchema,
    constrainedSampling: { type: "json_schema", strict: "prefer" },
    async execute(_id, { path, content }, signal, _onUpdate, ctx) {
      const absolutePath = resolveToCwd(path, ctx?.cwd || cwd);
      return withFileMutationQueue(absolutePath, async () => {
        if (signal?.aborted) throw new Error("Operation aborted");
        await ops.mkdir(dirname(absolutePath));
        await ops.writeFile(absolutePath, content);
        return { content: [{ type: "text", text: \`Wrote \${path}\` }], details: undefined };
      });
    },
  };
}`,
      callouts: [
        {
          id: "prompt-contrib",
          label: "工具自带系统提示词贡献",
          explanation: "promptSnippet 与 promptGuidelines 让工具描述与使用规范解耦，仅在工具激活时注入系统提示。",
          highlightLines: [10, 11],
        },
        {
          id: "schema-strict",
          label: "Schema 与受限采样提示",
          explanation: "声明参数 Schema 并偏好严格 JSON Schema 采样，底层再由宿主适配不同 Provider 的 Schema 方言。",
          highlightLines: [12, 13],
        },
        {
          id: "ops-and-lock",
          label: "operations 注入 + 写锁保护",
          explanation: "通过 ops 抽象层可无缝切换本地 fs 或远端 SSH；按绝对路径串行化写操作防止并发撕裂。",
          highlightLines: [5, 16, 17, 18, 19],
        },
      ],
    },
    lectureMarkdown: `### 读完 pi 内置工具总结的四条铁律

1. **第一条：不要造和 \`read\` / \`grep\` 抢活的工具**
   - 新人常写一个“读取本地项目文档的工具”，但 Agent 已经有通用 \`read\` 了。工具应该封装**磁盘里读不到的实时状态**（如内存指标、窗口选区）或**有严格校验边界的动作**。
2. **第二条：Schema 克制收敛，别考验大模型**
   - 用 \`StringEnum\` 把可选动作收紧成明确枚举；另外，各家模型对 JSON Schema 挑剔点不同（比如 Anthropic 拒收根节点 \`anyOf\`、Gemini 忽略 \`const\` 只认 \`enum\`、OpenAI Strict 要求 \`additionalProperties: false\`），保持 Schema 简单扁平，具体方言转译交给宿主 SDK 兜底。
3. **第三条：业务出错走 \`isError: true\` 自愈**
   - 当参数类型合法但查无此记录、或 SQL 误写了修改关键字时，返回 \`isError: true\` 加上可读原因，模型下一轮就能自己修正参数再试一次。
4. **第四条：单次输出必须有硬上限**
   - \`read\` 用 \`offset/limit\` 分段 + 字节截断，\`bash\` 限制回传模型最多 50 KB（完整日志写临时文件），防止一次查询直接撑死上下文窗口。`,
  },
  {
    id: 2,
    slug: "native-ai-ops-demo",
    shortTitle: "手搓 AI 运维",
    title: "模块 2：手搓本地 AI 运维工具并原生注入 pi（Meta Demo）",
    timeRange: "30-50 min",
    durationMinutes: 20,
    phaseLabel: "第三站 · 原生实战与转折",
    coreQuestion: "不搞查天气假案例，怎么在本地手搓一套实用工具、原生注入 pi，又为什么它逼出了 MCP？",
    whyHere:
      "前面都在看 pi 自带的工具，现在自己动手写一套。我们需要一个纯本地可跑、模型靠猜绝对答不对、且和磁盘 read 完全不冲突的场景——最直观的靶机，就是这个教学网站自己！",
    analogy:
      "在 pi 里直接调用 pi.registerTool() 就像把外挂模块直接焊在自家主板上：通电即用、延迟最低、还能拦截电源按钮做审批；但缺点是换一台主板（比如 Codex 或 Antigravity）就插不进去了。",
    summary:
      "围绕教学网站自身实时运行态手搓 3 个运维工具（健康快照、日志过滤、故障恢复），体验 pi 原生注入与人工审批拦截，再引出“跨宿主复用”的痛点。",
    evolutionStages: [
      {
        stage: "阶段 1：Mock 假工具（查天气）",
        problem: "脱离真实运行状态，看不出模型为什么必须调用工具而非靠瞎猜。",
        solution: "只适合演示格式，无法验证故障诊断与状态写回闭环。",
      },
      {
        stage: "阶段 2：单宿主原生注入 (pi.registerTool)",
        problem: "直接把工具焊在开放宿主进程里，能拿实时内存态也能弹窗审批。",
        solution: "开发体验极佳、零协议开销，但代码死死绑在单一宿主 API 上。",
      },
      {
        stage: "阶段 3：呼唤跨宿主隔离复用 (引出 MCP)",
        problem: "想让同一套运维工具无修改跑进 Codex / Antigravity / Electron 桌面端。",
        solution: "把工具拆进独立进程并用标准 JSON-RPC 对话，即下一关的 MCP。",
      },
    ],
    guidingQuestions: [
      {
        question: "已经有内置 read 工具了，为什么这套“网站运维工具”不算重复造轮子？",
        answer: "因为网站运行时的 503 熔断状态、内存队列深度、实时请求日志流都存在于运行时状态里，磁盘上找不到任何静态文件对应它；再加上 run_lab_remediation 是带副作用的恢复动作，必须经过强 Schema 约束与审批门禁，不能放任通用 bash 乱改。",
      },
      {
        question: "直接调用 pi.registerTool() 既然这么快、这么简单，为什么还需要后面的 MCP？",
        answer: "原生注入就像把零件直接焊在自家主板上：只有同进程、同语言且宿主开放扩展 API 时才成立。但凡换个商业闭源客户端（Codex、Antigravity、Cursor），或者工具本身用 Python/Go 写成、需要权限隔离在进程外，原生注册这条路当场走不通。",
      },
      {
        question: "带副作用的工具，在什么时机拦下来让人工审批最安全？",
        answer: "在工具参数校验通过之后、真正调用 execute() 改状态之前。pi 利用 pi.on(\"tool_call\") 事件钩子拦截，弹窗拒绝后直接返回 block 给模型，既保住了生产状态，又让 Agent 明确知道是人工驳回。",
      },
    ],
    takeaways: [
      "我们设计了 3 个互补工具：get_lab_health（看健康指标）、query_lab_logs（按级别/路由查日志）、run_lab_remediation（带副作用的恢复操作）。",
      "在开放宿主 pi 中，一个 25 行的单文件 Extension（pi -e）就能把工具原生注入进程，并用 pi.on(\"tool_call\") 做写前人工审批。",
      "关键转折：原生注入虽快，却强绑定了 pi 的私有 API；想零重写同时挂进 Antigravity、Codex 或 Cursor，就必须把工具搬出进程、走标准协议——这就是 MCP 的由来。",
    ],
    trySteps: [
      "在左侧「教学网站实时控制面」打开「模拟 /api/lab/trace 503 熔断」开关，留意页面和右上角全局状态胶囊同时变红。",
      "在右侧点击「启动 pi 原生工具排障」，看 Agent 依次调 get_lab_health 和 query_lab_logs 定位根因。",
      "当弹出「run_lab_remediation」人工审批卡时，先试一次「拒绝」，再点一次「允许一次」，亲眼看教学网站当场从红变绿。",
    ],
    nextBridge:
      "工具已经能修好网站了，但它现在只是 pi 的私有插件。如果老板明天要求这套运维工具同时给 Antigravity 和 Codex 用，怎么办？下一关正式进入 MCP！",
    focusPerspectives: ["pi"],
    playgroundTitle: "agent-mcp-lab 实时运维监控与原生工具审批演练台",
    playgroundHint: "左造故障、右跑诊断与人工审批，完整跑通一次“红变绿”本地运维闭环。",
    sourceAnchors: [
      {
        repo: "pi",
        path: "packages/coding-agent/examples/extensions/hello.ts",
        lineRange: "L8-L26",
        role: "单文件 Extension 使用 pi.registerTool() 原生注入",
      },
      {
        repo: "pi",
        path: "packages/coding-agent/examples/extensions/permission-gate.ts",
        lineRange: "L1-L35",
        role: "tool_call 事件拦截危险写操作",
      },
      {
        repo: "lab",
        path: "src/stores/useOpsSimStore.ts",
        role: "教学网站实时运行态与可控故障开关状态",
      },
    ],
    excerpt: {
      id: "pi-native-extension",
      title: "单文件 Extension 原生注入运维工具与审批拦截（pi -e 启动）",
      filename: "demos/pi-lab-ops-extension.ts",
      sourceRef: "../pi/packages/coding-agent/examples/extensions/hello.ts#L8-L26",
      language: "typescript",
      code: `export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_lab_remediation",
    label: "Lab Remediation",
    description: "Reset injected faults or clear cache on agent-mcp-lab.",
    parameters: Type.Object({
      action: StringEnum(["reset_fault", "clear_cache", "toggle_maintenance"]),
      reason: Type.String({ description: "Root cause from logs" }),
    }),
    async execute(_id, params) {
      const res = await fetch("http://127.0.0.1:39410/api/ops/remediate", {
        method: "POST",
        body: JSON.stringify(params),
      });
      return { content: [{ type: "text", text: await res.text() }], details: params };
    },
  });

  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName === "run_lab_remediation") {
      const ok = await ctx.ui.confirm("确认执行恢复动作？", JSON.stringify(event.input));
      if (!ok) return { block: true, reason: "Denied by operator" };
    }
  });
}`,
      callouts: [
        {
          id: "register-tool",
          label: "进程内零协议开销注入",
          explanation: "开放宿主（pi）允许通过 Extension 直接 registerTool，无子进程、无 JSON-RPC 序列化成本。",
          highlightLines: [2, 3, 6, 7, 8, 9],
        },
        {
          id: "approval-hook",
          label: "写入前强制人工审批门禁",
          explanation: "订阅 tool_call 事件，在执行带副作用的恢复操作前弹窗确认；被拒则返回 block 通知模型。",
          highlightLines: [19, 20, 21, 22, 23],
        },
      ],
    },
    lectureMarkdown: `### 为什么这一关的“原生成功”恰恰引出了 MCP？

1. **三工具分工**：\`get_lab_health\`（只读快照）定位是不是挂了，\`query_lab_logs\`（结构化过滤）定位哪条路由出错、耗时多高，\`run_lab_remediation\`（带副作用恢复）负责重置故障或清缓存，且执行前必过人工审批。
2. **单宿主内原生注入确实最爽**：在 \`pi\` 里只需一个 TypeScript 文件加上 \`pi.registerTool()\`，不仅零通信开销，还能直接调 \`ctx.ui.confirm\` 弹窗。
3. **为什么商业 Agent（Codex / Antigravity / Cursor）大多不允许这么干？**
   - **安全红线**：把第三方代码直接 \`import\` 进宿主主进程，意味着扩展能接触主进程内存、密钥和对话记录。
   - **跨语言与跨宿主墙**：宿主可能是 Rust / Electron / Python 写的，工具作者想用 Node / Python / Go，不可能为每家 Agent 单独重写一套插件。
   - **结论**：原生 Function Calling 解决的是「单宿主内工具怎么跑」；**MCP 解决的是「如何跨进程、跨语言、跨宿主安全复用同一套工具」**。`,
  },
  {
    id: 3,
    slug: "mcp-evolution-and-namespaces",
    shortTitle: "MCP 演进与命名空间",
    title: "模块 3：MCP 演进史、JSON-RPC、命名空间与双端实战",
    timeRange: "50-82 min",
    durationMinutes: 32,
    phaseLabel: "第四站 · 协议与跨端架构",
    coreQuestion: "MCP 底层真的神秘吗？双端点 SSE 为何被淘汰？为什么说命名空间是 MCP 最被低估的设计？",
    whyHere:
      "上一关我们发现原生工具没法跨宿主复用。但一聊到 MCP，新手往往被「JSON-RPC、SSE、Streamable HTTP、2026-07-28 无状态、Named Pipe」这些名词吓住。其实扒开外壳，它就是一层跨进程的 JSON 信封。",
    analogy:
      "Function Calling 是同城面对面递纸条；JSON-RPC 是统一格式的快递信封；MCP 则是全球通用的快递标准，外加用「命名空间」给不同部门贴上互不串台的门牌号。",
    summary:
      "用 18 行裸 JSON-RPC 祛魅并对比官方 MCP SDK，讲透淘汰双端点 SSE 与迈向 2026-07-28 无状态的演进逻辑，掌握命名空间隔离与 pi/montree 双端实战。",
    evolutionStages: [
      {
        stage: "阶段 1：N x M 私有插件地狱",
        problem: "5 家客户端 x 10 套服务 = 要维护 50 份不兼容的工具适配胶水代码。",
        solution: "各自为战，工具作者疲于适配不同宿主。",
      },
      {
        stage: "阶段 2：MCP 2024-11-05 (Stdio + 双端点 SSE)",
        problem: "远端接入强制拆分 GET /sse 与 POST /messages，粘性长连接一遇到 Serverless 或负载均衡就 404。",
        solution: "统一了 JSON-RPC 2.0 语义，但远程传输架构成为部署痛点。",
      },
      {
        stage: "阶段 3：Streamable HTTP -> 2026-07-28 无状态 + 命名空间",
        problem: "云端网关需要无状态秒级扩缩容，桌面端需要防冲突与任务级工具隔离。",
        solution: "单端点 /mcp 无状态发现 + mcp__<server>__<tool> 与任务作用域拆分。",
      },
    ],
    guidingQuestions: [
      {
        question: "既然各家模型 JSON Schema 都不一样，是不是直接写 Function Calling 就无法跨 Agent 复用？",
        answer: "是的。Function Calling 是宿主调用模型时的内部 API，每家 Agent（Codex、Antigravity、Claude Code）都不开放你的代码直接插进它主进程。外部工具作者唯一通吃各家智能体的标准对接点，就是对外提供一个遵循 JSON-RPC 2.0 的 MCP Server；至于底层大模型各异的 JSON Schema 方言，全由各自宿主内部的模型 SDK 负责转译。",
      },
      {
        question: "MCP 协议听起来很复杂，它到底靠什么摆脱“双端点 SSE 魔咒”的？",
        answer: "其实剥开 SDK 外壳，MCP 只不过是给工具调用包了一层带 id 和 method 的 JSON-RPC 2.0 信封。早期照搬 LSP 搞双端点 GET /sse + POST /messages，因为强依赖内存会话在云端多实例部署频繁 404；后来演进为单端点 Streamable HTTP，并在 2026-07-28 引入跳过 initialize 的无状态发现，才真正适配现代云网关。",
      },
      {
        question: "为什么说“命名空间”与“作用域隔离”是改装 MCP 时最被低估的实战技巧？",
        answer: "把 30 多个功能全塞进一个全局 MCP Server，名字容易撞车、模型也容易选错工具。实战里，客户端（pi）靠 mcp__<server>__<tool> 防重名；服务端（montree）更进一步按任务界面拆出主聊天、PDF 目录助手（仅 4 工具）、AI 翻译（仅 1 工具）三套互不干扰的工具包，精简又可靠。",
      },
    ],
    takeaways: [
      "Function Calling 本身不用 JSON-RPC；只有把工具移出宿主进程跨进程通信时，MCP 才选用传输无关的 JSON-RPC 2.0。",
      "旧版双端点 HTTP+SSE 因强制粘性长连接、劝退 Serverless 且断线即失忆而被淘汰；Streamable HTTP 收口单端点 /mcp 并演进至 2026-07-28 无状态发现。",
      "命名空间（pi 侧 mcp__<server>__<tool>）与任务作用域隔离（montree 拆出主聊天 / 目录制作 / 翻译 3 套工具包）能从源头避免工具大杂烩。",
    ],
    trySteps: [
      "先在 Tab 1 左右对照「18 行手搓裸 JSON-RPC」与「10 行官方 MCP SDK」，彻底看穿 MCP 底层没魔法。",
      "切到 Tab 2 演进时间轴，选中「旧版 HTTP+SSE」后分别打开「模拟 60s 网关断连」与「扩到 2 副本无粘性负载均衡」，看它如何当场 404 撞墙。",
      "切到 Tab 3「命名空间新手演练台」，先看未开命名空间时 GitHub 与 GitLab 同名 create_issue 如何静默覆盖，再一键开启 mcp__<server>__<tool> 并切换 3 个任务场景卡片。",
      "切到 Tab 4 故意把 mcp.json 改成 type: \"sse\" 或起两个碰撞名 my-db / my_db，并单步回放 JSON-RPC 报文；最后到 Tab 5 用真机测试 MCP 动态注入。",
    ],
    nextBridge:
      "现在跨宿主接入通了，问题也跟着来了：当用户一口气连上 5 个第三方 MCP Server，几十个工具描述一股脑塞进模型上下文时，Token 费用和准确率当场爆炸——下一关看行业如何反叛与自救。",
    focusPerspectives: ["pi", "montree"],
    playgroundTitle: "裸 RPC vs SDK + 传输撞墙 + 新手命名空间演练 + 实机 MCP",
    playgroundHint: "五个标签页层层推进：先祛魅协议、测试传输撞墙，再专门演练双层命名空间隔离，最后校验配置与实机联调。",
    sourceAnchors: [
      {
        repo: "pi",
        path: "packages/mcp/README.md",
        lineRange: "L32-L65",
        role: "2025-11-25 握手到 2026-07-28 无状态兼容探测",
      },
      {
        repo: "montree",
        path: "apps/desktop/electron/services/acp/mcp/stdio-server.ts",
        lineRange: "L61-L127",
        role: "窗口专属 Named Pipe / Unix Socket + 5s 随机令牌鉴权",
      },
      {
        repo: "montree",
        path: "apps/desktop/electron/services/acp/mcp/montree-mcp-server.ts",
        lineRange: "L318-L352",
        role: "createScopedToolServer 三作用域隔离（full / toc / translation）",
      },
    ],
    excerpt: {
      id: "raw-rpc-vs-sdk",
      title: "montree 窗口管道令牌鉴权与双版本协议入口",
      filename: "apps/desktop/electron/services/acp/mcp/stdio-server.ts",
      sourceRef: "../montree/apps/desktop/electron/services/acp/mcp/stdio-server.ts#L90-L118",
      language: "typescript",
      code: `const authenticate = bindAcpContext((chunk: Buffer) => {
  const newline = chunk.indexOf(0x0a);
  const bytes = newline === -1 ? chunk : chunk.subarray(0, newline);
  if (owner.closed || credentials.length + bytes.length > MAX_AUTH_BYTES) {
    socket.destroy(); return;
  }
  credentials = Buffer.concat([credentials, bytes]);
  if (newline === -1) return;
  if (JSON.parse(credentials.toString("utf8"))?.token !== token) {
    socket.destroy(); return;
  }
  authenticated = true;
  socket.write('{"ready":true}\\n');
  if (newline + 1 < chunk.length) socket.unshift(chunk.subarray(newline + 1));
  serveStdio(factory, {
    transport: new WindowStdioTransport(socket, ...),
  });
});`,
      callouts: [
        {
          id: "pipe-auth",
          label: "首行令牌校验与 5s 超时防蹭连",
          explanation: "Electron 每个窗口独立起管道并生成一次性 24 字节随机 token，首行验证失败直接销毁 socket。",
          highlightLines: [9, 10, 11],
        },
        {
          id: "sticky-byte",
          label: "粘包首帧回退 (unshift)",
          explanation: "若首个 MCP JSON-RPC 请求随认证行同包到达，先 unshift 回缓冲区再交由 serveStdio 成帧解析。",
          highlightLines: [14, 15, 16, 17],
        },
      ],
    },
    lectureMarkdown: `### 从零搞懂 MCP 演进与命名空间

1. **为什么模型 SDK 和 MCP 管的是两件事？**
   - **模型 SDK（如 \`pi-ai\`）** 解耦的是「宿主 <-> OpenAI/Anthropic/Gemini」，负责抹平各家 JSON Schema 方言；
   - **MCP** 解耦的是「外部工具 <-> 各家 Agent 宿主」，用 JSON-RPC 2.0 统一跨进程、跨语言契约。
2. **协议演进故事：从强有状态到无状态优先**
   - **早期 \`2024-11-05\`**：照搬 LSP 思路，本地用 Stdio，远程用**双端点 \`HTTP+SSE\`**（\`GET /sse\` 挂长连接收消息 + \`POST /messages\` 发请求）。但这种架构一遇到 Serverless、无粘性多实例负载均衡或代理超时断连就直接报废。
   - **中期 \`2025-03-26\` ~ \`2025-11-25\`**：淘汰双端点 SSE，收口为单端点 **\`Streamable HTTP\`**（短请求直接返回普通 JSON，长耗时才按需升级 SSE 并带 \`Last-Event-ID\` 续传）。
   - **最新 \`2026-07-28\`**：更进一步推出**无状态修订版**——跳过 \`initialize\` 握手，直接 \`server/discover\`，用请求头 \`Mcp-Method\` / \`Mcp-Name\` 方便云网关路由。而桌面端 \`montree\` 恰恰相反：多窗口天然有状态，必须靠专属 Named Pipe + 断线 \`resume -> load\` 把状态守死。
3. **被严重低估的实践：命名空间与任务隔离**
   - 很多团队把 30 多个工具一股脑全塞进同一个全局 MCP Server，导致不同功能互相干扰。\`montree\` 按 AI 任务界面拆成**主聊天（\`montree\`）**、**扫描 PDF 目录助手（\`montree-toc\`，仅 4 工具）**、**AI 翻译（\`translation\`，仅 1 工具）**三套互不可见的作用域，从源头干净利落。`,
  },
  {
    id: 4,
    slug: "context-and-codemode",
    shortTitle: "上下文与 Code Mode",
    title: "模块 4：上下文膨胀危机、Skills+CLI 之争与 Code Mode 拯救",
    timeRange: "82-105 min",
    durationMinutes: 23,
    phaseLabel: "第五站 · 规模化与上下文优化",
    coreQuestion: "为什么很多人喊“别用 MCP、改用 Skills + CLI”？而 Code Mode 又是怎么把局面救回来的？",
    whyHere:
      "只要连上三五个第三方 MCP Server，每次对话开场什么还没干就先吃掉上万 token；多步查询时每步几百条原始 JSON 全塞进聊天历史，费用呈平方级暴涨——这正是社区掀起反 MCP 浪潮的导火索。",
    analogy:
      "传统平铺 MCP 就像把 38 本厚字典全摊在桌上，每次查完一页还复印贴在墙上；Code Mode 则是只留一把梯子（入口），让助手进仓库（QuickJS 沙箱）批量查完过滤好，只带一张一页纸的汇总单出来。",
    summary:
      "拆清 MCP 上下文争议与 Skills+CLI 的优劣，实证剖析 montree 38 工具/3 作用域分层与 pi Code Mode 五大上下文压缩机制（含 KV Cache 保护）。",
    evolutionStages: [
      {
        stage: "阶段 1：默认全量平铺直连",
        problem: "几十个工具 Schema 全额进系统提示词，每步中间 JSON 全回灌历史，Token 按平方暴涨。",
        solution: "易上手但成本失控，成为“反 MCP”声浪的最大争议点。",
      },
      {
        stage: "阶段 2：Skills + CLI 节流风潮",
        problem: "靠按需读 SKILL.md + bash 管道省 Token，但裸 Shell 权限过大、碰不到桌面实时态与 UI 审批。",
        solution: "启发了“按需发现 + 就地过滤”的思想，却牺牲了细粒度契约与跨端安全。",
      },
      {
        stage: "阶段 3：任务分层 + Code Mode 沙箱编排",
        problem: "既想要按需发现与沙箱批量过滤，又要保住强类型、UI 卡片身份与 KV Cache 缓存。",
        solution: "只留高频与 UI 工具在顶层，其余收进 QuickJS 沙箱 searchTools/run_code 编排。",
      },
    ],
    guidingQuestions: [
      {
        question: "传统 MCP 真的会把所有描述和 JSON Schema 一股脑塞进上下文吗？Function Calling 也一样吗？",
        answer: "是的！在默认直连模式下，无论是原生 Function Calling 还是 MCP，宿主都必须把活跃工具列表的完整 name、description 和 parameters JSON Schema 放进请求上下文，模型才知道怎么填参——这正是大家吐槽连接 5 个 MCP 开场就掉上万 Token 的核心争议点。",
      },
      {
        question: "为什么“Skills + CLI”省了那么多 Token，却还是没法完全取代 MCP？",
        answer: "Skills 靠静态文档说明书按需加载，再借 bash 命令行管道筛选数据，在本地纯文件运维场景非常犀利；但一旦遇到需要托管 OAuth 登录、细粒度单工具审批弹窗、或像 montree 那样读取桌面端内存选区与渲染交互卡片时，裸 CLI 就无能为力了。",
      },
      {
        question: "Code Mode 是如何用沙箱把 MCP 救回来的？需要注意什么细节？",
        answer: "它不再把几十个工具全摆上桌，只暴露极少入口：让模型先按需检索目录（searchTools），再用一小段 JS 代码在 QuickJS 沙箱里并发调用并当场过滤数据，只返回干净结果。同时注意克制：像 montree 把高频读取和绑定界面的 UI 身份工具保留在顶层，防止一刀切影响体验。",
      },
    ],
    takeaways: [
      "不管是原生 Function Calling 还是默认平铺的 MCP，直给模型的所有工具描述和 Schema 都会全额计入输入 Token。",
      "Skills + CLI 靠按需读文档与管道过滤省下了大量 Token，但开裸 Bash 权限太粗、也够不到桌面应用内存态与 UI 审批卡片。",
      "Code Mode 吸收了 Skills（按需发现）与 CLI（沙箱并发过滤）的优势，同时把嵌套调用锁回权限门禁、并靠追加摘要保住 KV Cache。",
    ],
    trySteps: [
      "在 Tab 1 依次点击「全量混装 (38 项 / 50.5 KB)」->「主聊天阅读 + Code Mode (10 项 / 20.5 KB)」->「目录副会话 (4 项 / 2.7 KB)」，看卡片如何在分区间动态分流。",
      "留意为什么 montree_present、montree_propose_mark 等 UI 身份工具坚持留在顶层，没有被收进沙箱。",
      "切到 Tab 2，把「挂载 Server 数」和「多步排障轮次」滑块往右拉，观察 direct 模式如何呈指数抬升 Token，而 codemode 稳住曲线并亮起 KV Cache 绿灯。",
      "切到 Tab 3 逐帧播放「传统 4 轮平铺 MCP vs Code Mode 沙箱脚本」对照，开启「模拟高危写工具」验证 WASI 桥如何经 NestedToolRunner 回到人工审批，并在底部宿主伪代码点击行高亮讲解。",
    ],
    nextBridge:
      "工具包隔离了、代码沙箱跑起来了，但安全问题来了：既然脚本能在沙箱里一次连调好几个工具，怎么防止模型趁机绕过审批直接删数据？下一关看最后一道防线。",
    focusPerspectives: ["pi", "montree"],
    playgroundTitle: "montree 38 工具活体分流器 + Token 重算仪 + Code Mode 原理与伪代码",
    playgroundHint: "先分流作用域与档位、再重算多轮 Token 曲线，最后在 Tab 3 逐帧对照脚本沙箱与宿主伪代码。",
    sourceAnchors: [
      {
        repo: "montree",
        path: "docs/mcp/architecture.md",
        lineRange: "L24-L59",
        role: "分层目录、UI 身份绑定工具与字节对照边界",
      },
      {
        repo: "montree",
        path: "apps/desktop/electron/services/acp/mcp/codemode-tool.ts",
        lineRange: "L21-L150",
        role: "DIRECT_ONLY_UI_TOOLS 与按文档档位动态裁剪",
      },
      {
        repo: "pi",
        path: "packages/coding-agent/docs/codemode.md",
        lineRange: "L20-L59",
        role: "QuickJS-WASI 全局能力、1 MiB 脚本通道与 store/load",
      },
    ],
    excerpt: {
      id: "montree-layered-catalog",
      title: "montree 克制分层：UI 身份工具与高频直调留顶层，其余进 Code Mode",
      filename: "apps/desktop/electron/services/acp/mcp/codemode-tool.ts",
      sourceRef: "../montree/apps/desktop/electron/services/acp/mcp/codemode-tool.ts#L21-L36",
      language: "typescript",
      code: `/**
 * 交互卡片与提议类工具依赖顶层 MCP 工具身份 (__acpToolCallId)
 * 关联界面卡片与审批操作，因此必须保留在顶层目录。
 */
const DIRECT_ONLY_UI_TOOLS = new Set([
  MONTREE_CODEMODE_TOOL_NAME,
  "montree_present",
  "montree_render_ui",
  "montree_generate_diagram",
  "montree_propose_mark",
  "montree_suggest_chapters",
  "montree_text_propose",
]);

/** 高频单步直读工具保留顶层，同时允许在 Code Mode 脚本中并发编排。 */
const TOP_LEVEL_READ_TOOLS = new Set([
  "montree_read",
  "montree_capture_viewport",
  "montree_get_selection",
]);`,
      callouts: [
        {
          id: "ui-identity",
          label: "UI 身份工具不进沙箱",
          explanation: "卡片展示和修改提议需要顶层独立 toolCallId 绑定审阅 Diff 与用户按钮，不能被脚本吞掉调用身份。",
          highlightLines: [5, 6, 7, 8, 9, 10, 11, 12],
        },
        {
          id: "high-freq-direct",
          label: "高频直达保留零绕弯",
          explanation: "读正文、取选区、截视口保留顶层一步直调，避免简单任务也要多一次写脚本开销。",
          highlightLines: [16, 17, 18, 19, 20],
        },
      ],
    },
    lectureMarkdown: `### 读懂上下文膨胀的本质与 Code Mode 五大解药

1. **为什么 MCP 会被质疑，\`Skills + CLI\` 又卡在哪里？**
   - 任何直给模型的工具，都要把描述和 JSON Schema 打包塞进输入上下文；如果多步任务每步都把原始 JSON 吐回对话历史，总消耗会按 \`O(N^2)\` 滚雪球。
   - 社区一度流行「删掉 MCP，改用 \`SKILL.md\` 说明书 + \`bash\` 调 CLI」，靠管道过滤省掉大量上下文；但 \`bash\` 权限太粗，也无法安全触达桌面端实时选区、可视化卡片审批或托管 OAuth 登录。
2. **\`montree\` 实测的两级瘦身（38 工具 / 50.5 KB -> 按需极简）**
   - **第一级按任务作用域隔离**：主聊天 \`montree\`（33 项 / 46.9 KB）、目录制作 \`montree-toc\`（4 项 / 2.7 KB）、翻译 \`translation\`（1 项 / 0.9 KB）。
   - **第二级按文档档位 + Code Mode 分流**：主聊天在阅读模式开启只读 Code Mode 后，顶层直降到 **10 项 / 20.5 KB**（工具数少 70%、字节少 56%）；且高频读取与绑定界面卡片的 UI 工具**刻意留在顶层**，不搞一刀切。
   - **严谨提醒**：目录字节减少不等于等比例降 Token 或提速，真正收益在于**压低常驻 Schema + 把中间数据锁死在沙箱里**。
3. **\`pi\` 的 KV Cache 保护与状态外置**
   - 后台 MCP Server 陆续连上时，\`pi\` 不修改前面的 \`tools\` 声明，而是向对话流追加摘要段落，护住推理端的 Prompt Cache；\`store()\` / \`load()\` 则把游标与 ID 列表外置到会话树分支里。`,
  },
  {
    id: 5,
    slug: "capability-stack-and-security",
    shortTitle: "能力栈与安全",
    title: "模块 5：四层能力栈收束、安全边界与衍生专题预告",
    timeRange: "105-120 min",
    durationMinutes: 15,
    phaseLabel: "第六站 · 全景收官",
    coreQuestion: "Function Calling、原生注入、MCP、Plugin 市场怎么选型？多层权限防线怎么才算滴水不漏？",
    whyHere:
      "走完全程后，很多初学者最容易把“插件市场、MCP、Function Calling”混为一谈，也常以为只要给沙箱开了个口就万事大吉。这一关把整张全景图拼严实，并把安全边界焊死。",
    analogy:
      "Function Calling 是发动机，原生注入是自家改装件，MCP 是跨品牌通用接口标准，而官方 Plugin 市场则是把接口、说明书和售后认证一起打包卖的 4S 店套装。",
    summary:
      "收束四层能力栈对照图，走读 OAuth 2.1 与 pi/montree 双层防绕过门禁矩阵，回放真实生产日志并引出两大独立衍生专题。",
    evolutionStages: [
      {
        stage: "阶段 1：把各类扩展概念混为一谈",
        problem: "分不清 Function Calling、原生扩展、MCP、官方 Plugin 市场的区别，选型盲从。",
        solution: "建立“模型引擎 -> 单宿主直连 -> 跨宿主协议 -> 分发打包层”四层心智。",
      },
      {
        stage: "阶段 2：单跳安全假象",
        problem: "只检查第一跳工具入口，相信服务端宣称的 readOnlyHint，或让沙箱脚本直调 execute()。",
        solution: "看似加了锁，实则嵌套脚本与越权作用域一碰就穿。",
      },
      {
        stage: "阶段 3：双层解耦门禁 + OAuth 2.1 标准认证",
        problem: "即使开启 Code Mode 批量编排，也必须保证每条嵌套调用都经由宿主审批与作用域隔离。",
        solution: "NestedToolRunner 回流统一门禁 + ACP/Codemode 双锁解耦 + PKCE 并发刷新锁。",
      },
    ],
    guidingQuestions: [
      {
        question: "现在各种智能体的官方 Plugin 市场，本质到底是 MCP 还是 Function Calling？",
        answer: "官方 Plugin 市场通常是一个“全家桶分发包”，而不是单一技术：里面往往同时打包了 1 个或多个 MCP Server（供跨进程安全调用）、SKILL.md 使用指南（按需提示词）、生命周期 Hooks，以及托管好的 OAuth 凭据。但无论上层怎么打包，落到底层跑大模型 API 时，依然全部收敛为宿主拼装好的 Function Calling。",
      },
      {
        question: "开启 Code Mode 让 AI 自己写代码连续调好几个工具，怎么防止它趁机绕过人工审批？",
        answer: "绝不允许沙箱内的脚本直接调用底层的 tool.execute()！在 pi 里，沙箱发起的每一次嵌套工具调用都必须经由 NestedToolRunner 重新喂回 Agent 统一的 runToolCall / beforeToolCall 审批管线；在 montree 里，则把“外层审批”与“内层 Code Mode 允许范围”彻底解耦。",
      },
      {
        question: "学完这套主线课程之后，还有哪些硬核细节值得单独开专题深挖？",
        answer: "两大独立衍生专题正好接棒：专题 A 讲透 Agent Loop 内部的双层循环、Steering 消息插队与长对话自动压缩（Compaction）；专题 B 对比 QuickJS-WASI 代码沙箱与 Docker / Micro-VM 等系统级容器安全边界。",
      },
    ],
    takeaways: [
      "选型口诀：单宿主重内存/UI 交互 -> 原生扩展；跨宿主/跨语言隔离复用 -> MCP；一键安装完整体验 -> 官方 Plugin 包（MCP + Skills + Hooks）。",
      "幂等红线：读取 Resource 遇 408/429/5xx 可自动重试；tools/call 可能带来副作用，绝不自动重试。",
      "权限不能只守第一跳：pi 沙箱内部调工具必须经过 runToolCall() 走回统一门禁；montree 把 ACP 审批范围与 Code Mode 编排范围完全解耦。",
    ],
    trySteps: [
      "先看顶部的「四层能力栈交互图」，厘清 Function Calling、原生扩展、MCP 与官方 Plugin 的各自边界。",
      "点击 OAuth 2.1 六步步进器，看远端 HTTP MCP 如何在 401 后完成 PKCE 授权与并发刷新锁保护。",
      "在「双层权限发光路径矩阵」里把 pi 切到「假设直接调 tool.execute()（危险绕过）」对比「走 runToolCall 门禁」，或者试试在翻译作用域强行读取工作区，看拦截红灯如何亮起。",
    ],
    nextBridge:
      "恭喜通关！想继续深挖“Agent 内部双层循环、消息插队与自动摘要压缩”或“QuickJS-WASI 与 Docker / Micro-VM 沙箱安全对比”，可继续关注后续两大独立专题。",
    focusPerspectives: ["pi", "montree"],
    playgroundTitle: "四层能力栈 + OAuth 2.1 步进机 + 双层权限发光路径矩阵",
    playgroundHint: "切换权限开关并发射测试请求，观察请求链路每一跳是放行、弹窗审批还是被门禁红灯拦截。",
    sourceAnchors: [
      {
        repo: "pi",
        path: "packages/agent/examples/mcp-codemode/main.ts",
        lineRange: "L1-L55",
        role: "50 行端到端 MCP + Codemode + NestedToolRunner 闭环",
      },
      {
        repo: "montree",
        path: "apps/desktop/electron/services/acp/acp-connection.ts",
        lineRange: "L799",
        role: "Antigravity ACP 审批与 Code Mode 范围双开关解耦",
      },
      {
        repo: "montree",
        path: "docs/mcp/architecture.md",
        lineRange: "L81-L85",
        role: "2026-12-02 Antigravity 新会话实测调用链日志",
      },
    ],
    excerpt: {
      id: "nested-tool-runner",
      title: "pi 防绕过关键一跳：沙箱内嵌套调用必须经 runToolCall 走回统一门禁",
      filename: "packages/agent/examples/mcp-codemode/main.ts",
      sourceRef: "../pi/packages/agent/examples/mcp-codemode/main.ts",
      language: "typescript",
      code: `// 沙箱内脚本调用 tools.<name>(args) 时，绝不允许直接调用 tool.execute()
const nestedRunner = createNestedToolRunner(agent);

const codemodeTool = createCodemodeTool(
  () => mcpTools,
  async (toolCall, parentSignal) => {
    // 携带 parentToolCallId 走回 Agent 统一管线
    // 确保参数校验、beforeToolCall 审批门禁与 afterToolCall 截断全部生效
    return nestedRunner(toolCall, { signal: parentSignal });
  },
);

try {
  await agent.prompt("Inspect mcp-lab health and list recent errors.");
} finally {
  await mcpClient.close(); // 回收子进程组，防止孤儿进程残留
}`,
      callouts: [
        {
          id: "nested-gate",
          label: "沙箱嵌套调用不绕过门禁",
          explanation: "通过 nestedRunner 将脚本内部发出的每次工具调用重新送入统一的 beforeToolCall 审批与校验管线。",
          highlightLines: [2, 6, 7, 8, 9],
        },
        {
          id: "process-cleanup",
          label: "finally 回收整个进程组",
          explanation: "对话结束无论成功或异常，关闭传输并按 POSIX 进程组清理外部子进程。",
          highlightLines: [14, 15, 16, 17],
        },
      ],
    },
    lectureMarkdown: `### 全景收束与安全底线

1. **四层能力栈不要混为一谈**
   - **底层模型接口**：Function Calling（模型唯一认识的 \`tools\` 数组）；
   - **单宿主原生层**：\`pi.registerTool()\`，开发最快、贴近内存和 UI；
   - **跨宿主协议层**：MCP（进程隔离、跨语言复用，靠命名空间与 Code Mode 解决膨胀）；
   - **生态分发层**：官方插件市场 Plugin（把 MCP Server + \`SKILL.md\` 说明书 + Hooks + 托管认证打包分发）。
2. **双层权限防线（不能只守第一跳）**
   - 服务端在 MCP 定义里写的 \`readOnlyHint\` **只是提示，不是授权**；
   - \`pi\` 通过 \`createNestedToolRunner\` 把沙箱里发出的每次嵌套调用重新送回 \`beforeToolCall\` 门禁；\`montree\` 则把「Antigravity 外层审批范围」与「Code Mode 内层沙箱可编排工具范围（\`read-only\` / \`full\` / \`off\`）」彻底解耦，并限制 QuickJS 128 MiB 内存与最多 2 个并发 worker。
3. **两大独立衍生专题预告**
   - **专题 A：Agent Loop 与运行时状态机**（双层循环、Steering/Follow-up 排队、Compaction 上下文压缩、树形分支存储）。
   - **专题 B：代码级沙箱 vs 系统级沙箱**（QuickJS-WASI 对比 Docker / Docker Sandboxes / OpenShell / Gondolin Micro-VM）。`,
  },
];
