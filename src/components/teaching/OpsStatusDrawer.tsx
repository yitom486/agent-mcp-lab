import { Activity, RotateCcw, ServerCrash, Wrench } from "lucide-react";
import { Sparkline } from "@/components/charts/sparkline";
import { StatusBar, type StatusBarDatum } from "@/components/charts/status-bar";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Drawer } from "@/components/motion/drawer";
import { NumberTicker } from "@/components/motion/number-ticker";
import { StatusIcon } from "@/components/motion/status-icon";
import { Switch } from "@/components/motion/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useOpsTelemetry } from "@/hooks/useOpsTelemetry";
import { useLabStore } from "@/stores/useLabStore";

export function OpsStatusDrawer() {
  const { opsDrawerOpen, setOpsDrawerOpen } = useLabStore();
  const { snapshot, backendMode, toggleFault, runRemediation, isMutating } =
    useOpsTelemetry();

  const statusIconState =
    snapshot.status === "outage"
      ? "error"
      : snapshot.status === "degraded"
        ? "warning"
        : "success";

  const statusBadgeTone =
    snapshot.status === "outage"
      ? "danger"
      : snapshot.status === "degraded"
        ? "warning"
        : "success";

  const statusLabel =
    snapshot.status === "outage"
      ? "503 故障告警"
      : snapshot.status === "degraded"
        ? "性能退化"
        : "运行正常";

  const barHistory: StatusBarDatum[] = snapshot.latencySeries.map((ms, idx) => ({
    id: `t-${idx}`,
    label: `T-${snapshot.latencySeries.length - 1 - idx}`,
    status:
      snapshot.activeFaults.error503 && idx >= snapshot.latencySeries.length - 2
        ? "outage"
        : ms > 200
          ? "degraded"
          : "operational",
    description: `${ms} ms`,
  }));

  return (
    <Drawer
      open={opsDrawerOpen}
      onOpenChange={setOpsDrawerOpen}
      side="right"
      ariaLabel="教学网站实时运维与故障注入抽屉"
      className="w-full max-w-md border-l border-border bg-background p-5"
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <StatusIcon status={statusIconState} size={20} decorative />
              <h2 className="text-base font-semibold text-foreground">
                agent-mcp-lab 运行态控制面
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              数据源：
              {backendMode === "vite-embedded"
                ? "Vite 内嵌直连（单命令运行）"
                : backendMode === "sidecar"
                  ? "本地 Bun 观测服务 (127.0.0.1:39410)"
                  : "内置离线模拟器（无后端时自动降级）"}
            </p>
          </div>
          <AnimatedBadge status={statusBadgeTone} size="sm">
            {statusLabel}
          </AnimatedBadge>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] text-muted-foreground">P95 延迟</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              <NumberTicker value={snapshot.p95LatencyMs} suffix=" ms" startOnView={false} />
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] text-muted-foreground">RSS 内存</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              <NumberTicker value={snapshot.memoryRssMb} suffix=" MB" startOnView={false} />
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] text-muted-foreground">5xx 错误率</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              <NumberTicker value={snapshot.errorRatePercent} decimals={1} suffix="%" startOnView={false} />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Activity className="size-3.5 text-primary" />
              最近请求延迟与健康历史
            </span>
            <span className="font-mono">{snapshot.latencySeries[snapshot.latencySeries.length - 1]} ms</span>
          </div>
          <Sparkline
            data={snapshot.latencySeries}
            label="P95 Latency"
            variant="area"
            height={38}
            color="var(--primary)"
          />
          <StatusBar data={barHistory} label="Service status slices" />
        </div>

        <Separator />

        <div className="space-y-3" data-drawer-no-drag>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ServerCrash className="size-3.5 text-destructive" />
              可控故障注入开关（实时联动顶部状态灯）
            </span>
          </div>

          <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-foreground">模拟 /api/lab/trace 503 熔断</div>
                <div className="text-[11px] text-muted-foreground">触发服务不可用告警，供模块 2/3 工具排查</div>
              </div>
              <Switch
                checked={snapshot.activeFaults.error503}
                onCheckedChange={(checked) => toggleFault("error503", checked)}
                ariaLabel="Toggle 503 outage fault"
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-foreground">注入 +1500ms 慢查询延迟</div>
                <div className="text-[11px] text-muted-foreground">抬高 P95 延迟指标，测试日志筛选定位</div>
              </div>
              <Switch
                checked={snapshot.activeFaults.slowQuery}
                onCheckedChange={(checked) => toggleFault("slowQuery", checked)}
                ariaLabel="Toggle slow query fault"
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-foreground">注入内存缓存膨胀</div>
                <div className="text-[11px] text-muted-foreground">RSS 升至 412 MB，测试 clear_cache 恢复</div>
              </div>
              <Switch
                checked={snapshot.activeFaults.cacheBloat}
                onCheckedChange={(checked) => toggleFault("cacheBloat", checked)}
                ariaLabel="Toggle cache bloat fault"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isMutating}
              onClick={() => void runRemediation("reset_fault", "Manual reset from telemetry drawer")}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              模拟 run_lab_remediation(reset_fault)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isMutating}
              onClick={() => void runRemediation("clear_cache", "Manual cache purge")}
              className="gap-1.5"
            >
              <Wrench className="size-3.5" />
              清理缓存
            </Button>
          </div>
        </div>

        {snapshot.status !== "healthy" && (
          <Alert variant={snapshot.status === "outage" ? "destructive" : "warning"}>
            <AlertIcon />
            <AlertContent>
              <AlertTitle>当前存在激活故障</AlertTitle>
              <AlertDescription className="text-xs">
                现在切回模块 2 或通过原生扩展/MCP 工具调用 get_lab_health 与 query_lab_logs 即可读取该异常状态。
              </AlertDescription>
            </AlertContent>
          </Alert>
        )}

        <div className="min-h-0 flex-1 space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">最近运行日志（query_lab_logs 数据源）</div>
          <ScrollArea className="h-36 rounded-lg border border-border bg-card p-2.5">
            <div className="space-y-1.5">
              {snapshot.recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-2 border-b border-border/60 pb-1.5 text-[11px] last:border-b-0"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={log.level === "error" ? "destructive" : "outline"}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {log.level}
                      </Badge>
                      <span className="font-mono text-foreground">{log.route}</span>
                    </div>
                    <p className="truncate text-muted-foreground">{log.message}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-muted-foreground">
                    <div>{log.statusCode}</div>
                    <div>{log.durationMs}ms</div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      </div>
    </Drawer>
  );
}
