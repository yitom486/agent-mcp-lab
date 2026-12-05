import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Command,
  Compass,
  FileCode2,
  Home,
  Layers,
  MessageSquare,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { useEffect } from "react";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import {
  AnimatedSidebar,
  AnimatedSidebarContent,
  AnimatedSidebarFooter,
  AnimatedSidebarGroup,
  AnimatedSidebarGroupContent,
  AnimatedSidebarGroupLabel,
  AnimatedSidebarHeader,
  AnimatedSidebarInset,
  AnimatedSidebarMenu,
  AnimatedSidebarMenuButton,
  AnimatedSidebarMenuItem,
  AnimatedSidebarProvider,
  AnimatedSidebarRail,
} from "@/components/motion/animated-sidebar";
import { BouncyAccordion, type BouncyAccordionItem } from "@/components/motion/bouncy-accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { CommandPalette, type CommandItem } from "@/components/motion/command-palette";
import { StatusIcon } from "@/components/motion/status-icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { ThemeToggle } from "@/components/motion/theme-toggle";
import { CodeSpotlight } from "@/components/teaching/CodeSpotlight";
import { LabChatDrawer, LabChatSurface } from "@/components/teaching/LabChatDrawer";
import { MarkdownProse } from "@/components/teaching/MarkdownProse";
import { OpsStatusDrawer } from "@/components/teaching/OpsStatusDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { COURSE_MODULES, type ModuleId, type PerspectiveFilter } from "@/data/modules";
import { useOpsTelemetry } from "@/hooks/useOpsTelemetry";
import { Module0Playground } from "@/pages/Module0Playground";
import { Module1Playground } from "@/pages/Module1Playground";
import { Module2Playground } from "@/pages/Module2Playground";
import { Module3Playground } from "@/pages/Module3Playground";
import { Module4Playground } from "@/pages/Module4Playground";
import { Module5Playground } from "@/pages/Module5Playground";
import { OverviewPage } from "@/pages/OverviewPage";
import { useLabStore } from "@/stores/useLabStore";

const MODULE_ICONS = {
  0: BookOpen,
  1: Wrench,
  2: Terminal,
  3: Layers,
  4: FileCode2,
  5: ShieldCheck,
} as const;

function renderPlayground(moduleId: ModuleId) {
  switch (moduleId) {
    case 0:
      return <Module0Playground />;
    case 1:
      return <Module1Playground />;
    case 2:
      return <Module2Playground />;
    case 3:
      return <Module3Playground />;
    case 4:
      return <Module4Playground />;
    case 5:
      return <Module5Playground />;
    default: {
      const exhaustive: never = moduleId;
      return exhaustive;
    }
  }
}

export function WorkbenchShell() {
  const {
    activeView,
    perspective,
    presentationMode,
    sidebarOpen,
    chatDrawerOpen,
    chatDockMode,
    commandPaletteOpen,
    setActiveView,
    nextView,
    prevView,
    setPerspective,
    togglePresentationMode,
    setSidebarOpen,
    setOpsDrawerOpen,
    setChatDrawerOpen,
    setCommandPaletteOpen,
  } = useLabStore();

  const { snapshot } = useOpsTelemetry();

  const currentModule =
    activeView === "overview"
      ? null
      : (COURSE_MODULES.find((m) => m.id === activeView) ?? COURSE_MODULES[0]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowRight" && !event.metaKey && !event.ctrlKey) {
        nextView();
      } else if (event.key === "ArrowLeft" && !event.metaKey && !event.ctrlKey) {
        prevView();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nextView, prevView]);

  const opsIconStatus =
    snapshot.status === "outage"
      ? "error"
      : snapshot.status === "degraded"
        ? "warning"
        : "success";

  const opsBadgeStatus =
    snapshot.status === "outage"
      ? "danger"
      : snapshot.status === "degraded"
        ? "warning"
        : "success";

  const opsBadgeLabel =
    snapshot.status === "outage"
      ? "503 熔断中"
      : snapshot.status === "degraded"
        ? "性能退化"
        : "运行正常";

  const commandItems: CommandItem[] = [
    {
      id: "overview",
      group: "导读",
      label: "课程总览与新人导读",
      hint: "起点",
      icon: Home,
      keywords: ["overview", "home", "导读", "总览"],
      onSelect: () => setActiveView("overview"),
    },
    ...COURSE_MODULES.map((mod) => ({
      id: `mod-${mod.id}`,
      group: "课程模块",
      label: mod.title,
      hint: mod.timeRange,
      icon: MODULE_ICONS[mod.id],
      keywords: [mod.slug, mod.shortTitle, mod.phaseLabel],
      onSelect: () => setActiveView(mod.id),
    })),
    {
      id: "action-ops-drawer",
      group: "快捷操作",
      label: "打开实时运维与故障注入抽屉",
      icon: Terminal,
      onSelect: () => setOpsDrawerOpen(true),
    },
    {
      id: "action-chat-drawer",
      group: "快捷操作",
      label: "打开 AI 运维对话台 (@yitom/chat + pi)",
      icon: MessageSquare,
      keywords: ["chat", "pi", "mcp", "对话", "真机"],
      onSelect: () => setChatDrawerOpen(true),
    },
    {
      id: "action-presentation",
      group: "快捷操作",
      label: presentationMode ? "退出演讲模式" : "进入演讲模式",
      icon: MonitorPlay,
      onSelect: () => togglePresentationMode(),
    },
  ];

  const sourceAnchorAccordion: BouncyAccordionItem[] = currentModule
    ? [
        {
          id: "source-anchors",
          title: `源码溯源锚点（点击查看 ../pi 与 ../montree 对应的 ${currentModule.sourceAnchors.length} 处真实文件）`,
          description: (
            <div className="space-y-2 pt-1">
              {currentModule.sourceAnchors.map((anchor) => (
                <div
                  key={`${anchor.repo}-${anchor.path}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {anchor.repo}
                    </Badge>
                    <span className="font-mono text-foreground">
                      {anchor.path}
                      {anchor.lineRange ? `#${anchor.lineRange}` : ""}
                    </span>
                  </div>
                  <span className="text-muted-foreground">{anchor.role}</span>
                </div>
              ))}
            </div>
          ),
        },
      ]
    : [];

  const guidingQuestionAccordion: BouncyAccordionItem[] = currentModule
    ? currentModule.guidingQuestions.map((item, idx) => ({
        id: `q${idx}`,
        title: `问题 ${idx + 1}：${item.question}`,
        description: (
          <p className="text-xs leading-relaxed text-foreground/90">{item.answer}</p>
        ),
      }))
    : [];

  return (
    <AnimatedSidebarProvider
      open={sidebarOpen}
      onOpenChange={setSidebarOpen}
      style={{ "--sidebar-width": "256px", "--sidebar-width-icon": "64px" }}
    >
      <div className="flex min-h-svh w-full overflow-x-clip bg-background text-foreground">
        <AnimatedSidebar collapsible="offcanvas" variant="sidebar">
          <AnimatedSidebarHeader className="border-b border-sidebar-border px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-mono text-xs font-semibold tracking-tight text-foreground">
                  agent-mcp-lab
                </div>
                <div className="text-[11px] text-muted-foreground">
                  90–120 min 双案例实验台
                </div>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                v0.2
              </Badge>
            </div>
          </AnimatedSidebarHeader>

          <AnimatedSidebarContent>
            <AnimatedSidebarGroup>
              <AnimatedSidebarGroupLabel>新人导读</AnimatedSidebarGroupLabel>
              <AnimatedSidebarGroupContent>
                <AnimatedSidebarMenu>
                  <AnimatedSidebarMenuItem>
                    <AnimatedSidebarMenuButton
                      icon={<Home className="size-4" />}
                      isActive={activeView === "overview"}
                      onSelect={() => setActiveView("overview")}
                      badge={
                        <span className="font-mono text-[10px] text-muted-foreground">
                          起点
                        </span>
                      }
                    >
                      <span>课程总览与路线图</span>
                    </AnimatedSidebarMenuButton>
                  </AnimatedSidebarMenuItem>
                </AnimatedSidebarMenu>
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>

            <AnimatedSidebarGroup>
              <AnimatedSidebarGroupLabel>六大实战模块</AnimatedSidebarGroupLabel>
              <AnimatedSidebarGroupContent>
                <AnimatedSidebarMenu>
                  {COURSE_MODULES.map((mod) => {
                    const Icon = MODULE_ICONS[mod.id];
                    const isFocusedPerspective =
                      perspective === "all" ||
                      mod.focusPerspectives.includes(perspective);
                    return (
                      <AnimatedSidebarMenuItem key={mod.id}>
                        <AnimatedSidebarMenuButton
                          icon={<Icon className="size-4" />}
                          isActive={activeView === mod.id}
                          onSelect={() => setActiveView(mod.id)}
                          badge={
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {mod.durationMinutes}m
                            </span>
                          }
                          className={isFocusedPerspective ? undefined : "opacity-50"}
                        >
                          <span className="truncate">
                            {mod.id}. {mod.shortTitle}
                          </span>
                        </AnimatedSidebarMenuButton>
                      </AnimatedSidebarMenuItem>
                    );
                  })}
                </AnimatedSidebarMenu>
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>
          </AnimatedSidebarContent>

          <AnimatedSidebarFooter className="text-[11px] text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>方向键左右切关</span>
              <span className="font-mono">Cmd/Ctrl + K</span>
            </div>
          </AnimatedSidebarFooter>

          <AnimatedSidebarRail />
        </AnimatedSidebar>

        <AnimatedSidebarInset className="flex min-w-0 flex-1 flex-col overflow-x-clip">
          <header className="sticky top-0 z-30 flex h-[54px] shrink-0 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label={sidebarOpen ? "收起模块导航" : "展开模块导航"}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="size-4" />
                ) : (
                  <PanelLeftOpen className="size-4" />
                )}
              </Button>

              <Separator orientation="vertical" className="h-4" />

              <div className="hidden items-center gap-2 sm:flex">
                <span className="font-mono text-xs text-muted-foreground">
                  {currentModule ? `模块 ${currentModule.id}/5` : "总览"}
                </span>
                <span className="truncate text-xs font-medium text-foreground">
                  {currentModule ? currentModule.shortTitle : "课程总览与新人导读"}
                </span>
                {currentModule ? (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {currentModule.timeRange}
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
              <Tabs<PerspectiveFilter>
                value={perspective}
                onValueChange={setPerspective}
                variant="segment"
                className="hidden md:block"
              >
                <TabsList className="border border-border bg-muted/60">
                  <TabsTrigger value="all" className="px-2.5 py-1 text-xs">
                    全景
                  </TabsTrigger>
                  <TabsTrigger value="pi" className="px-2.5 py-1 text-xs">
                    pi 视角
                  </TabsTrigger>
                  <TabsTrigger value="montree" className="px-2.5 py-1 text-xs">
                    montree 视角
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpsDrawerOpen(true)}
                className="gap-2 rounded-full px-3"
              >
                <StatusIcon status={opsIconStatus} size={15} decorative />
                <span className="hidden text-xs sm:inline">站点运维</span>
                <AnimatedBadge status={opsBadgeStatus} size="sm">
                  {opsBadgeLabel}
                </AnimatedBadge>
              </Button>

              <Button
                type="button"
                variant={chatDrawerOpen ? "default" : "outline"}
                size="sm"
                onClick={() => setChatDrawerOpen(!chatDrawerOpen)}
                className="gap-1.5 rounded-full px-3"
              >
                <MessageSquare className={chatDrawerOpen ? "size-3.5" : "size-3.5 text-primary"} />
                <span className="hidden text-xs sm:inline">AI 对话台</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label="打开命令面板"
              >
                <Command className="size-3.5" />
              </Button>

              <Button
                type="button"
                variant={presentationMode ? "default" : "outline"}
                size="sm"
                onClick={togglePresentationMode}
                className="gap-1.5"
              >
                <MonitorPlay className="size-3.5" />
                <span className="hidden lg:inline">
                  {presentationMode ? "退出演讲" : "演讲模式"}
                </span>
              </Button>

              <ThemeToggle
                variant="circle"
                start="top-right"
                labels={{
                  switchToLight: "切换浅色主题",
                  switchToDark: "切换深色主题",
                }}
              />
            </div>
          </header>

          <div
            className={
              presentationMode
                ? "mx-auto w-full max-w-6xl flex-1 space-y-6 px-6 py-6"
                : "mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-5 md:px-6"
            }
          >
            {currentModule === null ? (
              <OverviewPage />
            ) : (
              <>
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{currentModule.phaseLabel}</Badge>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {currentModule.timeRange}
                    </Badge>
                    {currentModule.focusPerspectives.map((item) => (
                      <Badge key={item} variant="outline" className="font-mono text-[11px]">
                        {item}
                      </Badge>
                    ))}
                  </div>
                  <h1
                    className={
                      presentationMode
                        ? "text-2xl font-bold tracking-tight text-foreground"
                        : "text-xl font-bold tracking-tight text-foreground"
                    }
                  >
                    {currentModule.title}
                  </h1>

                  <div className="grid gap-3 md:grid-cols-2">
                    <Alert variant="info">
                      <AlertIcon />
                      <AlertContent>
                        <AlertTitle>前因后果 · 为什么讲这一关？</AlertTitle>
                        <AlertDescription className="text-xs leading-relaxed">
                          {currentModule.whyHere}
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                    <Alert variant="default">
                      <AlertIcon />
                      <AlertContent>
                        <AlertTitle>生活化类比</AlertTitle>
                        <AlertDescription className="text-xs leading-relaxed">
                          {currentModule.analogy}
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                  </div>
                </section>

                <Card size="compact" variant="outlined">
                  <CardHeader className="pb-2">
                    <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
                      <BookOpen className="size-4 text-primary" />
                      <CardTitle className="text-base">一、背景与来龙去脉（新人直读版）</CardTitle>
                    </div>
                    <CardDescription className="text-xs">
                      先读清问题和解法，再上手操作下面的实验台（不折叠隐藏）。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-foreground">
                        为什么需要它 &amp; 演进三步
                      </div>
                      <div className="grid gap-2.5 md:grid-cols-3">
                        {currentModule.evolutionStages.map((item, idx) => (
                          <div
                            key={item.stage}
                            className="rounded-lg border border-border bg-muted/35 p-3"
                          >
                            <Badge
                              variant={idx === currentModule.evolutionStages.length - 1 ? "default" : "outline"}
                              className="font-mono text-[10px]"
                            >
                              {item.stage}
                            </Badge>
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                              <span className="font-medium text-foreground">痛点：</span>
                              {item.problem}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                              <span className="font-medium text-primary">解法：</span>
                              {item.solution}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-foreground">
                        带着这 3 个核心问题读本节
                      </div>
                      <BouncyAccordion
                        key={`questions-${currentModule.id}`}
                        items={guidingQuestionAccordion}
                        defaultValue="q0"
                        collapsible
                      />
                    </div>

                    <MarkdownProse content={currentModule.lectureMarkdown} />

                    <div className="rounded-lg border border-border bg-muted/35 p-3">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <CheckCircle2 className="size-3.5 text-primary" />
                        本节 3 条带走结论
                      </div>
                      <ul className="space-y-1.5 text-xs text-muted-foreground">
                        {currentModule.takeaways.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>

                <Card size={presentationMode ? "default" : "compact"}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle>二、亲手试一试：{currentModule.playgroundTitle}</CardTitle>
                        <CardDescription>{currentModule.playgroundHint}</CardDescription>
                      </div>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        交互实验台
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="rounded-lg border border-primary/25 bg-accent/50 p-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Compass className="size-3.5 text-primary" />
                        建议操作顺序
                      </div>
                      <ol className="space-y-1 text-xs text-muted-foreground">
                        {currentModule.trySteps.map((step, i) => (
                          <li key={step}>
                            {i + 1}. {step}
                          </li>
                        ))}
                      </ol>
                    </div>

                    {renderPlayground(currentModule.id)}
                  </CardContent>
                </Card>

                <Card size="compact">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">三、关键代码长什么样（10–25 行核心切片）</CardTitle>
                    <CardDescription className="text-xs">
                      绝不贴整份长文件；点击右侧任意讲解卡片，左侧自动高亮对应 2–5 行代码。
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <CodeSpotlight
                      key={currentModule.excerpt.id}
                      excerpt={currentModule.excerpt}
                    />
                  </CardContent>
                </Card>

                <BouncyAccordion items={sourceAnchorAccordion} />

                <Card size="compact" variant="muted">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4">
                    <div className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">下一关预告：</span>
                      {currentModule.nextBridge}
                    </div>
                    {currentModule.id < 5 ? (
                      <Button type="button" size="sm" onClick={nextView} className="gap-1.5">
                        进入模块 {currentModule.id + 1}
                        <ArrowRight className="size-3.5" />
                      </Button>
                    ) : (
                      <Button type="button" size="sm" variant="outline" onClick={() => setActiveView("overview")}>
                        回到课程总览
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </>
            )}

            <footer className="flex items-center justify-between border-t border-border pt-4 pb-6">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={activeView === "overview"}
                onClick={prevView}
                className="gap-1.5"
              >
                <ArrowLeft className="size-3.5" />
                上一页
              </Button>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant={activeView === "overview" ? "default" : "ghost"}
                  size="xs"
                  onClick={() => setActiveView("overview")}
                >
                  总览
                </Button>
                {COURSE_MODULES.map((mod) => (
                  <Button
                    key={mod.id}
                    type="button"
                    variant={mod.id === activeView ? "default" : "ghost"}
                    size="xs"
                    onClick={() => setActiveView(mod.id as ModuleId)}
                    className="font-mono"
                  >
                    {mod.id}
                  </Button>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={activeView === 5}
                onClick={nextView}
                className="gap-1.5"
              >
                下一页
                <ArrowRight className="size-3.5" />
              </Button>
            </footer>
          </div>
        </AnimatedSidebarInset>

        {chatDrawerOpen && chatDockMode === "docked" ? (
          <aside className="hidden lg:flex h-svh sticky top-0 w-[350px] xl:w-[400px] 2xl:w-[450px] max-w-[42vw] min-w-0 shrink-0 flex-col overflow-hidden border-l border-border bg-background z-20">
            <LabChatSurface />
          </aside>
        ) : null}
      </div>

      <OpsStatusDrawer />
      <LabChatDrawer />

      <CommandPalette
        items={commandItems}
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        placeholder="搜索模块、视角或快捷操作…"
        emptyMessage="没有匹配的模块或命令"
        labels={{
          placeholder: "搜索模块、视角或快捷操作…",
          empty: "没有匹配的模块或命令",
          navigate: "切换",
          select: "进入",
          dismiss: "关闭",
        }}
      />
    </AnimatedSidebarProvider>
  );
}
