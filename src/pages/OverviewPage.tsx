import { ArrowRight, BookOpen, Cpu, Layers, Server, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { ExpandingArrowButton } from "@/components/motion/expanding-arrow-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COURSE_MODULES } from "@/data/modules";
import { useLabStore } from "@/stores/useLabStore";

const PROTAGONISTS = [
  {
    name: "pi（客户端 / 引擎侧）",
    role: "Agent 运行时、原生扩展、MCP Client 与 Code Mode 引擎",
    icon: Terminal,
    desc: "展示一个开放宿主如何通过 pi.registerTool() 原生接入工具，以及在连接外部 MCP 时如何治理配置信任、命名碰撞、20 KB 截断与 QuickJS 沙箱编排。",
  },
  {
    name: "montree（服务端 / 桌面应用侧）",
    role: "Electron 多窗口 MCP 2.0 Server 与 Code Mode 真实消费方",
    icon: Server,
    desc: "展示真实桌面阅读/编辑产品如何用 Named Pipe + 令牌鉴权绑定每个窗口，并按主聊天/目录制作/翻译三个任务作用域把 38 个工具压进极简上下文。",
  },
  {
    name: "agent-mcp-lab（本教学网站自身）",
    role: "可控故障靶机 · 贯穿上下半场的“一鱼两吃”实战对象",
    icon: Cpu,
    desc: "内置运行态指标与故障开关。上半场手搓 3 个运维工具原生注入 pi 救活它；下半场零改动包成 MCP Server 让不同 Agent 都能运维它。",
  },
] as const;

export function OverviewPage() {
  const { setActiveView, setOpsDrawerOpen } = useLabStore();

  return (
    <div className="space-y-6">
      <Card size="default">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AnimatedBadge status="info" size="sm">
              新人友好 · 全链路交互实验台
            </AnimatedBadge>
            <span className="font-mono text-xs text-muted-foreground">
              90–120 min 课程主线
            </span>
          </div>
          <CardTitle as="h2" className="mt-2 text-2xl font-bold tracking-tight">
            从零看懂大模型是怎么“长出手脚”并安全干活的
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            如果你刚接触 Function Calling、MCP 或 Code Mode，经常被一堆协议名词搞晕，可以按下面这条“遇到问题 -&gt; 想出解法 -&gt; 引出新问题”的因果链一关一关往后走。每个模块都有大白话前因后果、可以随便点坏重算的交互实验台，以及 10–25 行高亮源码切片。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <ExpandingArrowButton
            onClick={() => setActiveView(0)}
            className="bg-primary text-primary-foreground"
          >
            从模块 0 开始体验
          </ExpandingArrowButton>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpsDrawerOpen(true)}
            className="gap-1.5"
          >
            <Sparkles className="size-4 text-primary" />
            先试试注入一个网站 503 故障
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            本实验台的三位主角（双真实开源仓库 + 本站现场靶机）
          </h3>
          <span className="text-xs text-muted-foreground">全程只读引用 ../pi 与 ../montree 真实工程</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {PROTAGONISTS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.name} size="compact" variant="outlined">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent text-primary">
                      <Icon className="size-4" />
                    </span>
                    <CardTitle className="text-sm">{item.name}</CardTitle>
                  </div>
                  <CardDescription className="text-xs font-medium text-foreground/80">
                    {item.role}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            六关因果路线图：为什么技术会一步步演进到今天？
          </h3>
          <span className="text-xs text-muted-foreground">点击任意卡片直达对应模块</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {COURSE_MODULES.map((mod) => (
            <Card
              key={mod.id}
              size="compact"
              interactive
              className="relative transition-colors hover:border-primary/45"
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    模块 {mod.id} · {mod.timeRange}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">{mod.phaseLabel}</span>
                </div>
                <CardTitle className="mt-1 text-sm">{mod.shortTitle}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {mod.whyHere}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2 pt-0">
                <span className="line-clamp-1 text-[11px] text-primary">
                  <BookOpen className="mr-1 inline size-3" />
                  {mod.analogy.slice(0, 32)}…
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setActiveView(mod.id)}
                  className="shrink-0 gap-1"
                >
                  进入
                  <ArrowRight className="size-3" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Card size="compact" variant="muted">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Layers className="size-4 text-primary" />
            <span>
              本课程刻意把「Agent 循环队列调度」与「系统级沙箱对比」留作后续独立专题，让你用两小时把工具调用与 MCP 主线彻底吃透。
            </span>
          </div>
          <Badge variant="outline" className="gap-1 text-[11px]">
            <ShieldCheck className="size-3 text-primary" />
            支持键盘左右键翻页
          </Badge>
        </CardContent>
      </Card>
    </div>
  );
}
