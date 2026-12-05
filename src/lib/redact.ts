export type WireTraceKind =
  | "provider-request"
  | "model-response"
  | "tool-execution"
  | "mcp-jsonrpc"
  | "approval-gate"
  | "injection-change";

export type WireTraceMode = "pi-live" | "pi-native" | "pi-mcp" | "sim-offline";

export interface WireTraceRecord {
  readonly id: string;
  readonly timestamp: string;
  readonly mode: WireTraceMode;
  readonly kind: WireTraceKind;
  readonly status: "running" | "success" | "error";
  readonly title: string;
  readonly toolLabel: string;
  readonly meta?: string;
  readonly activeTools?: readonly string[];
  readonly requestPayload?: unknown;
  readonly responsePayload?: unknown;
}

const SENSITIVE_KEY_RE =
  /(api[-_]?key|authorization|access[-_]?token|refresh[-_]?token|id[-_]?token|bearer|secret|password|passwd|cookie|set-cookie|credential|private[-_]?key|x-api-key|base[-_]?url)/i;

const BEARER_RE = /Bearer\s+[A-Za-z0-9._-]+/gi;
const SK_KEY_RE = /\bsk-[A-Za-z0-9_-]{10,}\b/g;
const GHP_KEY_RE = /\bghp_[A-Za-z0-9]{10,}\b/g;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const PRIVATE_ENDPOINT_RE = /http:\/\/127\.0\.0\.1:3425[^\s"]*/g;

function sanitizeString(raw: string): string {
  let next = raw
    .replace(BEARER_RE, "Bearer [REDACTED]")
    .replace(SK_KEY_RE, "[REDACTED_KEY]")
    .replace(GHP_KEY_RE, "[REDACTED_TOKEN]")
    .replace(JWT_RE, "[REDACTED_JWT]")
    .replace(PRIVATE_ENDPOINT_RE, "[REDACTED_ENDPOINT]");

  if (next.length > 2000) {
    next = `${next.slice(0, 2000)} ... [truncated: ${next.length} chars]`;
  }
  return next;
}

export function redactForDisplay(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= 8) return "[MAX_DEPTH]";

  if (Array.isArray(value)) {
    return value.map((item) => redactForDisplay(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactForDisplay(v, depth + 1);
      }
    }
    return out;
  }

  return String(value);
}
