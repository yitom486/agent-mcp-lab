import { ArrowRight, Play, RotateCcw, ShieldAlert, SkipBack, SkipForward } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { CodeBlock } from "@/components/agents/code-block";
import { ContextMeter } from "@/components/agents/context-meter";
import { BarChart } from "@/components/charts/bar-chart";
import { CompositionChart } from "@/components/charts/composition-chart";
import { LineChart } from "@/components/charts/line-chart";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { NumberTicker } from "@/components/motion/number-ticker";
import { RangeSlider } from "@/components/motion/range-slider";
import { StatusIcon } from "@/components/motion/status-icon";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { CodeSpotlight } from "@/components/teaching/CodeSpotlight";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CODEMODE_HOST_PSEUDOCODE,
  CODEMODE_SCRIPT_SNIPPET,
  CODEMODE_WALKTHROUGH_STEPS,
  CODEMODE_WRITE_TRY_SNIPPET,
} from "@/data/codemodeFixtures";
import {
  computeContextComparison,
  MONTREE_38_TOOLS,
  type MontreeCodeModeSetting,
  type MontreeDocProfile,
  type MontreeScopeFilter,
  VERIFIED_PROFILE_METRICS,
} from "@/data/labFixtures";
import { cn } from "@/lib/utils";

type Lab4Tab = "montree-38" | "context-calc" | "principle-pseudocode";

const PROFILE_OPTIONS: { readonly id: MontreeDocProfile; readonly label: string }[] = [
  { id: "reader", label: "阅读器 (reader)" },
  { id: "text", label: "文本 (text)" },
  { id: "table", label: "表格 (table)" },
  { id: "docx", label: "Word (docx)" },
  { id: "pptx", label: "PPT (pptx)" },
];

export function Module4Playground() {
  const [tab, setTab] = useState<Lab4Tab>("montree-38");
  const [scopeFilter, setScopeFilter] = useState<MontreeScopeFilter>("main-profiled");
  const [docProfile, setDocProfile] = useState<MontreeDocProfile>("reader");
  const [codeMode, setCodeMode] = useState<MontreeCodeModeSetting>("read-only");

  const [serverCount, setServerCount] = useState<number>(4);
  const [turns, setTurns] = useState<number>(4);
  const [walkStepIdx, setWalkStepIdx] = useState<number>(0);
  const [walkPlaying, setWalkPlaying] = useState<boolean>(false);
  const [tryDangerousWrite, setTryDangerousWrite] = useState<boolean>(false);

  useEffect(() => {
    if (!walkPlaying) return;
    const timer = window.setInterval(() => {
      setWalkStepIdx((prev) => {
        if (prev >= CODEMODE_WALKTHROUGH_STEPS.length - 1) {
          setWalkPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2200);
    return () => window.clearInterval(timer);
  }, [walkPlaying]);

  const activeWalkStep =
    CODEMODE_WALKTHROUGH_STEPS[walkStepIdx] ?? CODEMODE_WALKTHROUGH_STEPS[0];

  const visibleSummary = useMemo(() => {
    switch (scopeFilter) {
      case "global-unisolated":
        return { count: 38, kb: 50.5, label: "未隔离全应用混装 (38 项 / ~50.5 KB)" };
      case "main-flat":
        return { count: 33, kb: 46.9, label: "主聊天平铺无裁剪 (33 项 / 46.9 KB)" };
      case "main-profiled": {
        const m = VERIFIED_PROFILE_METRICS[docProfile][codeMode];
        return { count: m.count, kb: m.kb, label: `主聊天 (${docProfile} + ${codeMode}: ${m.count} 项 / ${m.kb} KB)` };
      }
      case "toc-scope":
        return { count: 4, kb: 2.7, label: "扫描 PDF 目录副会话 montree-toc (4 项 / 2.7 KB)" };
      case "translation-scope":
        return { count: 1, kb: 0.9, label: "AI 划词翻译会话 translation (1 项 / 0.9 KB)" };
      default: {
        const exhaustive: never = scopeFilter;
        return exhaustive;
      }
    }
  }, [scopeFilter, docProfile, codeMode]);

  const partitionedTools = useMemo(() => {
    const topDirect: typeof MONTREE_38_TOOLS[number][] = [];
    const sandboxed: typeof MONTREE_38_TOOLS[number][] = [];
    const excluded: typeof MONTREE_38_TOOLS[number][] = [];

    for (const tool of MONTREE_38_TOOLS) {
      if (scopeFilter === "global-unisolated") {
        topDirect.push(tool);
        continue;
      }
      if (scopeFilter === "toc-scope") {
        if (tool.scope === "toc") topDirect.push(tool);
        else excluded.push(tool);
        continue;
      }
      if (scopeFilter === "translation-scope") {
        if (tool.scope === "translation") topDirect.push(tool);
        else excluded.push(tool);
        continue;
      }
      if (tool.scope !== "main") {
        excluded.push(tool);
        continue;
      }
      if (scopeFilter === "main-flat" || codeMode === "off") {
        topDirect.push(tool);
        continue;
      }

      if (tool.category === "top-read") {
        topDirect.push(tool);
      } else if (tool.category === "top-ui-identity") {
        if (!tool.profile || tool.profile === docProfile) topDirect.push(tool);
        else excluded.push(tool);
      } else if (tool.category === "profile-write") {
        const matchesProfile =
          tool.profile === docProfile ||
          (tool.profile === "lifecycle" && docProfile !== "reader");
        if (!matchesProfile) {
          excluded.push(tool);
        } else if (codeMode === "full") {
          sandboxed.push(tool);
        } else {
          topDirect.push(tool);
        }
      } else if (tool.category === "codemode-read" || tool.category === "resource-guide") {
        sandboxed.push(tool);
      }
    }

    return { topDirect, sandboxed, excluded };
  }, [scopeFilter, docProfile, codeMode]);

  const calc = useMemo(
    () => computeContextComparison(serverCount, turns),
    [serverCount, turns],
  );

  return (
    <Tabs<Lab4Tab> value={tab} onValueChange={setTab} variant="underline">
      <TabsList className="w-full justify-start">
        <TabsTrigger value="montree-38">1. montree 38 工具活体分流器</TabsTrigger>
        <TabsTrigger value="context-calc">2. Skills+CLI vs Code Mode 与 KV Cache 重算仪</TabsTrigger>
        <TabsTrigger value="principle-pseudocode">3. Code Mode 执行原理与伪代码演练</TabsTrigger>
      </TabsList>

      <TabsContent value="montree-38" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "global-unisolated", label: "未隔离混装 (38 / 50.5 KB)" },
                { id: "main-flat", label: "主聊天平铺 (33 / 46.9 KB)" },
                { id: "main-profiled", label: "主聊天档位 + Code Mode" },
                { id: "toc-scope", label: "目录副会话 (4 / 2.7 KB)" },
                { id: "translation-scope", label: "AI 翻译 (1 / 0.9 KB)" },
              ] as const
            ).map((item) => (
              <Button
                key={item.id}
                type="button"
                size="xs"
                variant={scopeFilter === item.id ? "default" : "outline"}
                onClick={() => setScopeFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          <ContextMeter
            segments={[
              { key: "top", label: "当前顶层暴露体积", tokens: Math.round(visibleSummary.kb * 260) },
              { key: "saved", label: "已裁剪/隔离空间", tokens: Math.max(0, Math.round((50.5 - visibleSummary.kb) * 260)) },
            ]}
            limit={15000}
            side="bottom"
            align="end"
            labels={{
              tokens: "/ 15k est. tokens",
              free: "节省",
            }}
          />
        </div>

        {scopeFilter === "main-profiled" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">活动文档档位：</span>
              {PROFILE_OPTIONS.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="xs"
                  variant={docProfile === p.id ? "secondary" : "ghost"}
                  onClick={() => setDocProfile(p.id)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Code Mode：</span>
              {(["off", "read-only", "full"] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="xs"
                  variant={codeMode === m ? "default" : "outline"}
                  onClick={() => setCodeMode(m)}
                >
                  {m}
                </Button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="rounded-xl border border-border bg-card p-3">
            <BarChart
              label="各策略顶层目录对照（KB）"
              categories={["未隔离", "主平铺", "v0.5.0历史", "当前选择"]}
              series={[
                {
                  id: "kb",
                  name: "序列化目录体积 (KB)",
                  color: "var(--primary)",
                  values: [50.5, 46.9, 15.5, visibleSummary.kb],
                },
              ]}
              formatValue={(v) => `${v} KB`}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  留在顶层直调（{partitionedTools.topDirect.length} 项）
                </span>
                <span className="text-[11px] text-muted-foreground">高频读取 + UI 身份绑定 + 当前格式写工具</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {partitionedTools.topDirect.map((t) => (
                  <motion.span
                    key={t.name}
                    layout
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                      t.category === "top-ui-identity"
                        ? "border-primary/50 bg-accent text-foreground"
                        : "border-border bg-background text-muted-foreground",
                    )}
                  >
                    {t.name}
                  </motion.span>
                ))}
              </div>
            </div>

            {partitionedTools.sandboxed.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-primary">
                    收进 montree_codemode / Resources 按需发现（{partitionedTools.sandboxed.length} 项）
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {partitionedTools.sandboxed.map((t) => (
                    <motion.span
                      key={t.name}
                      layout
                      className="rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-0.5 font-mono text-[11px] text-primary"
                    >
                      {t.name}
                    </motion.span>
                  ))}
                </div>
              </div>
            )}

            {partitionedTools.excluded.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  已被作用域 / 档位彻底隔离不可见（{partitionedTools.excluded.length} 项）
                </div>
                <div className="flex flex-wrap gap-1 opacity-45">
                  {partitionedTools.excluded.slice(0, 12).map((t) => (
                    <span key={t.name} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                      {t.name}
                    </span>
                  ))}
                  {partitionedTools.excluded.length > 12 ? (
                    <span className="px-1.5 py-0.5 text-[10px]">+{partitionedTools.excluded.length - 12} 项</span>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>

        <Alert variant="info">
          <AlertIcon />
          <AlertContent>
            <AlertTitle>{visibleSummary.label}</AlertTitle>
            <AlertDescription className="text-xs">
              严谨边界：目录字节减少压低了常驻定义负担，但不等于等比例降低 Token 或耗时；核心大头在于把多步中间结果留在沙箱内。
            </AlertDescription>
          </AlertContent>
        </Alert>
      </TabsContent>

      <TabsContent value="context-calc" className="space-y-4">
        <div className="grid gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">挂载 MCP Server 数量（每台约 12 个工具）</span>
              <Badge variant="secondary" className="font-mono">{serverCount} 个 ({serverCount * 12} 工具)</Badge>
            </div>
            <RangeSlider
              min={1}
              max={8}
              step={1}
              value={serverCount}
              onValueChange={setServerCount}
              aria-label="MCP Server count"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">多步查询对话轮次</span>
              <Badge variant="secondary" className="font-mono">{turns} 轮</Badge>
            </div>
            <RangeSlider
              min={1}
              max={6}
              step={1}
              value={turns}
              onValueChange={setTurns}
              aria-label="Multi-step turns"
            />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
            <LineChart
              label="四种方案多轮累计输入 Token"
              categories={calc.turnCategories}
              series={[
                { id: "direct", name: "direct (全量平铺)", color: "#dc2626", values: calc.directTokens },
                { id: "deferred", name: "deferred (动态加载)", color: "#d97706", values: calc.deferredTokens },
                { id: "skills-cli", name: "Skills + CLI (Bash)", color: "#2563eb", values: calc.skillsCliTokens },
                { id: "codemode", name: "Code Mode (QuickJS)", color: "#059669", values: calc.codemodeTokens },
              ]}
              formatValue={(v) => `${v.toLocaleString()} tok`}
            />
          </div>

          <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
            <CompositionChart
              label="最后一轮上下文构成占比"
              periods={calc.finalBreakdown.map((item) => item.strategy.split("（")[0])}
              series={[
                {
                  id: "schema",
                  name: "常驻工具 Schema",
                  color: "#2563eb",
                  values: calc.finalBreakdown.map((b) => b.schemaTokens),
                },
                {
                  id: "obs",
                  name: "中间观测噪音",
                  color: "#e11d48",
                  values: calc.finalBreakdown.map((b) => b.observationTokens),
                },
                {
                  id: "sum",
                  name: "有效摘要",
                  color: "#059669",
                  values: calc.finalBreakdown.map((b) => b.summaryTokens),
                },
              ]}
              formatValue={(v) => `${v.toLocaleString()} tok`}
            />
          </div>
        </div>

        <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-4">
          {calc.finalBreakdown.map((row) => (
            <div key={row.strategy} className="rounded-lg border border-border bg-card p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-foreground">{row.strategy}</span>
                <StatusIcon
                  status={row.kvCacheHit === "stable" ? "success" : "warning"}
                  size={15}
                  decorative
                />
              </div>
              <div className="text-[11px] font-mono text-muted-foreground">
                KV Cache: {row.kvCacheHit === "stable" ? "命中稳定" : "易击穿前缀"}
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{row.permissionNote}</p>
            </div>
          ))}
        </div>
      </TabsContent>

      <TabsContent value="principle-pseudocode" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={walkStepIdx === 0}
              onClick={() => {
                setWalkPlaying(false);
                setWalkStepIdx((i) => Math.max(0, i - 1));
              }}
            >
              <SkipBack className="size-3.5" />
              上一步
            </Button>
            <Button
              type="button"
              size="xs"
              variant="default"
              onClick={() => {
                if (walkStepIdx >= CODEMODE_WALKTHROUGH_STEPS.length - 1) setWalkStepIdx(0);
                setWalkPlaying((p) => !p);
              }}
              className="gap-1"
            >
              <Play className="size-3.5" />
              {walkPlaying ? "暂停演示" : "自动播放 4 步"}
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={walkStepIdx >= CODEMODE_WALKTHROUGH_STEPS.length - 1}
              onClick={() => {
                setWalkPlaying(false);
                setWalkStepIdx((i) => Math.min(CODEMODE_WALKTHROUGH_STEPS.length - 1, i + 1));
              }}
            >
              下一步
              <SkipForward className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                setWalkPlaying(false);
                setWalkStepIdx(0);
              }}
            >
              <RotateCcw className="size-3.5" />
              重置
            </Button>
            <Badge variant="outline" className="font-mono text-[11px]">
              步骤 {activeWalkStep.stepNum} / {CODEMODE_WALKTHROUGH_STEPS.length}
            </Badge>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/35 px-3 py-1.5 text-xs">
            <ShieldAlert className="size-3.5 shrink-0 text-warning" />
            <span className="text-foreground">模拟脚本内调用高危写工具 run_lab_remediation</span>
            <Switch
              checked={tryDangerousWrite}
              onCheckedChange={setTryDangerousWrite}
              ariaLabel="Simulate write tool call inside Code Mode script"
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-foreground">{activeWalkStep.stageTitle}</div>
              <div className="text-[11px] text-muted-foreground">{activeWalkStep.stageSubtitle}</div>
            </div>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {activeWalkStep.codeMode.actionLabel}
            </Badge>
          </div>

          <div className="grid items-center gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
            {(
              [
                {
                  phase: "llm-script",
                  label: "1. 大模型只吐 1 段脚本",
                  sub: "run_code({ code: ... })",
                  active: activeWalkStep.codeMode.sandboxPhase === "discover",
                },
                {
                  phase: "discover",
                  label: "2. QuickJS-WASI 沙箱",
                  sub: "searchTools / store / JS 过滤",
                  active:
                    activeWalkStep.codeMode.sandboxPhase === "discover" ||
                    activeWalkStep.codeMode.sandboxPhase === "filter-return",
                },
                {
                  phase: "bridge-exec",
                  label: "3. WASI 桥 -> 宿主门禁",
                  sub: "NestedToolRunner + 审批",
                  active: activeWalkStep.codeMode.sandboxPhase === "bridge-exec" || tryDangerousWrite,
                },
                {
                  phase: "filter-return",
                  label: "4. 仅回传 280 B 摘要",
                  sub: "48 KB 原数据不进历史",
                  active: walkStepIdx === 3,
                },
              ] as const
            ).map((node, index, arr) => (
              <div key={node.phase} className="contents">
                <div
                  className={cn(
                    "rounded-lg border p-2.5 text-left transition-colors",
                    node.active
                      ? "border-primary bg-accent shadow-xs"
                      : "border-border bg-muted/25 text-muted-foreground",
                  )}
                >
                  <div className="text-[11px] font-semibold text-foreground">{node.label}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{node.sub}</div>
                </div>
                {index < arr.length - 1 ? (
                  <div className="hidden justify-center md:flex">
                    <motion.div
                      animate={{ x: [0, 3, 0] }}
                      transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.5 }}
                    >
                      <ArrowRight className="size-3.5 text-primary" />
                    </motion.div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="min-w-0 space-y-3 rounded-xl border border-destructive/30 bg-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-foreground">
                  左：传统平铺 MCP（4 轮 LLM 往返）
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {activeWalkStep.flatMcp.turnLabel} · {activeWalkStep.flatMcp.messageTitle}
                </div>
              </div>
              <Badge variant="destructive" className="font-mono text-[11px]">
                <NumberTicker value={activeWalkStep.flatMcp.cumulativeTokens} /> tok
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>历史上下文膨胀进度</span>
                <span className="font-mono">{activeWalkStep.flatMcp.contextPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-destructive"
                  initial={false}
                  animate={{ width: `${activeWalkStep.flatMcp.contextPercent}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>
            </div>

            <CodeBlock
              code={activeWalkStep.flatMcp.rawPayloadPreview}
              language="json"
              filename={`flat-mcp-step-${activeWalkStep.stepNum}.json`}
              maxHeight={210}
              wrap
              labels={{ ready: "历史负荷快照", copy: "复制", copied: "已复制" }}
            />

            <p className="rounded-md bg-destructive/10 p-2.5 text-xs leading-relaxed text-foreground">
              {activeWalkStep.flatMcp.problemNote}
            </p>
          </div>

          <div className="min-w-0 space-y-3 rounded-xl border border-primary/40 bg-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-foreground">
                  右：Code Mode（1 轮脚本 + QuickJS 沙箱内部执行）
                </div>
                <div className="text-[11px] text-muted-foreground">
                  当前高亮第 {activeWalkStep.codeMode.highlightLines.join(", ")} 行脚本执行点
                </div>
              </div>
              <Badge variant="secondary" className="font-mono text-[11px] text-primary">
                <NumberTicker value={activeWalkStep.codeMode.cumulativeTokens} /> tok
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>模型输入上下文占用</span>
                <span className="font-mono text-primary">{activeWalkStep.codeMode.contextPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={false}
                  animate={{ width: `${activeWalkStep.codeMode.contextPercent}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>
            </div>

            <CodeBlock
              code={
                tryDangerousWrite
                  ? `${CODEMODE_SCRIPT_SNIPPET}\n\n${CODEMODE_WRITE_TRY_SNIPPET}`
                  : CODEMODE_SCRIPT_SNIPPET
              }
              language="typescript"
              filename="quickjs-codemode-script.js"
              highlightLines={[...activeWalkStep.codeMode.highlightLines]}
              maxHeight={260}
              labels={{ ready: "QuickJS 沙箱内运行", copy: "复制脚本", copied: "已复制" }}
            />

            <div className="rounded-md bg-accent/60 p-2.5 text-xs leading-relaxed text-foreground">
              <div className="font-semibold text-primary">沙箱内存与上下文说明：</div>
              <p className="mt-1 text-muted-foreground">{activeWalkStep.codeMode.sandboxMemoryNote}</p>
              <p className="mt-1 text-foreground">{activeWalkStep.codeMode.advantageNote}</p>
            </div>

            {tryDangerousWrite ? (
              <Alert variant="warning">
                <AlertIcon />
                <AlertContent>
                  <AlertTitle>权限边界实测：脚本无法绕过宿主审批门禁</AlertTitle>
                  <AlertDescription className="text-xs">
                    {activeWalkStep.codeMode.blockedWriteNote}
                  </AlertDescription>
                </AlertContent>
              </Alert>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <div className="text-xs font-semibold text-foreground">
            宿主侧执行引擎核心伪代码（点击右侧 4 张卡片联动高亮）
          </div>
          <CodeSpotlight excerpt={CODEMODE_HOST_PSEUDOCODE} />
        </div>
      </TabsContent>
    </Tabs>
  );
}
