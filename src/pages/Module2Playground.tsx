import { MessageSquare, Play, RotateCcw, ServerCrash } from "lucide-react";
import { useState } from "react";
import { AgentActivity, type AgentActivityItem } from "@/components/agents/agent-activity";
import { ToolApproval } from "@/components/agents/tool-approval";
import { ToolResult } from "@/components/agents/tool-result";
import { Sparkline } from "@/components/charts/sparkline";
import { StatusBar, type StatusBarDatum } from "@/components/charts/status-bar";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { NumberTicker } from "@/components/motion/number-ticker";
import { StatusIcon } from "@/components/motion/status-icon";
import { Switch } from "@/components/motion/switch";
import { CodeSpotlight } from "@/components/teaching/CodeSpotlight";
import { DynamicToolInjectionBar } from "@/components/teaching/DynamicToolInjectionBar";
import { WireTraceBoard } from "@/components/teaching/WireTraceBoard";
import { Button } from "@/components/ui/button";
import { NATIVE_DYNAMIC_EXCERPT } from "@/data/toolCodeExcerpts";
import { useOpsTelemetry } from "@/hooks/useOpsTelemetry";
import { useLabStore } from "@/stores/useLabStore";

type OpsRunPhase = "idle" | "diagnosed" | "awaiting-approval" | "denied" | "resolved";

export function Module2Playground() {
  const { snapshot, isLiveServer, toggleFault, runRemediation, isMutating } =
    useOpsTelemetry();
  const setChatDrawerOpen = useLabStore((state) => state.setChatDrawerOpen);
  const [phase, setPhase] = useState<OpsRunPhase>("idle");

  const hasFault =
    snapshot.activeFaults.error503 ||
    snapshot.activeFaults.slowQuery ||
    snapshot.activeFaults.cacheBloat;

  const iconStatus =
    snapshot.status === "outage"
      ? "error"
      : snapshot.status === "degraded"
        ? "warning"
        : "success";

  const barHistory: StatusBarDatum[] = snapshot.latencySeries.map((ms, idx) => ({
    id: `m2-${idx}`,
    label: `T-${snapshot.latencySeries.length - 1 - idx}`,
    status:
      snapshot.activeFaults.error503 && idx >= snapshot.latencySeries.length - 2
        ? "outage"
        : ms > 200
          ? "degraded"
          : "operational",
    description: `${ms} ms`,
  }));

  const runDiagnosis = () => {
    setPhase(hasFault ? "awaiting-approval" : "diagnosed");
  };

  const handleApprove = async () => {
    await runRemediation("reset_fault", "Operator approved via pi.on('tool_call') gate");
    setPhase("resolved");
  };

  const handleDeny = () => {
    setPhase("denied");
  };

  const activityItems: AgentActivityItem[] = [
    {
      id: "step-health",
      type: "step",
      label: "调用原生工具 get_lab_health()",
      status: "complete",
      meta: `status=${snapshot.status}`,
    },
    {
      id: "step-logs",
      type: "step",
      label: "调用原生工具 query_lab_logs({ level: 'error' })",
      status: "complete",
      meta: `${snapshot.recentLogs.length} 条记录`,
    },
    ...(phase === "awaiting-approval" || phase === "denied" || phase === "resolved"
      ? [
          {
            id: "step-remediate",
            type: "step" as const,
            label: "准备调用 run_lab_remediation({ action: 'reset_fault' })",
            status: (phase === "awaiting-approval" ? "active" : "complete") as "active" | "complete",
            meta: phase === "denied" ? "已拦截" : phase === "resolved" ? "已修复" : "等待确认",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StatusIcon status={iconStatus} size={18} decorative />
            <span className="text-sm font-semibold text-foreground">
              靶机：教学网站运行态控制面
            </span>
          </div>
          <AnimatedBadge
            status={
              snapshot.status === "outage"
                ? "danger"
                : snapshot.status === "degraded"
                  ? "warning"
                  : "success"
            }
            size="sm"
          >
            {isLiveServer ? "Bun 实连" : "本地模拟"}
          </AnimatedBadge>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-border bg-background p-2.5">
            <div className="text-[11px] text-muted-foreground">P95 延迟</div>
            <div className="font-mono text-base font-semibold text-foreground">
              <NumberTicker value={snapshot.p95LatencyMs} suffix="ms" startOnView={false} />
            </div>
          </div>
          <div className="rounded-lg border border-border bg-background p-2.5">
            <div className="text-[11px] text-muted-foreground">RSS 内存</div>
            <div className="font-mono text-base font-semibold text-foreground">
              <NumberTicker value={snapshot.memoryRssMb} suffix="MB" startOnView={false} />
            </div>
          </div>
          <div className="rounded-lg border border-border bg-background p-2.5">
            <div className="text-[11px] text-muted-foreground">错误率</div>
            <div className="font-mono text-base font-semibold text-foreground">
              <NumberTicker value={snapshot.errorRatePercent} decimals={1} suffix="%" startOnView={false} />
            </div>
          </div>
        </div>

        <Sparkline
          data={snapshot.latencySeries}
          label="Lab latency"
          variant="area"
          height={36}
          color="var(--primary)"
        />
        <StatusBar data={barHistory} label="Lab status history" />

        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <ServerCrash className="size-3.5 text-destructive" />
            第一步：手动往教学网站注入故障
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>模拟 /api/lab/trace 503 熔断</span>
            <Switch
              checked={snapshot.activeFaults.error503}
              onCheckedChange={(checked) => {
                toggleFault("error503", checked);
                setPhase("idle");
              }}
              ariaLabel="503 fault switch"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>注入 +1500ms 慢查询延迟</span>
            <Switch
              checked={snapshot.activeFaults.slowQuery}
              onCheckedChange={(checked) => {
                toggleFault("slowQuery", checked);
                setPhase("idle");
              }}
              ariaLabel="Slow query switch"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>注入内存缓存膨胀 (412 MB)</span>
            <Switch
              checked={snapshot.activeFaults.cacheBloat}
              onCheckedChange={(checked) => {
                toggleFault("cacheBloat", checked);
                setPhase("idle");
              }}
              ariaLabel="Cache bloat switch"
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-foreground">
            第二步：pi 原生扩展诊断与写前门禁
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="xs" onClick={runDiagnosis} className="gap-1">
              <Play className="size-3.5" />
              启动 pi 原生工具排障
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => setChatDrawerOpen(true)}
              className="gap-1"
            >
              <MessageSquare className="size-3.5 text-primary" />
              在 AI 对话台里实操 (@yitom/chat + pi)
            </Button>
            {phase !== "idle" ? (
              <Button type="button" size="xs" variant="ghost" onClick={() => setPhase("idle")}>
                <RotateCcw className="size-3.5" />
              </Button>
            ) : null}
          </div>
        </div>

        {phase === "idle" ? (
          <Alert variant="info">
            <AlertIcon />
            <AlertContent>
              <AlertTitle>等待触发诊断</AlertTitle>
              <AlertDescription className="text-xs">
                先在左侧打开任意故障开关（推荐 503 熔断），再点击「启动 pi 原生工具排障」。
              </AlertDescription>
            </AlertContent>
          </Alert>
        ) : (
          <div className="space-y-3">
            <AgentActivity
              items={activityItems}
              status={phase === "awaiting-approval" ? "working" : "complete"}
              defaultOpen
            />

            <ToolResult
              tool="get_lab_health"
              title="运行态快照结果"
              status={hasFault ? "error" : "success"}
              kind="request"
              defaultOpen={false}
              labels={{ success: "健康", error: "发现异常", copy: "复制", copied: "已复制" }}
            >
              <pre className="font-mono text-[11px] text-foreground">
                {JSON.stringify(
                  {
                    status: snapshot.status,
                    p95LatencyMs: snapshot.p95LatencyMs,
                    memoryRssMb: snapshot.memoryRssMb,
                    activeFaults: snapshot.activeFaults,
                  },
                  null,
                  2,
                )}
              </pre>
            </ToolResult>

            {phase === "diagnosed" && (
              <Alert variant="success">
                <AlertIcon />
                <AlertContent>
                  <AlertTitle>当前网站完全健康，无需修复</AlertTitle>
                  <AlertDescription className="text-xs">
                    试着打开左侧一个故障开关再跑一次，观察门禁审批弹窗。
                  </AlertDescription>
                </AlertContent>
              </Alert>
            )}

            {phase === "awaiting-approval" && (
              <ToolApproval
                tool="run_lab_remediation"
                title="pi.on('tool_call') 拦截：允许重置故障吗？"
                description="该操作会变更服务端运行状态，已触发写操作人工门禁。"
                status="pending"
                defaultOpen
                parameters={[
                  { id: "p1", label: "action", value: "reset_fault" },
                  { id: "p2", label: "reason", value: "Detected active faults in health/logs" },
                ]}
                onApprove={() => {
                  if (!isMutating) void handleApprove();
                }}
                onDeny={handleDeny}
                labels={{
                  allowOnce: "允许一次",
                  deny: "拒绝执行",
                  viewDetails: "查看入参",
                  pending: "等待审批",
                }}
              />
            )}

            {phase === "denied" && (
              <Alert variant="warning">
                <AlertIcon />
                <AlertContent>
                  <AlertTitle>已由操作员拒绝（block: true）</AlertTitle>
                  <AlertDescription className="text-xs">
                    pi 返回「Denied by operator」给模型，站点故障保持原样。你可以重新点「启动 pi 原生工具排障」并批准恢复。
                  </AlertDescription>
                </AlertContent>
              </Alert>
            )}

            {phase === "resolved" && (
              <Alert variant="success">
                <AlertIcon />
                <AlertContent>
                  <AlertTitle>修复成功！大屏与右上角状态胶囊已变绿</AlertTitle>
                  <AlertDescription className="text-xs">
                    这就是「原生 Function Calling 闭环」：仅用了单宿主扩展，还没涉及跨进程协议。下一关看如何把它封装给其他 Agent 用。
                  </AlertDescription>
                </AlertContent>
              </Alert>
            )}
          </div>
        )}
      </div>
    </div>

      <DynamicToolInjectionBar defaultProtocol="native-fc" />

      <Card size="compact" variant="outlined">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            我们真实编写的原生工具注入代码（支持运行时热插拔）
          </CardTitle>
          <CardDescription className="text-xs">
            点击右侧解释卡片，高亮查看 pi.registerTool、before_agent_start 动态开关与 tool_call 审批拦截。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodeSpotlight excerpt={NATIVE_DYNAMIC_EXCERPT} />
        </CardContent>
      </Card>

      <WireTraceBoard />
    </div>
  );
}
