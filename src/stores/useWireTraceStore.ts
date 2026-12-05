import { create } from "zustand";
import { buildOpsUrl, resolveOpsApiBase } from "@/lib/opsApiBase";
import { redactForDisplay, type WireTraceRecord } from "@/lib/redact";

type TraceStreamMessage =
  | { readonly type: "snapshot"; readonly traces: readonly WireTraceRecord[] }
  | { readonly type: "trace"; readonly record: WireTraceRecord }
  | { readonly type: "clear" };

interface WireTraceStoreState {
  traces: readonly WireTraceRecord[];
  connectedLiveStream: boolean;
  pushLocalTrace: (
    input: Omit<WireTraceRecord, "id" | "timestamp">,
  ) => WireTraceRecord;
  clearTraces: () => Promise<void>;
  startLiveTraceStream: () => () => void;
}

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

let activeEventSource: EventSource | null = null;
let subscriberRefs = 0;

export const useWireTraceStore = create<WireTraceStoreState>((set) => ({
  traces: [],
  connectedLiveStream: false,

  pushLocalTrace: (input) => {
    const record: WireTraceRecord = {
      ...input,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTimeLabel(),
      requestPayload:
        input.requestPayload !== undefined
          ? redactForDisplay(input.requestPayload)
          : undefined,
      responsePayload:
        input.responsePayload !== undefined
          ? redactForDisplay(input.responsePayload)
          : undefined,
    };
    set((state) => ({
      traces: [record, ...state.traces].slice(0, 60),
    }));
    return record;
  },

  clearTraces: async () => {
    set({ traces: [] });
    const base = await resolveOpsApiBase();
    if (base === null) return;
    try {
      await fetch(buildOpsUrl(base, "/api/traces/clear"), { method: "POST" });
    } catch {
      // Offline mode already cleared local array
    }
  },

  startLiveTraceStream: () => {
    subscriberRefs += 1;
    let disposed = false;

    if (!activeEventSource) {
      void resolveOpsApiBase().then((base) => {
        if (disposed || subscriberRefs === 0 || base === null || activeEventSource) {
          return;
        }
        const source = new EventSource(buildOpsUrl(base, "/api/traces/events"));
        activeEventSource = source;

        source.onopen = () => {
          set({ connectedLiveStream: true });
        };

        source.onerror = () => {
          set({ connectedLiveStream: false });
        };

        source.onmessage = (event) => {
          let parsed: TraceStreamMessage;
          try {
            parsed = JSON.parse(event.data) as TraceStreamMessage;
          } catch {
            return;
          }

          switch (parsed.type) {
            case "snapshot":
              set((state) => ({
                traces:
                  parsed.traces.length > 0
                    ? parsed.traces.slice(0, 60)
                    : state.traces,
                connectedLiveStream: true,
              }));
              return;
            case "trace":
              set((state) => {
                const deduped = state.traces.filter((t) => t.id !== parsed.record.id);
                return {
                  traces: [parsed.record, ...deduped].slice(0, 60),
                  connectedLiveStream: true,
                };
              });
              return;
            case "clear":
              set({ traces: [] });
              return;
            default:
              return;
          }
        };
      });
    }

    return () => {
      disposed = true;
      subscriberRefs = Math.max(0, subscriberRefs - 1);
      if (subscriberRefs === 0 && activeEventSource) {
        activeEventSource.close();
        activeEventSource = null;
        set({ connectedLiveStream: false });
      }
    };
  },
}));
