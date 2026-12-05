export interface ExposedToolRow {
  readonly exposedName: string;
  readonly rawTool: string;
  readonly serverId: string;
  readonly status: "ok" | "overwritten" | "hashed";
  readonly note: string;
}

export interface ClientNamespaceSimulation {
  readonly exposedTools: readonly ExposedToolRow[];
  readonly routingOutcome: {
    readonly ok: boolean;
    readonly invokedName: string;
    readonly targetServer: string;
    readonly summary: string;
  };
  readonly collisionDetail: string;
}

export interface NamespaceTaskOption {
  readonly id: "main-reading" | "pdf-toc" | "inline-translate";
  readonly label: string;
  readonly prompt: string;
  readonly matchedScopeId: "montree" | "montree-toc" | "translation";
}

export interface WorkbenchScopeSpec {
  readonly id: "montree" | "montree-toc" | "translation";
  readonly title: string;
  readonly badge: string;
  readonly visibleTools: readonly string[];
  readonly visibleSummary: string;
  readonly leakRiskIfExposed: string;
}

export interface WindowIsolationSpec {
  readonly id: "shared-port" | "per-window-pipe";
  readonly title: string;
  readonly ok: boolean;
  readonly windowAPipe: string;
  readonly windowBPipe: string;
  readonly wslNote: string;
  readonly outcome: string;
}

export interface NamespaceBeginnerRule {
  readonly num: string;
  readonly title: string;
  readonly badExample: string;
  readonly goodExample: string;
  readonly rationale: string;
}

export function simulateClientNamespaceRouting(input: {
  readonly includeGitlab: boolean;
  readonly includeHyphenCollision: boolean;
  readonly namespaceEnabled: boolean;
}): ClientNamespaceSimulation {
  const { includeGitlab, includeHyphenCollision, namespaceEnabled } = input;
  const exposedTools: ExposedToolRow[] = [];

  if (!namespaceEnabled) {
    exposedTools.push({
      exposedName: "create_issue",
      rawTool: "create_issue",
      serverId: includeGitlab ? "gitlab (覆盖了 github!)" : "github",
      status: includeGitlab ? "overwritten" : "ok",
      note: includeGitlab
        ? "GitLab 后连入，同名 create_issue 直接把 GitHub 的注册项覆盖掉！"
        : "目前只有 GitHub 一家，暂未发生冲突。",
    });
    exposedTools.push({
      exposedName: "list_prs",
      rawTool: "list_prs",
      serverId: includeGitlab ? "gitlab (覆盖了 github!)" : "github",
      status: includeGitlab ? "overwritten" : "ok",
      note: includeGitlab
        ? "同名 list_prs 同样撞车，模型无法区分想查哪个仓库。"
        : "只有 GitHub 时可正常区分。",
    });

    if (includeHyphenCollision) {
      exposedTools.push({
        exposedName: "query",
        rawTool: "query",
        serverId: "my_db (覆盖了 my-db!)",
        status: "overwritten",
        note: "未开启命名空间时，连多台数据库的 query 也会直接互盖。",
      });
    }

    return {
      exposedTools,
      routingOutcome: includeGitlab
        ? {
            ok: false,
            invokedName: "create_issue",
            targetServer: "gitlab (错调!)",
            summary:
              "模型意图提给 GitHub 的 Bug Issue，结果发进了 GitLab 仓库——因为后连接的 GitLab MCP 覆盖了同名 create_issue。",
          }
        : {
            ok: true,
            invokedName: "create_issue",
            targetServer: "github",
            summary: "单 Server 场景下暂时命中 GitHub，但一旦接入第二个同领域 MCP 就会立刻撞车。",
          },
      collisionDetail: includeGitlab
        ? "危险撞车：两个 MCP Server 都导出了 create_issue，扁平全局注册表发生静默覆盖。"
        : "尚未接入第二个同领域 MCP Server；尝试打开左侧「同时挂载 GitLab MCP」开关观察撞车。",
    };
  }

  exposedTools.push(
    {
      exposedName: "mcp__github__create_issue",
      rawTool: "create_issue",
      serverId: "github",
      status: "ok",
      note: "前缀清楚写明归属 github Server，模型与宿主路由不会混淆。",
    },
    {
      exposedName: "mcp__github__list_prs",
      rawTool: "list_prs",
      serverId: "github",
      status: "ok",
      note: "同上，隶属 github 命名空间。",
    },
  );

  if (includeGitlab) {
    exposedTools.push(
      {
        exposedName: "mcp__gitlab__create_issue",
        rawTool: "create_issue",
        serverId: "gitlab",
        status: "ok",
        note: "独立前缀 mcp__gitlab__* 与 GitHub 共存不覆盖。",
      },
      {
        exposedName: "mcp__gitlab__list_prs",
        rawTool: "list_prs",
        serverId: "gitlab",
        status: "ok",
        note: "各自走各的通道。",
      },
    );
  }

  if (includeHyphenCollision) {
    exposedTools.push(
      {
        exposedName: "mcp__my_db__query",
        rawTool: "query",
        serverId: "my-db (连字符归一为 _)",
        status: "ok",
        note: "为满足函数标识规范，连字符 - 会先归一化为下划线 _。",
      },
      {
        exposedName: "mcp__my_db_3a91c04f__query",
        rawTool: "query",
        serverId: "my_db (触发 8 位防碰撞哈希)",
        status: "hashed",
        note: "检测到 my-db 与 my_db 归一后撞车！pi 自动追加 8 位短哈希避免后者覆盖前者。",
      },
    );
  }

  return {
    exposedTools,
    routingOutcome: {
      ok: true,
      invokedName: "mcp__github__create_issue",
      targetServer: "github",
      summary: includeHyphenCollision
        ? "GitHub/GitLab 精准分流，且连字符归一撞车 my-db / my_db 也被 8 位哈希自动保住。"
        : "模型精确选出 mcp__github__create_issue，宿主路由直达 GitHub MCP，GitLab 互不干扰。",
    },
    collisionDetail: includeHyphenCollision
      ? "边界防御生效：my-db 和 my_db 归一化后同样叫 my_db，pi 追加 8 位哈希后缀防止二次碰撞。"
      : "所有工具名按 mcp__<server>__<tool> 分隔：模型看名字就知道选哪家服务，宿主也不会误路由。",
  };
}

export const NAMESPACE_TASKS: readonly NamespaceTaskOption[] = [
  {
    id: "inline-translate",
    label: "需求 A：划词翻译（只把选段译成中文）",
    prompt: "用户选中一段英文段落点击「翻译」，只需把译文流式输出回原文下方。",
    matchedScopeId: "translation",
  },
  {
    id: "pdf-toc",
    label: "需求 B：扫描版 PDF 目录识别助手",
    prompt: "帮这本扫描 PDF 提取 1-3 级章节目录并写入目录草稿列表。",
    matchedScopeId: "montree-toc",
  },
  {
    id: "main-reading",
    label: "需求 C：主阅读窗精读提问与做标注",
    prompt: "结合第 3 章正文与我的选区回答问题，并提议一条高亮标注供我确认。",
    matchedScopeId: "montree",
  },
];

export const WORKBENCH_SCOPES: readonly WorkbenchScopeSpec[] = [
  {
    id: "montree",
    title: "工作台 1：主聊天作用域 (montree)",
    badge: "33 项 (Code Mode 压到 10 项 / 20.5 KB)",
    visibleTools: [
      "montree_read",
      "montree_get_selection",
      "montree_propose_mark",
      "montree_codemode",
    ],
    visibleSummary: "仅挂载当前打开书页的阅读、引导与交互卡片工具。",
    leakRiskIfExposed: "若硬塞给翻译弹窗或目录助手，模型会误调全文读取或弹标注审批卡。",
  },
  {
    id: "montree-toc",
    title: "工作台 2：目录制作作用域 (montree-toc)",
    badge: "仅 4 项 / 2.7 KB",
    visibleTools: [
      "toc_list_draft",
      "toc_replace_all",
      "toc_upsert_entries",
      "toc_delete_entries",
    ],
    visibleSummary: "严格限定为目录草稿表增删改查，完全屏蔽正文写改与弹窗工具。",
    leakRiskIfExposed: "若放进主聊天平铺，普通阅读对话每次开场都要多背 4 个目录专用工具 Schema。",
  },
  {
    id: "translation",
    title: "工作台 3：划词翻译作用域 (translation)",
    badge: "仅 1 项 / 0.9 KB",
    visibleTools: ["montree_translation_emit"],
    visibleSummary: "除了流式提交译文之外没有任何读写权限，连工作区文件都不准碰。",
    leakRiskIfExposed: "若翻译会话误接主工具集，提示词注入或误判时就可能读走用户本地其他文档。",
  },
];

export const WINDOW_ISOLATION_COMPARISON: Record<
  WindowIsolationSpec["id"],
  WindowIsolationSpec
> = {
  "shared-port": {
    id: "shared-port",
    title: "反例：所有桌面窗口共用全局端口 (127.0.0.1:4321)",
    ok: false,
    windowAPipe: "http://127.0.0.1:4321/mcp (无窗口身份隔离)",
    windowBPipe: "http://127.0.0.1:4321/mcp (与窗口 A 撞在同一端口)",
    wslNote: "若无连接令牌，本地任意同机进程都可能蹭连全局监听端口。",
    outcome: "危险串台：在窗口 A 问「总结当前选区」，请求可能误读到最后激活的窗口 B《notes.md》选区！",
  },
  "per-window-pipe": {
    id: "per-window-pipe",
    title: "正解：每窗口独立 Named Pipe / Unix Socket + 24B 随机令牌",
    ok: true,
    windowAPipe: "\\\\.\\pipe\\montree-winA-9f1a (5s 首行令牌校验)",
    windowBPipe: "\\\\.\\pipe\\montree-winB-c40e (窗口关闭即自动销毁)",
    wslNote: "Windows + WSL 场景用 WSLENV=MONTREE_MCP_PIPE/u 自动把通道与凭据透传进 WSL 子系统。",
    outcome: "零串台：窗口 A 与窗口 B 在系统内核管道层就彼此不可见，即使同时问「当前选区」也各读各的。",
  },
};

export const NAMESPACE_BEGINNER_RULES: readonly NamespaceBeginnerRule[] = [
  {
    num: "口诀 1",
    title: "起名用 <动词>_<名词>，避开内置词",
    badExample: "read / exec / run / query",
    goodExample: "query_lab_logs / get_lab_health",
    rationale: "不要和宿主的 read、write、bash 抢名字，让模型一看名字就知道这个工具归谁管、干什么用。",
  },
  {
    num: "口诀 2",
    title: "按任务界面拆独立作用域",
    badExample: "1 个全局 MCP 塞进 38 个业务工具",
    goodExample: "主聊天 / 目录助手(4) / 翻译(1) 各用独立 Server",
    rationale: "专病专治，翻译框看不见写文件工具，既降低误选率，也直接把开场 Schema Token 砍半以上。",
  },
  {
    num: "口诀 3",
    title: "读 / 写 / 高危运维分空间设门禁",
    badExample: "读写混合放进同一无审批脚本通道",
    goodExample: "只读自动放行 + 写入单独过 permission-gate",
    rationale: "客户端命名空间 mcp__<server>__* 解决重名路由；再配合前缀分级策略给写操作挂人工审批。",
  },
];
