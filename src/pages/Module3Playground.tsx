import { ArrowRight, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/agents/code-block";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { StatusIcon } from "@/components/motion/status-icon";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Timeline, type TimelineEvent } from "@/components/motion/timeline";
import { CodeSpotlight } from "@/components/teaching/CodeSpotlight";
import { DynamicToolInjectionBar } from "@/components/teaching/DynamicToolInjectionBar";
import { WireTraceBoard } from "@/components/teaching/WireTraceBoard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MCP_HOST_EXCERPT, MCP_SERVER_EXCERPT } from "@/data/toolCodeExcerpts";
import {
  MCP_CONFIG_PRESETS,
  MCP_EVOLUTION_TIMELINE,
  OFFICIAL_SDK_SNIPPET,
  RAW_JSONRPC_SNIPPET,
  RPC_SEQUENCE_SCRIPTS,
  TRANSPORT_SPECS,
  type TransportKind,
  validateMcpConfigText,
} from "@/data/labFixtures";
import { cn } from "@/lib/utils";

type Lab3Tab = "rpc-vs-sdk" | "evolution" | "config-pipe-trace" | "live-mcp-injection";
type WindowTopologyKey = "win-a" | "win-b" | "wsl" | "toc" | "translation";

const WINDOW_TOPOLOGY: Record<
  WindowTopologyKey,
  { readonly title: string; readonly pipe: string; readonly scope: string; readonly note: string }
> = {
  "win-a": {
    title: "主窗口 A（精读电子书）",
    pipe: "\\\\.\\pipe\\montree-9f1a (5s 令牌鉴权)",
    scope: "montree（主聊天作用域）",
    note: "与窗口 B 完全隔离：即使同时开两本书，Agent A 绝不会读错窗口 B 的选区。",
  },
  "win-b": {
    title: "主窗口 B（编辑 Markdown）",
    pipe: "\\\\.\\pipe\\montree-c40e (独立随机令牌)",
    scope: "montree（自动切换 text 写工具档位）",
    note: "独立 Named Pipe / Unix Socket，关闭窗口即销毁 socket 文件。",
  },
  wsl: {
    title: "Windows + WSL 跨环境 Agent",
    pipe: "WSLENV=MONTREE_MCP_PIPE/u -> /mnt/c/.../mcp-stdio.js",
    scope: "montree（不复制 AI 账号凭证）",
    note: "通过 WSLENV 把窗口管道配置与正斜杠路径透传进 WSL，依然走标准 stdio MCP。",
  },
  toc: {
    title: "扫描版 PDF 目录制作副会话",
    pipe: "\\\\.\\pipe\\montree-toc-77b2",
    scope: "montree-toc（仅 4 工具 · 2.7 KB）",
    note: "只挂载 toc_list_draft / replace_all / upsert / delete，与主聊天双向不可见。",
  },
  translation: {
    title: "AI 划词翻译专用会话",
    pipe: "\\\\.\\pipe\\montree-tr-12d0",
    scope: "translation（仅 1 工具 · 0.9 KB）",
    note: "只许流式提交 montree_translation_emit，直接拒绝任何工作区读取请求。",
  },
};

export function Module3Playground() {
  const [tab, setTab] = useState<Lab3Tab>("rpc-vs-sdk");
  const [transport, setTransport] = useState<TransportKind>("legacy-sse");
  const [gatewayDrop, setGatewayDrop] = useState<boolean>(false);
  const [twoReplicas, setTwoReplicas] = useState<boolean>(true);
  const [configText, setConfigText] = useState<string>(MCP_CONFIG_PRESETS[0].json);
  const [windowKey, setWindowKey] = useState<WindowTopologyKey>("win-a");
  const [scriptId, setScriptId] = useState<string>(RPC_SEQUENCE_SCRIPTS[0].id);
  const [rpcStepIdx, setRpcStepIdx] = useState<number>(0);

  const selectedTransport =
    TRANSPORT_SPECS.find((item) => item.id === transport) ?? TRANSPORT_SPECS[0];

  const transportFailed =
    (gatewayDrop && !selectedTransport.onGatewayDisconnect.ok) ||
    (twoReplicas && !selectedTransport.onTwoReplicas.ok);

  const validation = useMemo(() => validateMcpConfigText(configText), [configText]);

  const currentScript =
    RPC_SEQUENCE_SCRIPTS.find((s) => s.id === scriptId) ?? RPC_SEQUENCE_SCRIPTS[0];
  const currentRpcStep = currentScript.steps[rpcStepIdx] ?? currentScript.steps[0];
  const currentTopo = WINDOW_TOPOLOGY[windowKey];

  const timelineEvents: TimelineEvent[] = useMemo(
    () =>
      MCP_EVOLUTION_TIMELINE.map((item) => ({
        id: item.id,
        date: item.date,
        title: item.title,
        meta: item.meta,
        media: (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {item.summary}
          </p>
        ),
      })),
    [],
  );

  return (
    <Tabs<Lab3Tab> value={tab} onValueChange={setTab} variant="underline">
      <TabsList className="w-full justify-start">
        <TabsTrigger value="rpc-vs-sdk">1. 裸 JSON-RPC 祛魅 vs 官方 SDK</TabsTrigger>
        <TabsTrigger value="evolution">2. 演进时间轴与传输撞墙模拟</TabsTrigger>
        <TabsTrigger value="config-pipe-trace">3. 配置校验 / 任务管道 / 报文回放</TabsTrigger>
        <TabsTrigger value="live-mcp-injection">4. 实机 MCP 动态注入 &amp; 报文看板</TabsTrigger>
      </TabsList>

      <TabsContent value="rpc-vs-sdk" className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          {[
            { name: "Request", desc: "带 id + method + params，期待对方返回同 id 的 result 或 error。" },
            { name: "Response", desc: "带同 id；注意工具业务失败放 result.isError: true，不崩协议。" },
            { name: "Notification", desc: "不带 id 的单向通知，如 progress 进度续期、tools/list_changed。" },
            { name: "传输无关", desc: "同一套 JSON 信封可跑在 stdio 管道、Unix Socket 或 HTTP 上。" },
          ].map((item) => (
            <div key={item.name} className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="font-mono text-xs font-semibold text-foreground">{item.name}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">左：18 行手搓裸 JSON-RPC（看透本质没魔法）</span>
              <Badge variant="outline">readline + stdout</Badge>
            </div>
            <CodeBlock
              code={RAW_JSONRPC_SNIPPET}
              language="typescript"
              filename="raw-jsonrpc-server.ts"
              maxHeight={300}
              labels={{ ready: "裸写协议", copy: "复制", copied: "已复制" }}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">右：10 行官方 MCP SDK（业务函数零改动接入）</span>
              <Badge variant="secondary">@modelcontextprotocol/sdk</Badge>
            </div>
            <CodeBlock
              code={OFFICIAL_SDK_SNIPPET}
              language="typescript"
              filename="demos/mcp-lab-ops-server.ts"
              maxHeight={300}
              labels={{ ready: "SDK 声明式封装", copy: "复制", copied: "已复制" }}
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent value="evolution" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <Timeline
            events={timelineEvents}
            defaultValue="2025-03-26"
            height={220}
            itemWidth={220}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              传输撞墙模拟器：选一个传输代际，再开启右边的云端故障开关
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TRANSPORT_SPECS.map((spec) => (
                <Button
                  key={spec.id}
                  type="button"
                  size="xs"
                  variant={transport === spec.id ? "default" : "outline"}
                  onClick={() => setTransport(spec.id)}
                >
                  {spec.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div>
                <div className="font-medium text-foreground">模拟网关 / Nginx 60 秒空闲断连</div>
                <div className="text-[11px] text-muted-foreground">掐断长期挂起的 HTTP 连接</div>
              </div>
              <Switch
                checked={gatewayDrop}
                onCheckedChange={setGatewayDrop}
                ariaLabel="Simulate 60s gateway timeout"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div>
                <div className="font-medium text-foreground">扩到 2 个后端副本（无粘性负载均衡）</div>
                <div className="text-[11px] text-muted-foreground">后续请求随机路由到另一台实例</div>
              </div>
              <Switch
                checked={twoReplicas}
                onCheckedChange={setTwoReplicas}
                ariaLabel="Simulate 2 non-sticky replicas"
              />
            </div>
          </div>

          <div className="grid items-center gap-3 rounded-lg border border-border bg-background p-4 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs font-semibold text-foreground">Agent / Client</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{selectedTransport.connections}</div>
            </div>

            <motion.div
              animate={{ x: transportFailed ? [0, -4, 4, 0] : [0, 5, 0] }}
              transition={{ repeat: Number.POSITIVE_INFINITY, duration: transportFailed ? 0.45 : 1.5 }}
              className="flex justify-center"
            >
              <ArrowRight className={cn("size-5", transportFailed ? "text-destructive" : "text-primary")} />
            </motion.div>

            <div
              className={cn(
                "rounded-lg border p-3",
                transportFailed ? "border-destructive bg-destructive/10" : "border-primary/40 bg-accent",
              )}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <StatusIcon status={transportFailed ? "error" : "success"} size={15} decorative />
                网关 / 负载均衡
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                状态模型：{selectedTransport.statefulLevel}
              </div>
            </div>

            <ArrowRight className={cn("size-5 justify-self-center", transportFailed ? "text-destructive/40" : "text-primary")} />

            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs font-semibold text-foreground">MCP Server 实例</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{selectedTransport.badge}</div>
            </div>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            <Alert variant={selectedTransport.onGatewayDisconnect.ok || !gatewayDrop ? "info" : "destructive"}>
              <AlertIcon />
              <AlertContent>
                <AlertTitle>网关 60s 断连表现</AlertTitle>
                <AlertDescription className="text-xs">{selectedTransport.onGatewayDisconnect.text}</AlertDescription>
              </AlertContent>
            </Alert>
            <Alert variant={selectedTransport.onTwoReplicas.ok || !twoReplicas ? "success" : "destructive"}>
              <AlertIcon />
              <AlertContent>
                <AlertTitle>2 副本负载均衡表现</AlertTitle>
                <AlertDescription className="text-xs">{selectedTransport.onTwoReplicas.text}</AlertDescription>
              </AlertContent>
            </Alert>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="config-pipe-trace" className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card size="compact">
            <CardHeader>
              <CardTitle className="text-sm">pi Client mcp.json 实时校验与命名碰撞检测</CardTitle>
              <CardDescription className="text-xs">
                可直接修改 JSON，实时检测 command/url 冲突、type: "sse" 禁用与 8 位防碰撞哈希。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {MCP_CONFIG_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setConfigText(preset.json)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <Textarea
                value={configText}
                onChange={(e) => setConfigText(e.target.value)}
                rows={9}
                className="font-mono text-xs"
              />
              <div className="space-y-1.5">
                {validation.issues.map((issue, i) => (
                  <Alert
                    key={`${issue.severity}-${i}`}
                    variant={
                      issue.severity === "error"
                        ? "destructive"
                        : issue.severity === "warning"
                          ? "warning"
                          : "success"
                    }
                  >
                    <AlertIcon />
                    <AlertContent>
                      <AlertDescription className="text-xs">{issue.message}</AlertDescription>
                    </AlertContent>
                  </Alert>
                ))}
              </div>
              {validation.normalizedTools.length > 0 && (
                <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-2.5 text-[11px]">
                  <div className="font-semibold text-foreground">清洗后的标准命名空间标识：</div>
                  {validation.normalizedTools.map((t) => (
                    <div key={`${t.server}-${t.exposedName}`} className="flex items-center justify-between font-mono">
                      <span className="text-primary">{t.exposedName}</span>
                      <span className="text-muted-foreground">{t.transport}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card size="compact">
            <CardHeader>
              <CardTitle className="text-sm">montree 窗口管道隔离与三任务作用域</CardTitle>
              <CardDescription className="text-xs">
                对比多窗口物理隔离与主聊天 / 目录助手 / 翻译三套独立 MCP 工具包。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(WINDOW_TOPOLOGY) as WindowTopologyKey[]).map((key) => (
                  <Button
                    key={key}
                    type="button"
                    size="xs"
                    variant={windowKey === key ? "default" : "outline"}
                    onClick={() => setWindowKey(key)}
                  >
                    {WINDOW_TOPOLOGY[key].title.split("（")[0]}
                  </Button>
                ))}
              </div>
              <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <div className="font-semibold text-foreground">{currentTopo.title}</div>
                <div className="font-mono text-[11px] text-primary">{currentTopo.pipe}</div>
                <Badge variant="secondary" className="text-[11px]">
                  {currentTopo.scope}
                </Badge>
                <p className="text-xs leading-relaxed text-muted-foreground">{currentTopo.note}</p>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">JSON-RPC 四泳道剧本回放</span>
                  <div className="flex flex-wrap gap-1">
                    {RPC_SEQUENCE_SCRIPTS.map((s) => (
                      <Button
                        key={s.id}
                        type="button"
                        size="xs"
                        variant={scriptId === s.id ? "default" : "outline"}
                        onClick={() => {
                          setScriptId(s.id);
                          setRpcStepIdx(0);
                        }}
                      >
                        {s.label.split(".")[0]}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{currentScript.label}</span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={rpcStepIdx === 0}
                      onClick={() => setRpcStepIdx((i) => Math.max(0, i - 1))}
                    >
                      <SkipBack className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={rpcStepIdx >= currentScript.steps.length - 1}
                      onClick={() => setRpcStepIdx((i) => Math.min(currentScript.steps.length - 1, i + 1))}
                    >
                      <SkipForward className="size-3" />
                    </Button>
                    <Button type="button" size="xs" variant="ghost" onClick={() => setRpcStepIdx(0)}>
                      <RotateCcw className="size-3" />
                    </Button>
                  </div>
                </div>
                <div className="rounded-md bg-accent/70 px-3 py-1.5 text-xs">
                  <span className="font-mono font-semibold text-foreground">
                    {currentRpcStep.from} -&gt; {currentRpcStep.to}
                  </span>
                  <span className="ml-2 text-muted-foreground">({currentRpcStep.note})</span>
                </div>
                <CodeBlock
                  code={currentRpcStep.json}
                  language="json"
                  filename={currentRpcStep.method}
                  maxHeight={140}
                  labels={{ ready: `第 ${rpcStepIdx + 1}/${currentScript.steps.length} 步`, copy: "复制", copied: "已复制" }}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="live-mcp-injection" className="space-y-4">
        <DynamicToolInjectionBar defaultProtocol="mcp-stdio" />

        <Card size="compact" variant="outlined">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              MCP 服务端真实核心代码（零依赖 Bun stdio JSON-RPC 2.0）
            </CardTitle>
            <CardDescription className="text-xs">
              外部进程只讲 JSON-RPC 2.0，完全不知道也不依赖外面的大模型是哪一家。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CodeSpotlight excerpt={MCP_SERVER_EXCERPT} />
          </CardContent>
        </Card>

        <Card size="compact" variant="outlined">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              宿主侧动态挂载与统一审批拦截（pi.registerMcpServer + pi.setActiveTools）
            </CardTitle>
            <CardDescription className="text-xs">
              宿主用命名空间隔离工具，并继续保留运行时动态开关与人工门禁控制权。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CodeSpotlight excerpt={MCP_HOST_EXCERPT} />
          </CardContent>
        </Card>

        <WireTraceBoard />
      </TabsContent>
    </Tabs>
  );
}
