export type OpsBackendMode = "vite-embedded" | "sidecar" | "offline";

const SIDECAR_BASE = "http://127.0.0.1:39410";
const CANDIDATES: readonly string[] = ["", SIDECAR_BASE];

let cachedBase: string | null = null;
let inflightProbe: Promise<string | null> | null = null;

async function probeOpsHealth(base: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 350);
  try {
    const res = await fetch(`${base}/api/ops/health`, {
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return false;
    const data = (await res.json()) as Record<string, unknown>;
    return typeof data.source === "string" && typeof data.status === "string";
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function resolveOpsApiBase(): Promise<string | null> {
  if (cachedBase !== null && (await probeOpsHealth(cachedBase))) {
    return cachedBase;
  }
  if (inflightProbe) return inflightProbe;

  inflightProbe = (async () => {
    for (const candidate of CANDIDATES) {
      if (await probeOpsHealth(candidate)) {
        cachedBase = candidate;
        return candidate;
      }
    }
    cachedBase = null;
    return null;
  })();

  try {
    return await inflightProbe;
  } finally {
    inflightProbe = null;
  }
}

export function getCachedOpsApiBase(): string | null {
  return cachedBase;
}

export function clearCachedOpsApiBase(): void {
  cachedBase = null;
}

export function getBackendMode(base: string | null): OpsBackendMode {
  if (base === "") return "vite-embedded";
  if (base !== null) return "sidecar";
  return "offline";
}

export function buildOpsUrl(base: string, pathname: string): string {
  return `${base}${pathname}`;
}
