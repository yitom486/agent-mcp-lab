import { Markdown } from "@tanstack/markdown/react";
import { Children, isValidElement, type ReactNode } from "react";
import type { AgentCodeLanguage } from "@/components/agents/agent-code";
import { CodeBlock } from "@/components/agents/code-block";

function normalizeCodeLanguage(lang: string | undefined): AgentCodeLanguage {
  switch (lang) {
    case "ts":
    case "typescript":
      return "typescript";
    case "tsx":
    case "jsx":
      return "tsx";
    case "json":
    case "jsonc":
      return "json";
    case "bash":
    case "sh":
    case "zsh":
      return "bash";
    case "diff":
      return "diff";
    default:
      return "text";
  }
}

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

interface MarkdownProseProps {
  content: string;
}

export function MarkdownProse({ content }: MarkdownProseProps) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-foreground">
      <Markdown
        components={{
          h2: ({ children }) => (
            <h2 className="mt-5 mb-2 text-base font-semibold tracking-tight text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-4 mb-2 text-sm font-semibold tracking-tight text-foreground">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-relaxed text-muted-foreground">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          code: ({ children }) => (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground">
              {children}
            </code>
          ),
          pre: ({
            children,
            ...rest
          }: {
            children?: ReactNode;
            "data-lang"?: string;
            "data-filename"?: string;
          }) => {
            const firstChild = Children.toArray(children)[0];
            const rawCode = extractText(firstChild ?? children).replace(/\n$/, "");
            const lang = normalizeCodeLanguage(rest["data-lang"]);
            return (
              <CodeBlock
                code={rawCode}
                language={lang}
                filename={rest["data-filename"]}
                maxHeight={260}
                labels={{
                  writing: "写入中",
                  ready: "就绪",
                  copy: "复制代码",
                  copied: "已复制",
                }}
              />
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-border bg-muted/60 text-foreground">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 font-semibold">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-t border-border px-3 py-2 text-muted-foreground">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
