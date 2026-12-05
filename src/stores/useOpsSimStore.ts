import { create } from "zustand";

export type OpsLogLevel = "info" | "warn" | "error";

export type OpsRemediationAction =
  | "reset_fault"
  | "clear_cache"
  | "toggle_maintenance";

export interface OpsLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly level: OpsLogLevel;
  readonly route: string;
  readonly statusCode: number;
  readonly durationMs: number;
  readonly message: string;
}

export interface OpsHealthSnapshot {
  readonly source: "local-bun" | "offline-sim";
  readonly status: "healthy" | "degraded" | "outage";
  readonly uptimeSeconds: number;
  readonly memoryRssMb: number;
  readonly heapUsedMb: number;
  readonly p95LatencyMs: number;
  readonly errorRatePercent: number;
  readonly activeFaults: {
    readonly error503: boolean;
    readonly slowQuery: boolean;
    readonly cacheBloat: boolean;
    readonly maintenanceMode: boolean;
  };
  readonly latencySeries: readonly number[];
  readonly recentLogs: readonly OpsLogEntry[];
}

interface OpsSimStoreState {
  error503: boolean;
  slowQuery: boolean;
  cacheBloat: boolean;
  maintenanceMode: boolean;
  tickCount: number;
  logs: OpsLogEntry[];
  setFault: (
    fault: "error503" | "slowQuery" | "cacheBloat" | "maintenanceMode",
    enabled: boolean,
  ) => void;
  applyRemediation: (action: OpsRemediationAction, reason: string) => string;
  getSnapshot: () => OpsHealthSnapshot;
}

function nowTimeLabel(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function createLogEntry(
  level: OpsLogLevel,
  route: string,
  statusCode: number,
  durationMs: number,
  message: string,
): OpsLogEntry {
  return {
    id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowTimeLabel(),
    level,
    route,
    statusCode,
    durationMs,
    message,
  };
}

const INITIAL_LOGS: OpsLogEntry[] = [
  {
    id: "sim-1",
    timestamp: "12:15:02",
    level: "info",
    route: "/api/lab/health",
    statusCode: 200,
    durationMs: 12,
    message: "Telemetry heartbeat OK",
  },
  {
    id: "sim-2",
    timestamp: "12:15:18",
    level: "info",
    route: "/api/lab/trace",
    statusCode: 200,
    durationMs: 24,
    message: "Loaded 2026-07-28 stateless discovery fixture",
  },
  {
    id: "sim-3",
    timestamp: "12:15:34",
    level: "info",
    route: "/api/lab/catalog",
    statusCode: 200,
    durationMs: 19,
    message: "Catalog byte stats computed (montree 38 tools / 3 scopes)",
  },
];

export const useOpsSimStore = create<OpsSimStoreState>((set, get) => ({
  error503: false,
  slowQuery: false,
  cacheBloat: false,
  maintenanceMode: false,
  tickCount: 0,
  logs: INITIAL_LOGS,

  setFault: (fault, enabled) =>
    set((state) => {
      const next = {
        ...state,
        [fault]: enabled,
        tickCount: state.tickCount + 1,
      };
      const entry: OpsLogEntry = {
        id: `sim-${Date.now()}-${state.tickCount}`,
        timestamp: nowTimeLabel(),
        level: enabled ? (fault === "error503" ? "error" : "warn") : "info",
        route:
          fault === "error503"
            ? "/api/lab/trace"
            : fault === "slowQuery"
              ? "/api/lab/logs"
              : "/api/lab/health",
        statusCode: enabled && fault === "error503" ? 503 : 200,
        durationMs: enabled && fault === "slowQuery" ? 1540 : 18,
        message: enabled
          ? `Fault injected: ${fault} activated by operator`
          : `Fault cleared: ${fault} restored to baseline`,
      };
      return {
        ...next,
        logs: [entry, ...state.logs].slice(0, 20),
      };
    }),

  applyRemediation: (action, reason) => {
    const state = get();
    switch (action) {
      case "reset_fault":
        set({
          error503: false,
          slowQuery: false,
          cacheBloat: false,
          logs: [
            createLogEntry(
              "info",
              "/api/ops/remediate",
              200,
              14,
              `Remediation reset_fault executed (${reason})`,
            ),
            ...state.logs,
          ].slice(0, 20),
        });
        return "All injected faults cleared; service returned to healthy.";
      case "clear_cache":
        set({
          cacheBloat: false,
          logs: [
            createLogEntry(
              "info",
              "/api/ops/remediate",
              200,
              22,
              `Cache cleared (${reason})`,
            ),
            ...state.logs,
          ].slice(0, 20),
        });
        return "In-memory trace cache purged; heap pressure released.";
      case "toggle_maintenance": {
        const nextMode = !state.maintenanceMode;
        set({
          maintenanceMode: nextMode,
          logs: [
            createLogEntry(
              nextMode ? "warn" : "info",
              "/api/ops/remediate",
              200,
              9,
              `Maintenance mode ${nextMode ? "enabled" : "disabled"} (${reason})`,
            ),
            ...state.logs,
          ].slice(0, 20),
        });
        return `Maintenance mode is now ${nextMode ? "ON" : "OFF"}.`;
      }
      default: {
        const exhaustive: never = action;
        return `Unknown action: ${String(exhaustive)}`;
      }
    }
  },

  getSnapshot: () => {
    const s = get();
    const status: OpsHealthSnapshot["status"] = s.error503
      ? "outage"
      : s.slowQuery || s.cacheBloat || s.maintenanceMode
        ? "degraded"
        : "healthy";
    const baseLatency = s.slowQuery ? 1520 : 22;
    const latencySeries = [
      18,
      21,
      19,
      24,
      20,
      s.slowQuery ? 640 : 21,
      s.slowQuery ? 1480 : 23,
      baseLatency,
    ];
    return {
      source: "offline-sim",
      status,
      uptimeSeconds: 420 + s.tickCount * 5,
      memoryRssMb: s.cacheBloat ? 412 : 68,
      heapUsedMb: s.cacheBloat ? 318 : 31,
      p95LatencyMs: baseLatency,
      errorRatePercent: s.error503 ? 37.5 : 0,
      activeFaults: {
        error503: s.error503,
        slowQuery: s.slowQuery,
        cacheBloat: s.cacheBloat,
        maintenanceMode: s.maintenanceMode,
      },
      latencySeries,
      recentLogs: s.logs,
    };
  },
}));
