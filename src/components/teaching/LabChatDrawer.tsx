import { useQueryClient } from "@tanstack/react-query";
import {
  AgentPermissionCard,
  ChatComposer,
  ChatEmptyState,
  ChatMessageList,
  ChatPanelHeader,
  ChatStatusBadge,
  shouldShowOrphanPermissionCard,
  useChatSessionStore,
  type ChatSlashCommand,
} from "@yitom/chat";
import { useActiveThread, useChatActions } from "@yitom/chat/chat-session";
import {
  Flame,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Drawer } from "@/components/motion/drawer";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { DynamicToolInjectionBar } from "@/components/teaching/DynamicToolInjectionBar";
import { WireTraceBoard } from "@/components/teaching/WireTraceBoard";
import { Button } from "@/components/ui/button";
import { useOpsTelemetry } from "@/hooks/useOpsTelemetry";
import {
  getAgentStatusSnapshot,
  handleChatRuntimeChanged,
  LAB_CHAT_RUNTIMES,
  labChatStore,
  refreshAgentBackendStatus,
  registerOpsStateRefreshCallback,
  resetActiveLabChat,
  subscribeAgentStatus,
} from "@/lib/labChatRuntime";
import { useLabStore } from "@/stores/useLabStore";
import { useToolInjectionStore } from "@/stores/useToolInjectionStore";
import { useWireTraceStore } from "@/stores/useWireTraceStore";

type SurfaceTab = "chat" | "traces";

const QUICK_PROMPTS: readonly { readonly label: string; readonly prompt: string }[] = [
  {
    label: "巡检健康与日志",
    prompt: "请调用工具查看 agent-mcp-lab 当前健康状态和最近日志，简述现状。",
  },
  {
    label: "诊断 503 并申请修复",
    prompt: "请检查当前健康状态与错误日志，如发现故障请执行恢复动作（等待人工审批）。",
  },
  {
    label: "只查日志不修复",
    prompt: "请只调用 query_lab_logs 查看最近告警或错误记录，不要调用 run_lab_remediation。",
  },
];

const SLASH_COMMANDS: readonly ChatSlashCommand[] = [
  { name: "diagnose", description: "检查健康与日志，并在异常时申请恢复", hint: "巡检" },
  { name: "logs", description: "仅过滤最近错误与告警日志（只读）", hint: "只读" },
  { name: "fix", description: "针对当前故障发起恢复动作申请", hint: "修复" },
];

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return isDesktop;
}

export function LabChatSurface() {
  const { chatDockMode, setChatDrawerOpen, toggleChatDockMode } = useLabStore();
  const { snapshot, backendMode, toggleFault } = useOpsTelemetry();
  const { resolvedTheme } = useTheme();
  const queryClient = useQueryClient();
  const [surfaceTab, setSurfaceTab] = useState<SurfaceTab>("chat");
  const [draft, setDraft] = useState<string>("");

  const chatState = useChatSessionStore(labChatStore);
  const activeThread = useActiveThread(labChatStore);
  const actions = useChatActions(labChatStore);
  const backendStatus = useSyncExternalStore(subscribeAgentStatus, getAgentStatusSnapshot);
  const traceCount = useWireTraceStore((s) => s.traces.length);
  const startLiveTraceStream = useWireTraceStore((s) => s.startLiveTraceStream);
  const hydrateFromServer = useToolInjectionStore((s) => s.hydrateFromServer);

  useEffect(() => {
    return registerOpsStateRefreshCallback(() => {
      void queryClient.invalidateQueries({ queryKey: ["ops-health"] });
    });
  }, [queryClient]);

  useEffect(() => {
    return startLiveTraceStream();
  }, [startLiveTraceStream]);

  useEffect(() => {
    void refreshAgentBackendStatus();
    void hydrateFromServer();
  }, [hydrateFromServer]);

  const activeRuntimeId = chatState.modelConfig.runtimeId;
  const isLiveMode = activeRuntimeId === "pi-native" || activeRuntimeId === "pi-mcp";
  const has503 = snapshot.activeFaults.error503;
  const messages = activeThread?.feed.messages ?? [];
  const prompting = messages.some(
    (m) => (m.role === "agent" || m.role === "thought") && Boolean(m.streaming),
  );
  const showOrphanApproval = shouldShowOrphanPermissionCard(
    chatState.pendingPermission,
    messages,
  );
  const themeMode = resolvedTheme === "dark" ? "dark" : "light";

  const badgeTone = isLiveMode
    ? backendStatus.available
      ? "positive"
      : backendStatus.checked
        ? "warning"
        : "neutral"
    : "neutral";

  const backendTag =
    backendMode === "vite-embedded"
      ? "Vite 内嵌"
      : backendMode === "sidecar"
        ? "Bun 服务"
        : "离线";

  const badgeLabel = isLiveMode
    ? backendStatus.available
      ? `真机 pi ${backendStatus.piVersion ?? "ready"} · ${backendTag}`
      : "未连后端（可切离线模拟）"
    : "离线模拟模式";

  const handleSubmit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    actions.sendText(trimmed);
    setDraft("");
    return true;
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <ChatPanelHeader
        title="AI 运维对话台"
        status={
          <ChatStatusBadge
            tone={badgeTone}
            label={badgeLabel}
            pulse={isLiveMode && backendStatus.available}
            title={
              backendStatus.piPath
                ? `pi path: ${backendStatus.piPath}`
                : "本地执行 bun run dev 时自动内嵌直连本机 pi"
            }
          />
        }
        subtitle={
          isLiveMode && backendStatus.available
            ? "自动复用 ~/.pi/agent 登录态，真机执行并实时捕获脱敏报文"
            : "内置状态机演示闭环；本地运行 bun run dev 可无感直连真机 pi"
        }
        actions={
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={has503 ? "destructive" : "outline"}
              onClick={() => toggleFault("error503", !has503)}
              className="gap-1 text-[11px]"
            >
              <Flame className="size-3" />
              {has503 ? "恢复 503" : "注入 503"}
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                void resetActiveLabChat();
              }}
              title="清空对话"
              className="gap-1 px-1.5 text-[11px]"
            >
              <RotateCcw className="size-3" />
              清空
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={toggleChatDockMode}
              title={chatDockMode === "docked" ? "切换为浮层抽屉" : "固定到右侧分栏"}
              className="hidden lg:inline-flex"
            >
              {chatDockMode === "docked" ? (
                <PanelRightOpen className="size-3.5" />
              ) : (
                <PanelRightClose className="size-3.5" />
              )}
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={() => setChatDrawerOpen(false)}
              title="收起对话台"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        }
      />

      <div className="shrink-0 space-y-2 border-b border-border bg-muted/20 px-3 py-2">
        <Tabs<SurfaceTab>
          value={surfaceTab}
          onValueChange={setSurfaceTab}
          variant="segment"
        >
          <TabsList className="grid w-full grid-cols-2 border border-border bg-background">
            <TabsTrigger value="chat" className="gap-1.5 py-1 text-xs">
              <MessageSquare className="size-3.5" />
              实时对话
            </TabsTrigger>
            <TabsTrigger value="traces" className="gap-1.5 py-1 text-xs">
              <ShieldCheck className="size-3.5" />
              报文看板 ({traceCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <DynamicToolInjectionBar compact />
      </div>

      {surfaceTab === "chat" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col px-3 pt-2">
            <ChatMessageList
              key={activeThread?.id ?? "default-thread"}
              threadId={activeThread?.id ?? "default-thread"}
              messages={messages}
              theme={themeMode}
              prompting={prompting}
              pendingPermission={chatState.pendingPermission}
              onPermissionRespond={actions.respondPermission}
              className="min-h-0 flex-1"
              emptyState={
                <ChatEmptyState
                  icon={<Terminal className="size-5 text-primary" />}
                  title="用自然语言运维教学网站"
                  description="点上方「注入 503」制造故障，再点下方快捷指令或自己提问；开关工具即可对比有无注入下的模型行为与报文差异。"
                  hint="输入 / 可呼出 /diagnose、/logs、/fix 快捷命令"
                  action={
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      {QUICK_PROMPTS.map((item) => (
                        <Button
                          key={item.label}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => actions.sendText(item.prompt)}
                          className="text-[11px]"
                        >
                          {item.label}
                        </Button>
                      ))}
                    </div>
                  }
                />
              }
            />

            {showOrphanApproval && chatState.pendingPermission ? (
              <div className="pb-2">
                <AgentPermissionCard
                  pending={chatState.pendingPermission}
                  onRespond={actions.respondPermission}
                />
              </div>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border/60 bg-background px-3 py-2.5">
            <ChatComposer
              value={draft}
              onValueChange={setDraft}
              onSubmit={handleSubmit}
              running={prompting}
              onStop={() => actions.cancel()}
              commands={SLASH_COMMANDS}
              placeholder="输入运维指令，或输入 / 选择快捷命令…"
              toolbarStart={
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="运行模式"
                    value={activeRuntimeId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      actions.selectRuntime(nextId);
                      handleChatRuntimeChanged(nextId);
                      if (nextId === "pi-native" || nextId === "pi-mcp") {
                        void refreshAgentBackendStatus();
                      }
                    }}
                    className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {LAB_CHAT_RUNTIMES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name}
                      </option>
                    ))}
                  </select>
                  {messages.length > 0 ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => actions.sendText(QUICK_PROMPTS[1].prompt)}
                      className="h-7 px-2 text-[11px] text-muted-foreground"
                    >
                      快速排障
                    </Button>
                  ) : null}
                </div>
              }
            />
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <WireTraceBoard />
        </div>
      )}
    </div>
  );
}

export function LabChatDrawer() {
  const { chatDrawerOpen, chatDockMode, setChatDrawerOpen } = useLabStore();
  const isDesktop = useIsDesktop();
  const showOverlayDrawer = chatDrawerOpen && (chatDockMode === "drawer" || !isDesktop);

  return (
    <Drawer
      open={showOverlayDrawer}
      onOpenChange={setChatDrawerOpen}
      side="right"
      ariaLabel="AI 运维对话台（@yitom/chat + pi 联动）"
      className="w-full max-w-xl border-l border-border bg-background p-0"
    >
      {showOverlayDrawer ? <LabChatSurface /> : null}
    </Drawer>
  );
}
