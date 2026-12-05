import { Radio, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CodeBlock } from "@/components/agents/code-block";
import { ToolResult } from "@/components/agents/tool-result";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { NumberTicker } from "@/components/motion/number-ticker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WireTraceKind, WireTraceRecord } from "@/lib/redact";
import { cn } from "@/lib/utils";
import { useWireTraceStore } from "@/stores/useWireTraceStore";

type TraceFilter = "all" | WireTraceKind;
type PayloadTab = "request" | "response";

const KIND_LABELS: Record<WireTraceKind, string> = {
  "provider-request": "发给模型",
  "model-response": "模型原文",
  "tool-execution": "工具执行",
  "mcp-jsonrpc": "MCP 协议",
  "approval-gate": "人工审批",
  "injection-change": "注入变更",
};

const MODE_LABELS: Record<WireTraceRecord["mode"], string> = {
  "pi-native": "pi 原生",
  "pi-mcp": "pi MCP",
  "sim-offline": "离线模拟",
};

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function TraceRecordRow({ record }: { readonly record: WireTraceRecord }) {
  const hasReq = record.requestPayload !== undefined;
  const hasRes = record.responsePayload !== undefined;
  const defaultTab: PayloadTab = hasRes && !hasReq ? "response" : "request";
  const [tab, setTab] = useState<PayloadTab>(defaultTab);

  const reqJson = hasReq ? formatJson(record.requestPayload) : "";
  const resJson = hasRes ? formatJson(record.responsePayload) : "";

  return (
    <div className="rounded-lg border border-border bg-background px-3 py-1.5">
      <ToolResult
        tool={`${MODE_LABELS[record.mode]} · ${record.toolLabel}`}
        title={
          <span className="inline-flex items-center gap-2 text-xs">
            <Badge variant="outline" className="font-mono text-[10px]">
              {KIND_LABELS[record.kind]}
            </Badge>
            <span className="truncate font-medium text-foreground">{record.title}</span>
          </span>
        }
        meta={`${record.timestamp}${record.meta ? ` · ${record.meta}` : ""}`}
        status={record.status}
        kind="request"
        defaultOpen={false}
        collapseOnComplete={false}
        copyText={tab === "request" && hasReq ? reqJson : resJson}
        maxHeight={340}
        labels={{
          running: "等待响应",
          success: "已捕获",
          error: "异常",
          cancelled: "已取消",
          copy: "复制 JSON",
          copied: "已复制",
        }}
        contentClassName="p-2"
      >
        {hasReq && hasRes ? (
          <Tabs<PayloadTab> value={tab} onValueChange={setTab} variant="pill">
            <TabsList className="mb-2 border border-border bg-background">
              <TabsTrigger value="request" className="px-2.5 py-1 text-[11px]">
                发出的请求 / 原文 (JSON)
              </TabsTrigger>
              <TabsTrigger value="response" className="px-2.5 py-1 text-[11px]">
                模型原文 / 返回回复 (JSON)
              </TabsTrigger>
            </TabsList>
            <TabsContent value="request" className="mt-0">
              <CodeBlock
                code={reqJson}
                language="json"
                filename="sanitized-request.json"
                showLineNumbers
                maxHeight={260}
                labels={{ writing: "采样中", ready: "已脱敏 JSON" }}
              />
            </TabsContent>
            <TabsContent value="response" className="mt-0">
              <CodeBlock
                code={resJson}
                language="json"
                filename="sanitized-response.json"
                showLineNumbers
                maxHeight={260}
                labels={{ writing: "采样中", ready: "已脱敏 JSON" }}
              />
            </TabsContent>
          </Tabs>
        ) : (
          <CodeBlock
            code={hasReq ? reqJson : resJson}
            language="json"
            filename={hasReq ? "sanitized-request.json" : "sanitized-response.json"}
            showLineNumbers
            maxHeight={280}
            labels={{ writing: "采样中", ready: "已脱敏 JSON" }}
          />
        )}
      </ToolResult>
    </div>
  );
}

interface WireTraceBoardProps {
  readonly className?: string;
  readonly defaultFilter?: TraceFilter;
}

export function WireTraceBoard({
  className,
  defaultFilter = "all",
}: WireTraceBoardProps) {
  const { traces, connectedLiveStream, clearTraces, startLiveTraceStream } =
    useWireTraceStore();
  const [filter, setFilter] = useState<TraceFilter>(defaultFilter);

  useEffect(() => {
    return startLiveTraceStream();
  }, [startLiveTraceStream]);

  const visibleTraces =
    filter === "all" ? traces : traces.filter((t) => t.kind === filter);

  return (
    <Card size="compact" variant="outlined" className={className}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              <CardTitle className="text-sm">
                实时脱敏交互报文看板（默认折叠 · 点开看模型与工具 JSON 原文）
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              所有记录在入库和渲染前自动剥除 API Key、Bearer Token 与私有代理端点（仅保留 totalTokens 与脱敏报文结构）。
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={connectedLiveStream ? "default" : "outline"}
              className="gap-1 font-mono text-[10px]"
            >
              <Radio className={cn("size-3", connectedLiveStream && "text-emerald-300")} />
              {connectedLiveStream ? "SSE 实连中" : "离线模拟流"}
            </Badge>
            <Badge variant="secondary" className="font-mono text-[10px]">
              共 <NumberTicker value={visibleTraces.length} startOnView={false} /> 条
            </Badge>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => void clearTraces()}
              disabled={traces.length === 0}
              className="gap-1 text-xs"
            >
              <Trash2 className="size-3" />
              清空
            </Button>
          </div>
        </div>

        <div className="pt-2 overflow-x-auto">
          <Tabs<TraceFilter> value={filter} onValueChange={setFilter} variant="pill">
            <TabsList className="border border-border bg-muted/60">
              <TabsTrigger value="all" className="px-2 py-1 text-[11px]">
                全部
              </TabsTrigger>
              <TabsTrigger value="injection-change" className="px-2 py-1 text-[11px]">
                注入变更
              </TabsTrigger>
              <TabsTrigger value="provider-request" className="px-2 py-1 text-[11px]">
                发给模型
              </TabsTrigger>
              <TabsTrigger value="model-response" className="px-2 py-1 text-[11px]">
                模型原文
              </TabsTrigger>
              <TabsTrigger value="tool-execution" className="px-2 py-1 text-[11px]">
                工具执行
              </TabsTrigger>
              <TabsTrigger value="mcp-jsonrpc" className="px-2 py-1 text-[11px]">
                MCP 协议
              </TabsTrigger>
              <TabsTrigger value="approval-gate" className="px-2 py-1 text-[11px]">
                人工审批
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="space-y-2">
        {visibleTraces.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
            暂无捕获记录。点击上方「工具注入开关」，或在「AI 对话台」发送一条诊断消息，每一步发给模型的请求、模型原始响应、MCP JSON-RPC 和工具结果都会实时折叠出现在这里。
          </div>
        ) : (
          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {visibleTraces.map((record) => (
              <TraceRecordRow key={record.id} record={record} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
