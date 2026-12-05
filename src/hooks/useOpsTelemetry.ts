import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  buildOpsUrl,
  getBackendMode,
  getCachedOpsApiBase,
  resolveOpsApiBase,
} from "@/lib/opsApiBase";
import {
  type OpsHealthSnapshot,
  type OpsRemediationAction,
  useOpsSimStore,
} from "@/stores/useOpsSimStore";

async function fetchLocalOpsHealth(): Promise<OpsHealthSnapshot | null> {
  const base = await resolveOpsApiBase();
  if (base === null) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 350);
  try {
    const res = await fetch(buildOpsUrl(base, "/api/ops/health"), {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OpsHealthSnapshot;
    return { ...data, source: "local-bun" };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function useOpsTelemetry() {
  const queryClient = useQueryClient();
  const simStore = useOpsSimStore();
  const simSnapshot = simStore.getSnapshot();

  const healthQuery = useQuery<OpsHealthSnapshot | null>({
    queryKey: ["ops-health"],
    queryFn: fetchLocalOpsHealth,
    refetchInterval: 4000,
    retry: false,
    staleTime: 2500,
  });

  const faultMutation = useMutation({
    mutationFn: async (input: {
      fault: "error503" | "slowQuery" | "cacheBloat" | "maintenanceMode";
      enabled: boolean;
    }) => {
      const base = getCachedOpsApiBase() ?? (await resolveOpsApiBase());
      if (base !== null && healthQuery.data?.source === "local-bun") {
        const res = await fetch(buildOpsUrl(base, "/api/ops/fault"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        if (res.ok) return;
      }
      simStore.setFault(input.fault, input.enabled);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ops-health"] });
    },
  });

  const remediationMutation = useMutation({
    mutationFn: async (input: {
      action: OpsRemediationAction;
      reason: string;
    }): Promise<string> => {
      const base = getCachedOpsApiBase() ?? (await resolveOpsApiBase());
      if (base !== null && healthQuery.data?.source === "local-bun") {
        const res = await fetch(buildOpsUrl(base, "/api/ops/remediate"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        if (res.ok) return res.text();
      }
      return simStore.applyRemediation(input.action, input.reason);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ops-health"] });
    },
  });

  const snapshot = healthQuery.data ?? simSnapshot;
  const isLiveServer = healthQuery.data?.source === "local-bun";
  const backendMode = isLiveServer
    ? getBackendMode(getCachedOpsApiBase())
    : "offline";

  return {
    snapshot,
    isLiveServer,
    backendMode,
    toggleFault: (
      fault: "error503" | "slowQuery" | "cacheBloat" | "maintenanceMode",
      enabled: boolean,
    ) => faultMutation.mutate({ fault, enabled }),
    runRemediation: (action: OpsRemediationAction, reason: string) =>
      remediationMutation.mutateAsync({ action, reason }),
    isMutating: faultMutation.isPending || remediationMutation.isPending,
  };
}
