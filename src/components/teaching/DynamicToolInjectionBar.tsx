import { Cpu, MessageSquare, Network, Plug, Power, ShieldAlert } from "lucide-react";
import { useEffect } from "react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { Switch } from "@/components/motion/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLabStore } from "@/stores/useLabStore";
import {
  LAB_TOOL_CATALOG,
  type ToolGroupKind,
  useToolInjectionStore,
} from "@/stores/useToolInjectionStore";

interface DynamicToolInjectionBarProps {
  readonly compact?: boolean;
  readonly highlightGroup?: ToolGroupKind;
  readonly className?: string;
}

export function DynamicToolInjectionBar({
  compact = false,
  highlightGroup,
  className,
}: DynamicToolInjectionBarProps) {
  const {
    nativeTools,
    mcpTools,
    lastSyncedSource,
    toggleNativeTool,
    toggleMcpTool,
    setGroupTools,
    applyPreset,
    hydrateFromServer,
  } = useToolInjectionStore();
  const setChatDrawerOpen = useLabStore((state) => state.setChatDrawerOpen);

  useEffect(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  const isBuiltinOnly = nativeTools.length === 0 && mcpTools.length === 0;
  const isNativeOnly = nativeTools.length === 3 && mcpTools.length === 0;
  const isMcpOnly = nativeTools.length === 0 && mcpTools.length === 3;
  const isBoth = nativeTools.length === 3 && mcpTools.length === 3;

  const openChatWithPreset = async () => {
    if (highlightGroup === "native" && !isNativeOnly && nativeTools.length === 0) {
      await applyPreset("native-only");
    } else if (highlightGroup === "mcp" && !isMcpOnly && mcpTools.length === 0) {
      await applyPreset("mcp-only");
    }
    setChatDrawerOpen(true);
  };

  if (compact) {
    return (
      <div
        className={cn(
          "min-w-0 rounded-lg border border-border bg-card p-2.5 space-y-2",
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
            <Plug className="size-3.5 text-primary" />
            <span>双通道动态工具开关</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={isBuiltinOnly ? "destructive" : "ghost"}
              onClick={() => void applyPreset("builtin-only")}
              className="h-5 px-1.5 text-[10px]"
            >
              仅内置(0+0)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={isNativeOnly ? "default" : "ghost"}
              onClick={() => void applyPreset("native-only")}
              className="h-5 px-1.5 text-[10px]"
            >
              原生FC(3+0)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={isMcpOnly ? "default" : "ghost"}
              onClick={() => void applyPreset("mcp-only")}
              className="h-5 px-1.5 text-[10px]"
            >
              MCP(0+3)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={isBoth ? "default" : "ghost"}
              onClick={() => void applyPreset("both")}
              className="h-5 px-1.5 text-[10px]"
            >
              双开(3+3)
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="shrink-0 font-mono text-[10px] font-medium text-muted-foreground">
              原生 FC ({nativeTools.length}/3):
            </span>
            {LAB_TOOL_CATALOG.map((tool) => {
              const active = nativeTools.includes(tool.id);
              return (
                <Button
                  key={`c-native-${tool.id}`}
                  type="button"
                  size="xs"
                  variant={active ? "secondary" : "outline"}
                  onClick={() => void toggleNativeTool(tool.id)}
                  className={cn(
                    "h-5 max-w-full gap-1 px-1.5 font-mono text-[10px]",
                    active ? "border-primary/40 text-foreground" : "text-muted-foreground opacity-65",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      active ? "bg-emerald-500" : "bg-muted-foreground/40",
                    )}
                  />
                  <span className="truncate">{tool.nativeName}</span>
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="shrink-0 font-mono text-[10px] font-medium text-muted-foreground">
              MCP ({mcpTools.length}/3):
            </span>
            {LAB_TOOL_CATALOG.map((tool) => {
              const active = mcpTools.includes(tool.id);
              return (
                <Button
                  key={`c-mcp-${tool.id}`}
                  type="button"
                  size="xs"
                  variant={active ? "secondary" : "outline"}
                  onClick={() => void toggleMcpTool(tool.id)}
                  className={cn(
                    "h-5 max-w-full gap-1 px-1.5 font-mono text-[10px]",
                    active ? "border-primary/40 text-foreground" : "text-muted-foreground opacity-65",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      active ? "bg-blue-500" : "bg-muted-foreground/40",
                    )}
                  />
                  <span className="truncate">{tool.nativeName}</span>
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Card size="compact" variant="outlined" className={cn("min-w-0", className)}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Plug className="size-4 text-primary" />
              <CardTitle className="text-sm">
                双分类动态工具注入控制台（原生 Function Calling vs MCP 跨进程协议）
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              左/上组为 pi 进程内原生注册（无 JSON-RPC）；右/下组为独立 stdio MCP Server（带 mcp__lab_ops__ 命名空间）。可任意单独或混合开关，立即在对话台与报文看板对比效果。
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AnimatedBadge
              status={isBuiltinOnly ? "warning" : "success"}
              size="sm"
            >
              原生 {nativeTools.length}/3 · MCP {mcpTools.length}/3
            </AnimatedBadge>
            <Badge variant="outline" className="font-mono text-[10px]">
              {lastSyncedSource === "local-bun" ? "已同步真机 pi" : "离线模拟同步"}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2">
          <Button
            type="button"
            size="xs"
            variant={isBuiltinOnly ? "destructive" : "outline"}
            onClick={() => void applyPreset("builtin-only")}
            className="gap-1"
          >
            <Power className="size-3" />
            仅留 pi 内置 (0 + 0)
          </Button>
          <Button
            type="button"
            size="xs"
            variant={isNativeOnly ? "default" : "outline"}
            onClick={() => void applyPreset("native-only")}
          >
            只开原生 Function Calling (3 + 0)
          </Button>
          <Button
            type="button"
            size="xs"
            variant={isMcpOnly ? "default" : "outline"}
            onClick={() => void applyPreset("mcp-only")}
          >
            只开 MCP Server (0 + 3)
          </Button>
          <Button
            type="button"
            size="xs"
            variant={isBoth ? "default" : "outline"}
            onClick={() => void applyPreset("both")}
          >
            双通道全开对比 (3 + 3)
          </Button>
          <Button
            type="button"
            size="xs"
            variant="secondary"
            onClick={() => void openChatWithPreset()}
            className="gap-1"
          >
            <MessageSquare className="size-3 text-primary" />
            去对话台实测当前组合
          </Button>
        </div>
      </CardHeader>

      <CardContent className="grid gap-3 lg:grid-cols-2">
        <div
          className={cn(
            "rounded-lg border p-3 space-y-2.5",
            highlightGroup === "native"
              ? "border-primary/45 bg-primary/5"
              : "border-border bg-muted/20",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Cpu className="size-3.5 text-primary" />
              <span>分类 1：Function Calling 原生注入</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {nativeTools.length}/3
              </Badge>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() =>
                  void setGroupTools(
                    "native",
                    nativeTools.length === 3 ? [] : LAB_TOOL_CATALOG.map((t) => t.id),
                  )
                }
                className="h-6 px-2 text-[11px]"
              >
                {nativeTools.length === 3 ? "全关原生" : "全开原生"}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {LAB_TOOL_CATALOG.map((tool) => {
              const active = nativeTools.includes(tool.id);
              return (
                <div
                  key={`native-${tool.id}`}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors",
                    active ? "border-primary/35 bg-background" : "border-border bg-muted/30 opacity-70",
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {tool.nativeName}
                      </span>
                      {tool.mutating ? (
                        <Badge variant="destructive" className="gap-1 font-mono text-[9px]">
                          <ShieldAlert className="size-2.5" />
                          需审批
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="font-mono text-[9px]">
                          只读
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">{tool.summary}</p>
                  </div>
                  <Switch
                    checked={active}
                    onCheckedChange={() => void toggleNativeTool(tool.id)}
                    ariaLabel={`Toggle native ${tool.nativeName}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div
          className={cn(
            "rounded-lg border p-3 space-y-2.5",
            highlightGroup === "mcp"
              ? "border-primary/45 bg-primary/5"
              : "border-border bg-muted/20",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Network className="size-3.5 text-primary" />
              <span>分类 2：MCP Server 跨进程注入</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {mcpTools.length}/3
              </Badge>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() =>
                  void setGroupTools(
                    "mcp",
                    mcpTools.length === 3 ? [] : LAB_TOOL_CATALOG.map((t) => t.id),
                  )
                }
                className="h-6 px-2 text-[11px]"
              >
                {mcpTools.length === 3 ? "全关 MCP" : "全开 MCP"}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {LAB_TOOL_CATALOG.map((tool) => {
              const active = mcpTools.includes(tool.id);
              return (
                <div
                  key={`mcp-${tool.id}`}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors",
                    active ? "border-primary/35 bg-background" : "border-border bg-muted/30 opacity-70",
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-mono text-xs font-semibold text-foreground">
                        {tool.mcpName}
                      </span>
                      {tool.mutating ? (
                        <Badge variant="destructive" className="gap-1 font-mono text-[9px]">
                          <ShieldAlert className="size-2.5" />
                          需审批
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="font-mono text-[9px]">
                          只读
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">{tool.summary}</p>
                  </div>
                  <Switch
                    checked={active}
                    onCheckedChange={() => void toggleMcpTool(tool.id)}
                    ariaLabel={`Toggle MCP ${tool.mcpName}`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
