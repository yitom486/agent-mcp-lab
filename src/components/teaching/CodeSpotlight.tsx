import { FileCode2 } from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/agents/code-block";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CodeExcerpt } from "@/data/modules";
import { cn } from "@/lib/utils";

interface CodeSpotlightProps {
  excerpt: CodeExcerpt;
}

export function CodeSpotlight({ excerpt }: CodeSpotlightProps) {
  const [selectedCalloutId, setSelectedCalloutId] = useState<string>(
    excerpt.callouts[0]?.id ?? "",
  );

  const activeCallout =
    excerpt.callouts.find((c) => c.id === selectedCalloutId) ??
    excerpt.callouts[0];

  const highlightLines = activeCallout ? [...activeCallout.highlightLines] : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <FileCode2 className="size-3.5 text-primary" />
            {excerpt.title}
          </span>
          <Badge variant="outline" className="font-mono text-[11px]">
            {excerpt.sourceRef}
          </Badge>
        </div>

        <CodeBlock
          code={excerpt.code}
          language={excerpt.language}
          filename={excerpt.filename}
          highlightLines={highlightLines}
          maxHeight={340}
          labels={{
            writing: "写入中",
            ready: "关键切片",
            copy: "复制代码",
            copied: "已复制",
          }}
        />
      </div>

      <div className="flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            行高亮聚焦讲解（点击联动代码行）
          </div>
          {excerpt.callouts.map((callout, index) => {
            const isSelected = activeCallout?.id === callout.id;
            return (
              <Button
                key={callout.id}
                type="button"
                variant={isSelected ? "secondary" : "outline"}
                onClick={() => setSelectedCalloutId(callout.id)}
                className={cn(
                  "h-auto w-full flex-col items-start gap-1 whitespace-normal px-3.5 py-2.5 text-left transition-all",
                  isSelected
                    ? "border-primary/50 bg-accent text-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {index + 1}. {callout.label}
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    L{callout.highlightLines[0]}
                    {callout.highlightLines.length > 1
                      ? `–L${callout.highlightLines[callout.highlightLines.length - 1]}`
                      : ""}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {callout.explanation}
                </p>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
