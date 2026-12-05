import { create } from "zustand";
import { buildOpsUrl, resolveOpsApiBase } from "@/lib/opsApiBase";
import { useWireTraceStore } from "@/stores/useWireTraceStore";

export type LabToolId = "get_lab_health" | "query_lab_logs" | "run_lab_remediation";
export type InjectionProtocolMode = "native-fc" | "mcp-stdio";
export type ToolPresetKind = "none" | "readonly" | "full";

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

function isLabToolId(value: unknown): value is LabToolId {
  return (
    value === "get_lab_health" ||
    value === "query_lab_logs" ||
    value === "run_lab_remediation"
  );
}

interface ToolInjectionStoreState {
  enabledTools: readonly LabToolId[];
  protocolMode: InjectionProtocolMode;
  syncing: boolean;
  lastSyncedSource: "local-bun" | "offline-sim";
  toggleTool: (id: LabToolId) => Promise<void>;
  applyPreset: (preset: ToolPresetKind) => Promise<void>;
  setProtocolMode: (mode: InjectionProtocolMode) => void;
  hydrateFromServer: () => Promise<void>;
}

async function syncToolConfigToServer(
  nextTools: readonly LabToolId[],
  protocolMode: InjectionProtocolMode,
  set: (partial: Partial<ToolInjectionStoreState>) => void,
): Promise<void> {
  set({ syncing: true });
  const base = await resolveOpsApiBase();
  if (base === null) {
    set({ syncing: false, lastSyncedSource: "offline-sim" });
    const declaredNames = nextTools.map((id) =>
      protocolMode === "mcp-stdio" ? `mcp__lab_ops__${id}` : id,
    );
    useWireTraceStore.getState().pushLocalTrace({
      mode: "sim-offline",
      kind: "injection-change",
      status: "success",
      title: `动态更新工具注入集合（当前开启 ${nextTools.length}/3 项）`,
      toolLabel: "pi.setActiveTools",
      meta: `${nextTools.length}/3 active`,
      activeTools: declaredNames,
      requestPayload: {
        hook: "before_agent_start",
        protocolMode,
        enabledTools: nextTools,
      },
      responsePayload: {
        activeToolsDeclaredToModel: declaredNames,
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
      body: JSON.stringify({ enabledTools: nextTools }),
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
  enabledTools: ["get_lab_health", "query_lab_logs", "run_lab_remediation"],
  protocolMode: "native-fc",
  syncing: false,
  lastSyncedSource: "offline-sim",

  toggleTool: async (id) => {
    const current = get().enabledTools;
    const exists = current.includes(id);
    const next = exists
      ? current.filter((item) => item !== id)
      : [...current, id];
    set({ enabledTools: next });
    await syncToolConfigToServer(next, get().protocolMode, set);
  },

  applyPreset: async (preset) => {
    let next: readonly LabToolId[];
    switch (preset) {
      case "none":
        next = [];
        break;
      case "readonly":
        next = ["get_lab_health", "query_lab_logs"];
        break;
      case "full":
        next = ["get_lab_health", "query_lab_logs", "run_lab_remediation"];
        break;
      default: {
        const exhaustive: never = preset;
        next = exhaustive;
      }
    }
    set({ enabledTools: next });
    await syncToolConfigToServer(next, get().protocolMode, set);
  },

  setProtocolMode: (protocolMode) => set({ protocolMode }),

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
      const data = (await res.json()) as { readonly enabledTools?: unknown };
      if (!Array.isArray(data.enabledTools)) return;
      const valid = data.enabledTools.filter(isLabToolId);
      set({ enabledTools: valid, lastSyncedSource: "local-bun" });
    } catch {
      set({ lastSyncedSource: "offline-sim" });
    } finally {
      window.clearTimeout(timer);
    }
  },
}));
