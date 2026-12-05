import { MessageSquare, Plug, Power, ShieldAlert, Wrench } from "lucide-react";
import { useEffect } from "react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { selectLabChatRuntime } from "@/lib/labChatRuntime";
import { cn } from "@/lib/utils";
import { useLabStore } from "@/stores/useLabStore";
import {
  type InjectionProtocolMode,
  LAB_TOOL_CATALOG,
  useToolInjectionStore,
} from "@/stores/useToolInjectionStore";

interface DynamicToolInjectionBarProps {
  readonly compact?: boolean;
  readonly defaultProtocol?: InjectionProtocolMode;
  readonly className?: string;
}

export function DynamicToolInjectionBar({
  compact = false,
  defaultProtocol,
  className,
}: DynamicToolInjectionBarProps) {
  const {
    enabledTools,
    protocolMode,
    lastSyncedSource,
    toggleTool,
    applyPreset,
    setProtocolMode,
    hydrateFromServer,
  } = useToolInjectionStore();
  const setChatDrawerOpen = useLabStore((state) => state.setChatDrawerOpen);

  useEffect(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  useEffect(() => {
    if (defaultProtocol) {
      setProtocolMode(defaultProtocol);
    }
  }, [defaultProtocol, setProtocolMode]);

  const activeCount = enabledTools.length;

  const openChatWithMode = () => {
    if (lastSyncedSource === "local-bun") {
      selectLabChatRuntime(protocolMode === "mcp-stdio" ? "pi-mcp" : "pi-native");
    }
    setChatDrawerOpen(true);
  };

  if (compact) {
    return (
      <div
        className={cn(
          "rounded-lg border border-border bg-card px-3 py-2 space-y-2",
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Plug className="size-3.5 text-primary" />
            <span>动态注入工具</span>
            <Badge variant={activeCount === 0 ? "destructive" : "secondary"} className="font-mono text-[10px]">
              {activeCount}/3
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={activeCount === 0 ? "destructive" : "ghost"}
              onClick={() => void applyPreset("none")}
              className="h-6 px-2 text-[11px]"
            >
              全关(仅留内置)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeCount === 2 ? "default" : "ghost"}
              onClick={() => void applyPreset("readonly")}
              className="h-6 px-2 text-[11px]"
            >
              只读(2)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeCount === 3 ? "default" : "ghost"}
              onClick={() => void applyPreset("full")}
              className="h-6 px-2 text-[11px]"
            >
              全量(3)
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LAB_TOOL_CATALOG.map((tool) => {
            const active = enabledTools.includes(tool.id);
            const displayName =
              protocolMode === "mcp-stdio" ? tool.mcpName : tool.nativeName;
            return (
              <Button
                key={tool.id}
                type="button"
                size="xs"
                variant={active ? "secondary" : "outline"}
                onClick={() => void toggleTool(tool.id)}
                className={cn(
                  "h-6 gap-1.5 px-2 font-mono text-[10px]",
                  active ? "border-primary/40 text-foreground" : "text-muted-foreground opacity-70",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    active ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                />
                {displayName}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <Card size="compact" variant="outlined" className={className}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Wrench className="size-4 text-primary" />
              <CardTitle className="text-sm">
                动态工具注入开关（实时改写模型拿到的 tools[] 与 pi.setActiveTools）
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              工具不是写死一锤子买卖：点击任意按钮立即注入或卸载工具，下方报文看板与 AI 对话台会同步体现差异。
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <AnimatedBadge
              status={activeCount === 0 ? "danger" : activeCount === 3 ? "success" : "warning"}
              size="sm"
            >
              已注入 {activeCount}/3 个工具
            </AnimatedBadge>
            <Badge variant="outline" className="font-mono text-[10px]">
              {lastSyncedSource === "local-bun" ? "已同步 Bun 真机" : "本地模拟同步"}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Tabs<InjectionProtocolMode>
            value={protocolMode}
            onValueChange={setProtocolMode}
            variant="pill"
          >
            <TabsList className="border border-border bg-muted/60">
              <TabsTrigger value="native-fc" className="px-2.5 py-1 text-xs">
                原生 Function Calling 视图
              </TabsTrigger>
              <TabsTrigger value="mcp-stdio" className="px-2.5 py-1 text-xs">
                MCP 命名空间视图 (mcp__lab_ops__)
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={activeCount === 0 ? "destructive" : "outline"}
              onClick={() => void applyPreset("none")}
              className="gap-1"
            >
              <Power className="size-3" />
              关闭自定义工具（仅留 pi 内置）
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeCount === 2 ? "default" : "outline"}
              onClick={() => void applyPreset("readonly")}
            >
              仅注入只读 (2/3)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeCount === 3 ? "default" : "outline"}
              onClick={() => void applyPreset("full")}
            >
              全量注入 (3/3)
            </Button>
            <Button
              type="button"
              size="xs"
              variant="secondary"
              onClick={openChatWithMode}
              className="gap-1"
            >
              <MessageSquare className="size-3 text-primary" />
              去对话台测试当前组合
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-2.5 md:grid-cols-3">
          {LAB_TOOL_CATALOG.map((tool) => {
            const active = enabledTools.includes(tool.id);
            const displayName =
              protocolMode === "mcp-stdio" ? tool.mcpName : tool.nativeName;
            return (
              <div
                key={tool.id}
                className={cn(
                  "rounded-lg border p-3 transition-colors",
                  active
                    ? "border-primary/40 bg-primary/5"
                    : "border-border bg-muted/30 opacity-75",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="truncate font-mono text-xs font-semibold text-foreground">
                      {displayName}
                    </div>
                    <Badge
                      variant={tool.mutating ? "destructive" : "outline"}
                      className="gap-1 font-mono text-[10px]"
                    >
                      {tool.mutating ? <ShieldAlert className="size-2.5" /> : null}
                      {tool.mutating ? "写操作 · 需审批" : "只读"}
                    </Badge>
                  </div>
                  <Switch
                    checked={active}
                    onCheckedChange={() => void toggleTool(tool.id)}
                    ariaLabel={`Toggle ${displayName}`}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {tool.summary}
                </p>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
