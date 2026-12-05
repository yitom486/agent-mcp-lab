import { useState } from "react";
import { CodeBlock } from "@/components/agents/code-block";
import { ToolResult } from "@/components/agents/tool-result";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "@/components/motion/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  NATIVE_TOOL_FIXTURES,
  type NativeToolKey,
  SCHEMA_DIALECT_NOTES,
  type ToolTestMode,
} from "@/data/labFixtures";

type SchemaFieldKey =
  | "name"
  | "description"
  | "type"
  | "properties"
  | "required"
  | "additionalProperties";

interface SchemaFieldMapping {
  readonly key: SchemaFieldKey;
  readonly label: string;
  readonly jsonLines: number[];
  readonly tsLines: number[];
  readonly modelView: string;
  readonly hostParse: string;
  readonly codeMatch: string;
}

const SCHEMA_CONTRACT_JSON = `{
  "name": "query_lab_logs",
  "description": "Query recent request logs for a service route.",
  "parameters": {
    "type": "object",
    "properties": {
      "level": {
        "type": "string",
        "enum": ["info", "warn", "error"],
        "description": "Minimum severity filter"
      },
      "limit": {
        "type": "integer",
        "description": "Max rows (default 20)"
      }
    },
    "required": ["level"],
    "additionalProperties": false
  }
}`;

const SCHEMA_MATCH_TS = `const queryLogsSchema = Type.Object({
  level: StringEnum(["info", "warn", "error"]),
  limit: Type.Optional(Type.Integer()),
}, { additionalProperties: false });

type QueryParams = Static<typeof queryLogsSchema>;

export const queryLogsTool = {
  name: "query_lab_logs",
  description: "Query recent request logs for a service route.",
  parameters: queryLogsSchema,
  async execute(_id: string, params: QueryParams) {
    return readLogs(params.level, params.limit ?? 20);
  },
};`;

const SCHEMA_FIELD_MAPPINGS: readonly SchemaFieldMapping[] = [
  {
    key: "name",
    label: "name",
    jsonLines: [2],
    tsLines: [9],
    modelView: "工具路由键：模型决定发 toolCall 时必须原样吐出这个字符串。",
    hostParse: "宿主用 Map<name, Tool> 精确路由到对应函数，重名会碰撞，MCP 下需加 mcp__server__ 前缀。",
    codeMatch: "对象字面量 name 字段与路由 ID 保持全站唯一，建议全小写下划线。",
  },
  {
    key: "description",
    label: "description",
    jsonLines: [3],
    tsLines: [10],
    modelView: "工具选择触发器：大模型读它决定“什么时候该选这个工具、别和 read 混用”。",
    hostParse: "宿主透传给模型 API；代码里不执行逻辑，但每加一行都在消耗输入 Token。",
    codeMatch: "写清「能干什么 + 何时调用 + 与内置工具的边界」，不要写废话。",
  },
  {
    key: "type",
    label: 'type: "object"',
    jsonLines: [4, 5],
    tsLines: [1, 11],
    modelView: "告诉受限采样器：toolCall.arguments 根节点必须是一对花括号 JSON 对象。",
    hostParse: "OpenAI/Anthropic 均要求顶层是 object；pi 的 normalizeMcpInputSchema 会兜底补齐 type 和 properties。",
    codeMatch: "TypeBox Type.Object({...}) 或 Zod z.object({...}) 一行同时声明对象根。",
  },
  {
    key: "properties",
    label: "properties + enum",
    jsonLines: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    tsLines: [2, 3, 6, 13],
    modelView: "每个字段的类型和枚举清单。enum 会直接把采样词表锁死在指定几个字符串内。",
    hostParse: "运行时 Ajv/TypeBox 校验入参类型；Gemini 遇到 const 会被宿主自动改写成单值 enum。",
    codeMatch: "Static<typeof schema> 自动把 enum 推导出联合字面量，execute 里免去手写类型断言。",
  },
  {
    key: "required",
    label: "required",
    jsonLines: [17],
    tsLines: [2, 3, 12, 13],
    modelView: "提示模型哪些键绝对不能漏；在 OpenAI Strict Mode 下宿主会把全部键都塞进 required，可选字段改包 null。",
    hostParse: "缺了必填键在进 execute() 前就会被宿主 validateToolArguments 直接退回，让模型重填。",
    codeMatch: "必填项无 Type.Optional，params.level 直接非空；可选项必须配 params.limit ?? 20 默认值。",
  },
  {
    key: "additionalProperties",
    label: "additionalProperties: false",
    jsonLines: [18],
    tsLines: [4, 12],
    modelView: "封死模型“顺手多编几个参数”的坏习惯，防止幻觉字段悄悄塞进载荷。",
    hostParse: "OpenAI 严格模式强制要求关闭额外属性；校验器遇到未定义键直接拒收。",
    codeMatch: "Schema 与 execute(params) 入参严格 1:1 闭合，代码里不会接到幽灵字段。",
  },
];

const MODE_LABELS: { readonly id: ToolTestMode; readonly label: string }[] = [
  { id: "normal", label: "正常执行" },
  { id: "missing-param", label: "缺少必填参（拦截）" },
  { id: "business-error", label: "业务报错 (isError 自愈)" },
  { id: "truncated", label: "超大输出（截断保护）" },
];

export function Module1Playground() {
  const [toolKey, setToolKey] = useState<NativeToolKey>("write");
  const [mode, setMode] = useState<ToolTestMode>("normal");
  const [schemaField, setSchemaField] = useState<SchemaFieldKey>("properties");

  const activeMapping =
    SCHEMA_FIELD_MAPPINGS.find((item) => item.key === schemaField) ?? SCHEMA_FIELD_MAPPINGS[0];

  const tool =
    NATIVE_TOOL_FIXTURES.find((t) => t.key === toolKey) ?? NATIVE_TOOL_FIXTURES[0];
  const sim = tool.modes[mode];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<NativeToolKey> value={toolKey} onValueChange={setToolKey} variant="pill">
          <TabsList className="border border-border bg-muted/60">
            {NATIVE_TOOL_FIXTURES.map((item) => (
              <TabsTrigger key={item.key} value={item.key} className="px-3 py-1 text-xs">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Badge variant="outline" className="font-mono text-[11px]">
          {tool.sourcePath}
        </Badge>
      </div>

      <div className="rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">工具定位：</span>
        {tool.purpose}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">试验工况：</span>
        {MODE_LABELS.map((item) => (
          <Button
            key={item.id}
            type="button"
            size="xs"
            variant={mode === item.id ? "default" : "outline"}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-2">
          <div className="text-xs font-medium text-muted-foreground">1. 暴露给模型的参数 Schema</div>
          <CodeBlock
            code={tool.schemaJson}
            language="json"
            filename={`${tool.key}-schema.json`}
            maxHeight={210}
            labels={{ ready: "TypeBox -> JSON Schema", copy: "复制", copied: "已复制" }}
          />
        </div>

        <div className="min-w-0 space-y-2">
          <div className="text-xs font-medium text-muted-foreground">2. 本次模型传入的 arguments</div>
          <CodeBlock
            code={sim.inputJson}
            language="json"
            filename={`${tool.key}-call.json`}
            maxHeight={210}
            labels={{
              ready: sim.isError ? "异常参数/场景" : "合法入参",
              copy: "复制",
              copied: "已复制",
            }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-3.5">
        <ToolResult
          tool={tool.key}
          title={sim.rawOutputSummary}
          status={sim.status}
          kind={tool.key === "bash" ? "terminal" : "request"}
          meta={sim.isError ? "isError: true" : "isError: false"}
          defaultOpen
          collapseOnComplete={false}
          copyText={sim.modelResultText}
          labels={{
            success: "返回正常",
            error: "业务/校验报错",
            copy: "复制结果",
            copied: "已复制",
          }}
        >
          <pre className="whitespace-pre-wrap font-mono text-xs text-foreground">
            {sim.modelResultText}
          </pre>
        </ToolResult>
      </div>

      <Alert variant={sim.isError ? "warning" : "info"}>
        <AlertIcon />
        <AlertContent>
          <AlertTitle>模型下一轮会怎么做？</AlertTitle>
          <AlertDescription className="text-xs">{sim.modelNextTurnHint}</AlertDescription>
        </AlertContent>
      </Alert>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-foreground">
          各家大模型 JSON Schema 方言差异（工具作者保持简单，转译由宿主 SDK 兜底）
        </div>
        <div className="grid gap-2.5 md:grid-cols-3">
          {SCHEMA_DIALECT_NOTES.map((item) => (
            <Card key={item.provider} size="compact" variant="muted">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs">{item.provider}</CardTitle>
                <Badge variant="outline" className="w-fit font-mono text-[10px]">
                  {item.fieldName}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-1 text-[11px] text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">挑剔点：</span>
                  {item.quirk}
                </p>
                <p>
                  <span className="font-medium text-primary">pi 兜底：</span>
                  {item.piFix}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Card size="compact" variant="outlined">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">
                JSON Schema 六大核心字段 &lt;-&gt; 模型行为 &lt;-&gt; TS 执行代码 1:1 映射器
              </CardTitle>
              <CardDescription className="text-xs">
                点击下方任意 Schema 字段，同步高亮左侧 JSON 契约与右侧 TypeScript 工具实现（Single Source of Truth）。
              </CardDescription>
            </div>
            <Badge variant="secondary" className="font-mono text-[10px]">
              Schema 驱动代码骨架
            </Badge>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {SCHEMA_FIELD_MAPPINGS.map((field) => {
              const active = field.key === activeMapping.key;
              return (
                <Button
                  key={field.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => setSchemaField(field.key)}
                  className="h-7 px-2.5 font-mono text-[11px]"
                >
                  {field.label}
                </Button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <CodeBlock
              code={SCHEMA_CONTRACT_JSON}
              language="json"
              filename="给大模型看的 JSON Schema 契约"
              showLineNumbers
              highlightLines={activeMapping.jsonLines}
              maxHeight={260}
              copyable={false}
            />
            <CodeBlock
              code={SCHEMA_MATCH_TS}
              language="typescript"
              filename="TypeBox 双向匹配出的 TS 工具实现"
              showLineNumbers
              highlightLines={activeMapping.tsLines}
              maxHeight={260}
              copyable={false}
            />
          </div>

          <div className="grid gap-2.5 md:grid-cols-3">
            <div className="rounded-lg border border-border bg-muted/35 p-2.5">
              <div className="text-[11px] font-semibold text-foreground">1. 大模型怎么看这个字段</div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {activeMapping.modelView}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/35 p-2.5">
              <div className="text-[11px] font-semibold text-foreground">2. 宿主怎么解析与校验</div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {activeMapping.hostParse}
              </p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5">
              <div className="text-[11px] font-semibold text-primary">3. 我们写代码如何匹配它</div>
              <p className="mt-1 text-xs leading-relaxed text-foreground">
                {activeMapping.codeMatch}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
