import { create } from "zustand";
import { buildOpsUrl, resolveOpsApiBase } from "@/lib/opsApiBase";
import { useWireTraceStore } from "@/stores/useWireTraceStore";

export type LabToolId = "get_lab_health" | "query_lab_logs" | "run_lab_remediation";
export type ToolGroupKind = "native" | "mcp";
export type ToolPresetKind = "builtin-only" | "native-only" | "mcp-only" | "both";

export interface LabToolMeta {
  readonly id: LabToolId;
  readonly nativeName: string;
  readonly mcpName: string;
  readonly summary: string;
  readonly mutating: boolean;
  readonly parametersSchema: Record<string, unknown>;
}

export const LAB_TOOL_CATALOG: readonly LabToolMeta[] = [
  {
    id: "get_lab_health",
    nativeName: "get_lab_health",
    mcpName: "mcp__lab_ops__get_lab_health",
    summary: "读取站点实时健康、P95 延迟与内存指标（只读）",
    mutating: false,
    parametersSchema: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false,
    },
  },
  {
    id: "query_lab_logs",
    nativeName: "query_lab_logs",
    mcpName: "mcp__lab_ops__query_lab_logs",
    summary: "按级别、路由与条数过滤近期运维日志（只读）",
    mutating: false,
    parametersSchema: {
      type: "object",
      properties: {
        level: { type: "string", enum: ["info", "warn", "error"] },
        route: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    id: "run_lab_remediation",
    nativeName: "run_lab_remediation",
    mcpName: "mcp__lab_ops__run_lab_remediation",
    summary: "执行故障清除或清缓存（带副作用，受人工门禁拦截）",
    mutating: true,
    parametersSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["reset_fault", "clear_cache", "toggle_maintenance"],
        },
        reason: { type: "string" },
      },
      required: ["action", "reason"],
      additionalProperties: false,
    },
  },
];

const ALL_IDS: readonly LabToolId[] = [
  "get_lab_health",
  "query_lab_logs",
  "run_lab_remediation",
];

function isLabToolId(value: unknown): value is LabToolId {
  return (
    value === "get_lab_health" ||
    value === "query_lab_logs" ||
    value === "run_lab_remediation"
  );
}

interface ToolInjectionStoreState {
  nativeTools: readonly LabToolId[];
  mcpTools: readonly LabToolId[];
  syncing: boolean;
  lastSyncedSource: "local-bun" | "offline-sim";
  toggleNativeTool: (id: LabToolId) => Promise<void>;
  toggleMcpTool: (id: LabToolId) => Promise<void>;
  setGroupTools: (group: ToolGroupKind, tools: readonly LabToolId[]) => Promise<void>;
  applyPreset: (preset: ToolPresetKind) => Promise<void>;
  hydrateFromServer: () => Promise<void>;
}

async function syncDualConfigToServer(
  nativeTools: readonly LabToolId[],
  mcpTools: readonly LabToolId[],
  set: (partial: Partial<ToolInjectionStoreState>) => void,
): Promise<void> {
  set({ syncing: true });
  const base = await resolveOpsApiBase();
  if (base === null) {
    set({ syncing: false, lastSyncedSource: "offline-sim" });
    const mcpPrefixed = mcpTools.map((id) => `mcp__lab_ops__${id}`);
    const mode =
      mcpTools.length > 0 && nativeTools.length === 0
        ? "pi-mcp"
        : nativeTools.length > 0 && mcpTools.length === 0
          ? "pi-native"
          : "pi-live";
    useWireTraceStore.getState().pushLocalTrace({
      mode: mode === "pi-mcp" || mode === "pi-native" ? "sim-offline" : "sim-offline",
      kind: "injection-change",
      status: "success",
      title: `动态工具配置已更新（原生 FC ${nativeTools.length}/3 · MCP ${mcpTools.length}/3）`,
      toolLabel: "pi.setActiveTools",
      meta: `FC ${nativeTools.length} · MCP ${mcpTools.length}`,
      activeTools: [...nativeTools, ...mcpPrefixed],
      requestPayload: {
        hook: "before_agent_start",
        nativeTools,
        mcpTools,
      },
      responsePayload: {
        nativeToolNames: nativeTools,
        mcpToolNames: mcpPrefixed,
      },
    });
    return;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 500);
  try {
    const res = await fetch(buildOpsUrl(base, "/api/ops/tool-config"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nativeTools, mcpTools }),
      signal: controller.signal,
    });
    if (res.ok) {
      set({ syncing: false, lastSyncedSource: "local-bun" });
      return;
    }
    throw new Error(`HTTP ${res.status}`);
  } catch {
    set({ syncing: false, lastSyncedSource: "offline-sim" });
  } finally {
    window.clearTimeout(timer);
  }
}

export const useToolInjectionStore = create<ToolInjectionStoreState>((set, get) => ({
  nativeTools: [...ALL_IDS],
  mcpTools: [],
  syncing: false,
  lastSyncedSource: "offline-sim",

  toggleNativeTool: async (id) => {
    const current = get().nativeTools;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    set({ nativeTools: next });
    await syncDualConfigToServer(next, get().mcpTools, set);
  },

  toggleMcpTool: async (id) => {
    const current = get().mcpTools;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    set({ mcpTools: next });
    await syncDualConfigToServer(get().nativeTools, next, set);
  },

  setGroupTools: async (group, tools) => {
    if (group === "native") {
      set({ nativeTools: tools });
      await syncDualConfigToServer(tools, get().mcpTools, set);
    } else {
      set({ mcpTools: tools });
      await syncDualConfigToServer(get().nativeTools, tools, set);
    }
  },

  applyPreset: async (preset) => {
    let nextNative: readonly LabToolId[];
    let nextMcp: readonly LabToolId[];
    switch (preset) {
      case "builtin-only":
        nextNative = [];
        nextMcp = [];
        break;
      case "native-only":
        nextNative = [...ALL_IDS];
        nextMcp = [];
        break;
      case "mcp-only":
        nextNative = [];
        nextMcp = [...ALL_IDS];
        break;
      case "both":
        nextNative = [...ALL_IDS];
        nextMcp = [...ALL_IDS];
        break;
      default: {
        const exhaustive: never = preset;
        nextNative = exhaustive;
        nextMcp = [];
      }
    }
    set({ nativeTools: nextNative, mcpTools: nextMcp });
    await syncDualConfigToServer(nextNative, nextMcp, set);
  },

  hydrateFromServer: async () => {
    const base = await resolveOpsApiBase();
    if (base === null) {
      set({ lastSyncedSource: "offline-sim" });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 500);
    try {
      const res = await fetch(buildOpsUrl(base, "/api/ops/tool-config"), {
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        readonly nativeTools?: unknown;
        readonly mcpTools?: unknown;
      };
      const validNative = Array.isArray(data.nativeTools)
        ? data.nativeTools.filter(isLabToolId)
        : [...ALL_IDS];
      const validMcp = Array.isArray(data.mcpTools)
        ? data.mcpTools.filter(isLabToolId)
        : [];
      set({
        nativeTools: validNative,
        mcpTools: validMcp,
        lastSyncedSource: "local-bun",
      });
    } catch {
      set({ lastSyncedSource: "offline-sim" });
    } finally {
      window.clearTimeout(timer);
    }
  },
}));
