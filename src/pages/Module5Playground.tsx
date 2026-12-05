import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { AgentActivity } from "@/components/agents/agent-activity";
import { CodeBlock } from "@/components/agents/code-block";
import { ToolApproval } from "@/components/agents/tool-approval";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { StatusIcon } from "@/components/motion/status-icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FOUR_LAYER_STACK, OAUTH_STEPS } from "@/data/labFixtures";
import { cn } from "@/lib/utils";

type Lab5Tab = "stack-oauth" | "permission-matrix" | "real-trace";
type PiPath = "nested-runToolCall" | "unsafe-direct-execute";
type MontreeScopeChoice = "montree" | "montree-toc" | "translation";
type AcpApproval = "readonly-auto" | "full-mode";
type CodeModeScope = "read-only" | "full" | "off";
type TestRequestKind = "read-selection" | "write-edit" | "translation-read-doc";

export function Module5Playground() {
  const [tab, setTab] = useState<Lab5Tab>("permission-matrix");
  const [oauthStep, setOauthStep] = useState<number>(1);
  const [piPath, setPiPath] = useState<PiPath>("nested-runToolCall");
  const [scopeChoice, setScopeChoice] = useState<MontreeScopeChoice>("montree");
  const [acpApproval, setAcpApproval] = useState<AcpApproval>("readonly-auto");
  const [codeModeScope, setCodeModeScope] = useState<CodeModeScope>("read-only");
  const [testReq, setTestReq] = useState<TestRequestKind>("write-edit");
  const [approvedOnce, setApprovedOnce] = useState<boolean>(false);

  const currentOauth = OAUTH_STEPS.find((s) => s.step === oauthStep) ?? OAUTH_STEPS[0];

  const gateEval = useMemo(() => {
    if (testReq === "translation-read-doc" && scopeChoice === "translation") {
      return {
        outcome: "blocked" as const,
        reason: "作用域拦截：translation 作用域仅挂载 montree_translation_emit，服务端直接拒绝 montree_read。",
        hopStatuses: ["success", "success", "error", "error"] as const,
      };
    }

    if (piPath === "unsafe-direct-execute") {
      return {
        outcome: "bypassed" as const,
        reason: "危险绕过警告！沙箱脚本若直接调用 tool.execute()，会彻底跳过 pi 的 beforeToolCall 人工确认门禁。",
        hopStatuses: ["success", "warning", "warning", "warning"] as const,
      };
    }

    if (testReq === "write-edit") {
      if (codeModeScope === "read-only") {
        return {
          outcome: "blocked" as const,
          reason: "Code Mode 拦截：当前编排范围为 read-only，即便外层开启了 ACP Full mode，沙箱内依然不暴露任何写入工具。",
          hopStatuses: ["success", "success", "error", "error"] as const,
        };
      }
      if (acpApproval === "readonly-auto" && !approvedOnce) {
        return {
          outcome: "needs-approval" as const,
          reason: "需要人工审批：经 runToolCall 回到统一门禁，当前为只读自动批准模式，写入操作挂起等待确认。",
          hopStatuses: ["success", "success", "warning", "idle"] as const,
        };
      }
      return {
        outcome: "allowed" as const,
        reason: "多层校验通过：经由审批后，仍会进入底层文档处理器校验文档类型、版本与前端逐句审阅界面。",
        hopStatuses: ["success", "success", "success", "success"] as const,
      };
    }

    return {
      outcome: "allowed" as const,
      reason: "自动放行：只读请求且在当前会话已发现并受信任的工具白名单内（单次 allow_once）。",
      hopStatuses: ["success", "success", "success", "success"] as const,
    };
  }, [testReq, scopeChoice, piPath, codeModeScope, acpApproval, approvedOnce]);

  const hopLabels = [
    "1. Code Mode 脚本调用",
    "2. pi runToolCall 门禁",
    "3. montree 作用域与模式",
    "4. 底层处理器 & 审阅",
  ] as const;

  return (
    <Tabs<Lab5Tab> value={tab} onValueChange={setTab} variant="underline">
      <TabsList className="w-full justify-start">
        <TabsTrigger value="permission-matrix">1. 双层权限发光路径矩阵</TabsTrigger>
        <TabsTrigger value="stack-oauth">2. 四层能力栈 & OAuth 2.1 步进流</TabsTrigger>
        <TabsTrigger value="real-trace">3. 生产实测闭环 & 衍生专题预告</TabsTrigger>
      </TabsList>

      <TabsContent value="permission-matrix" className="space-y-4">
        <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-foreground">左：pi 沙箱嵌套调用路径</div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="xs"
                variant={piPath === "nested-runToolCall" ? "default" : "outline"}
                onClick={() => {
                  setPiPath("nested-runToolCall");
                  setApprovedOnce(false);
                }}
              >
                经 runToolCall() 走回统一门禁（推荐）
              </Button>
              <Button
                type="button"
                size="xs"
                variant={piPath === "unsafe-direct-execute" ? "destructive" : "outline"}
                onClick={() => setPiPath("unsafe-direct-execute")}
              >
                假设直接调 tool.execute()（绕过）
              </Button>
            </div>

            <div className="pt-1 text-xs font-semibold text-foreground">发射一条测试调用：</div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "read-selection", label: "只读选区 (get_selection)" },
                  { id: "write-edit", label: "脚本内修改文本 (text_edit)" },
                  { id: "translation-read-doc", label: "跨界读文档 (montree_read)" },
                ] as const
              ).map((req) => (
                <Button
                  key={req.id}
                  type="button"
                  size="xs"
                  variant={testReq === req.id ? "secondary" : "outline"}
                  onClick={() => {
                    setTestReq(req.id);
                    setApprovedOnce(false);
                  }}
                >
                  {req.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-foreground">右：montree 作用域 × 审批 × Code Mode 独立开关</div>
            <div className="flex flex-wrap gap-1.5">
              {(["montree", "montree-toc", "translation"] as const).map((sc) => (
                <Button
                  key={sc}
                  type="button"
                  size="xs"
                  variant={scopeChoice === sc ? "default" : "outline"}
                  onClick={() => {
                    setScopeChoice(sc);
                    setApprovedOnce(false);
                  }}
                >
                  作用域: {sc}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="xs"
                variant={acpApproval === "readonly-auto" ? "secondary" : "outline"}
                onClick={() => {
                  setAcpApproval("readonly-auto");
                  setApprovedOnce(false);
                }}
              >
                ACP: 默认只读自动批
              </Button>
              <Button
                type="button"
                size="xs"
                variant={acpApproval === "full-mode" ? "secondary" : "outline"}
                onClick={() => setAcpApproval("full-mode")}
              >
                ACP: Full mode
              </Button>
              {(["read-only", "full", "off"] as const).map((cm) => (
                <Button
                  key={cm}
                  type="button"
                  size="xs"
                  variant={codeModeScope === cm ? "default" : "outline"}
                  onClick={() => {
                    setCodeModeScope(cm);
                    setApprovedOnce(false);
                  }}
                >
                  CM: {cm}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid items-center gap-2 rounded-xl border border-border bg-card p-4 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
          {hopLabels.map((label, idx) => {
            const st = gateEval.hopStatuses[idx];
            return (
              <div key={label} className="contents">
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-lg border p-3 text-xs",
                    st === "error"
                      ? "border-destructive bg-destructive/10"
                      : st === "warning"
                        ? "border-amber-500/60 bg-amber-500/10"
                        : st === "success"
                          ? "border-primary/50 bg-accent"
                          : "border-border bg-muted/40 opacity-60",
                  )}
                >
                  <StatusIcon status={st} size={16} decorative />
                  <span className="font-medium text-foreground">{label}</span>
                </div>
                {idx < hopLabels.length - 1 ? (
                  <ArrowRight className="hidden size-4 justify-self-center text-muted-foreground md:block" />
                ) : null}
              </div>
            );
          })}
        </div>

        {gateEval.outcome === "needs-approval" ? (
          <ToolApproval
            tool="montree_text_edit"
            title="等待人工批准：允许脚本里的写入修改继续执行吗？"
            description={gateEval.reason}
            status="pending"
            defaultOpen
            parameters={[
              { id: "h1", label: "parentToolCallId", value: "call_codemode_09" },
              { id: "h2", label: "scope", value: scopeChoice },
            ]}
            onApprove={() => setApprovedOnce(true)}
            onDeny={() => setApprovedOnce(false)}
            labels={{
              allowOnce: "允许一次",
              deny: "保持拒绝",
              viewDetails: "查看上下文",
              pending: "待审批",
            }}
          />
        ) : (
          <Alert
            variant={
              gateEval.outcome === "allowed"
                ? "success"
                : gateEval.outcome === "bypassed"
                  ? "warning"
                  : "destructive"
            }
          >
            <AlertIcon />
            <AlertContent>
              <AlertTitle>
                {gateEval.outcome === "allowed"
                  ? "放行执行"
                  : gateEval.outcome === "bypassed"
                    ? "安全警示：检测到绕过门禁风险"
                    : "已拦截"}
              </AlertTitle>
              <AlertDescription className="text-xs">{gateEval.reason}</AlertDescription>
            </AlertContent>
          </Alert>
        )}
      </TabsContent>

      <TabsContent value="stack-oauth" className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {FOUR_LAYER_STACK.map((item) => (
            <Card key={item.layer} size="compact" variant="outlined">
              <CardHeader className="pb-1">
                <Badge variant="outline" className="w-fit font-mono text-[10px]">
                  {item.layer}
                </Badge>
                <CardTitle className="mt-1 text-sm">{item.title}</CardTitle>
                <CardDescription className="font-mono text-[11px]">{item.example}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1 text-[11px] text-muted-foreground">
                <p>
                  <span className="font-semibold text-foreground">解决：</span>
                  {item.pros}
                </p>
                <p>
                  <span className="font-semibold text-primary">边界：</span>
                  {item.boundary}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card size="compact">
          <CardHeader>
            <CardTitle className="text-sm">远端 HTTP MCP 的 OAuth 2.1 六步自动认证流程</CardTitle>
            <CardDescription className="text-xs">
              幂等底线：读取 Resource 遇 408/429/5xx 可自动重试；tools/call 绝不自动重试。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {OAUTH_STEPS.map((s) => (
                <Button
                  key={s.step}
                  type="button"
                  size="xs"
                  variant={oauthStep === s.step ? "default" : "outline"}
                  onClick={() => setOauthStep(s.step)}
                >
                  {s.step}. {s.title}
                </Button>
              ))}
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {currentOauth.spec}
                </Badge>
                <span className="font-semibold text-foreground">{currentOauth.title}</span>
              </div>
              <p className="mt-1 text-muted-foreground">{currentOauth.description}</p>
            </div>
            <CodeBlock
              code={currentOauth.trace}
              language="bash"
              filename={`oauth-step-${currentOauth.step}.http`}
              maxHeight={120}
              labels={{ ready: currentOauth.spec, copy: "复制", copied: "已复制" }}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="real-trace" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">
              montree 生产实测回放（2026-12-02 Antigravity ACP 1.5.20 新会话）
            </span>
            <Badge variant="secondary" className="font-mono text-[11px]">
              全程约 2 秒 · ok=true
            </Badge>
          </div>
          <AgentActivity
            status="complete"
            duration={2}
            defaultOpen
            items={[
              {
                id: "t1",
                type: "text",
                content: "用户输入：「列出这本书已有的书签和高亮」（未提及任何工具名）",
              },
              {
                id: "t2",
                type: "step",
                label: "模型从精简 10 项顶层目录主动选中 montree_codemode",
                status: "complete",
                meta: "mode=read-only",
              },
              {
                id: "t3",
                type: "step",
                label: "Antigravity ACP 完成只读单次审批 (allow_once)",
                status: "complete",
              },
              {
                id: "t4",
                type: "trace",
                kind: "run",
                label: "沙箱内 origin=script 调用未平铺在顶层的 montree_list_marks",
                detail: "acp-mcp.log 记录 callCount=1, ok=true（脱敏不落正文）",
              },
            ]}
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <Card size="compact" variant="muted">
            <CardHeader>
              <Badge variant="outline" className="w-fit text-[10px]">后续衍生专题 A</Badge>
              <CardTitle className="text-sm">Agent Loop 与运行时状态机</CardTitle>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-muted-foreground">
              深入 ../pi/packages/agent/src/agent-loop.ts 的双层循环、Steering/Follow-up 插队消息、上下文自动压缩（Compaction）与 JSONL 分支会话树。
            </CardContent>
          </Card>

          <Card size="compact" variant="muted">
            <CardHeader>
              <Badge variant="outline" className="w-fit text-[10px]">后续衍生专题 B</Badge>
              <CardTitle className="text-sm">代码级沙箱 vs 系统级沙箱</CardTitle>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-muted-foreground">
              对比代码级沙箱（QuickJS-WASI 零 fs/net 纯编排）与系统级沙箱（Docker / Docker Sandboxes / OpenShell / Gondolin Micro-VM）的隔离边界与适用场景。
            </CardContent>
          </Card>
        </div>
      </TabsContent>
    </Tabs>
  );
}
