import { motion } from "motion/react";
import { ArrowRight, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";
import { AgentActivity, type AgentActivityItem } from "@/components/agents/agent-activity";
import { CodeBlock } from "@/components/agents/code-block";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MODULE0_SCENARIOS } from "@/data/labFixtures";
import { cn } from "@/lib/utils";

type Mode = "pure-llm" | "function-calling";

export function Module0Playground() {
  const [scenarioId, setScenarioId] = useState<string>(MODULE0_SCENARIOS[0].id);
  const [mode, setMode] = useState<Mode>("function-calling");
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);

  const scenario =
    MODULE0_SCENARIOS.find((s) => s.id === scenarioId) ?? MODULE0_SCENARIOS[0];
  const currentStep = scenario.steps[stepIndex] ?? scenario.steps[0];

  useEffect(() => {
    if (!playing || mode !== "function-calling") return;
    const id = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= scenario.steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1400);
    return () => window.clearInterval(id);
  }, [playing, mode, scenario.steps.length]);

  const handleScenarioChange = (id: string) => {
    setScenarioId(id);
    setStepIndex(0);
    setPlaying(false);
  };

  const activityItems: AgentActivityItem[] = scenario.steps
    .slice(0, stepIndex + 1)
    .map((s, idx) => ({
      id: s.id,
      type: "step",
      label: s.title,
      status: idx === stepIndex && idx < scenario.steps.length - 1 ? "active" : "complete",
      meta: s.actor.toUpperCase(),
    }));

  const nodes = [
    { key: "user", label: "用户提问", sub: "User Prompt" },
    { key: "llm", label: "大模型推理", sub: "只吐 JSON 意图" },
    { key: "host", label: "宿主执行", sub: "校验 + 真跑代码" },
  ] as const;

  const activeNodeKey =
    mode === "pure-llm"
      ? "llm"
      : currentStep.actor === "tool"
        ? "host"
        : currentStep.actor;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {MODULE0_SCENARIOS.map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={item.id === scenario.id ? "default" : "outline"}
              onClick={() => handleScenarioChange(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <Tabs<Mode>
          value={mode}
          onValueChange={(next) => {
            setMode(next);
            setPlaying(false);
          }}
          variant="pill"
        >
          <TabsList className="border border-border bg-muted/60">
            <TabsTrigger value="pure-llm" className="px-3 py-1 text-xs">
              纯大模型硬答（对照）
            </TabsTrigger>
            <TabsTrigger value="function-calling" className="px-3 py-1 text-xs">
              Function Calling 闭环
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="rounded-lg border border-border bg-muted/25 p-3 text-xs">
        <span className="font-semibold text-foreground">当前提问：</span>
        <span className="text-muted-foreground">{scenario.userPrompt}</span>
      </div>

      {mode === "pure-llm" ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-primary/50 bg-card p-3">
              <div className="text-xs font-semibold text-foreground">1. 用户提问</div>
              <div className="mt-1 text-xs text-muted-foreground">仅发送纯文本问题，没有任何工具声明。</div>
            </div>
            <div className="rounded-lg border border-destructive/60 bg-destructive/5 p-3">
              <div className="text-xs font-semibold text-destructive">2. 大模型硬猜（幻觉源头）</div>
              <div className="mt-1 text-xs text-muted-foreground">{scenario.noToolAnswer}</div>
            </div>
            <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 opacity-60">
              <div className="text-xs font-semibold text-muted-foreground">3. 宿主工具未接入</div>
              <div className="mt-1 text-xs text-muted-foreground">门外真实数据完全没有被读取。</div>
            </div>
          </div>

          <Alert variant="destructive">
            <AlertIcon />
            <AlertContent>
              <AlertTitle>为什么答错了还像真的一样？</AlertTitle>
              <AlertDescription className="text-xs">{scenario.noToolReason}</AlertDescription>
            </AlertContent>
          </Alert>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
              {nodes.map((node, index) => {
                const isActive = activeNodeKey === node.key;
                return (
                  <div key={node.key} className="contents">
                    <motion.button
                      type="button"
                      onClick={() => {
                        const targetIdx = scenario.steps.findIndex((s) => s.actor === node.key);
                        if (targetIdx >= 0) setStepIndex(targetIdx);
                      }}
                      animate={{ scale: isActive ? 1.02 : 1 }}
                      className={cn(
                        "flex flex-col items-start rounded-lg border p-3 text-left transition-colors",
                        isActive
                          ? "border-primary bg-accent shadow-xs"
                          : "border-border bg-background hover:border-primary/40",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{node.label}</span>
                        {isActive ? (
                          <Badge className="text-[10px]">控制权在此</Badge>
                        ) : null}
                      </div>
                      <span className="mt-1 text-[11px] text-muted-foreground">{node.sub}</span>
                    </motion.button>
                    {index < nodes.length - 1 ? (
                      <div className="hidden items-center justify-center md:flex">
                        <motion.div
                          animate={{ x: [0, 4, 0] }}
                          transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.6 }}
                        >
                          <ArrowRight className="size-4 text-primary" />
                        </motion.div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={stepIndex === 0}
                  onClick={() => {
                    setPlaying(false);
                    setStepIndex((i) => Math.max(0, i - 1));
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
                    if (stepIndex >= scenario.steps.length - 1) setStepIndex(0);
                    setPlaying((p) => !p);
                  }}
                  className="gap-1"
                >
                  <Play className="size-3.5" />
                  {playing ? "暂停" : "自动播放"}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={stepIndex >= scenario.steps.length - 1}
                  onClick={() => {
                    setPlaying(false);
                    setStepIndex((i) => Math.min(scenario.steps.length - 1, i + 1));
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
                    setPlaying(false);
                    setStepIndex(0);
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  重置
                </Button>
              </div>
              <Badge variant="outline" className="font-mono text-[11px]">
                步骤 {stepIndex + 1} / {scenario.steps.length}
              </Badge>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
            <div className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-3">
              <AgentActivity
                items={activityItems}
                status={stepIndex < scenario.steps.length - 1 ? "working" : "complete"}
                defaultOpen
                summary={`已完成 ${stepIndex + 1} 步交接`}
              />
              <p className="rounded-md bg-muted/50 p-2.5 text-xs leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">这一步发生了什么：</span>
                {currentStep.caption}
              </p>
            </div>

            <CodeBlock
              code={currentStep.payload}
              language="json"
              filename={`turn-step-${stepIndex + 1}.json`}
              maxHeight={230}
              labels={{ ready: currentStep.actor.toUpperCase(), copy: "复制载荷", copied: "已复制" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
