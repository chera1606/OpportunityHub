"use client";

import { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function sanitizeMarkdownUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;
  if (trimmed.startsWith("#")) return trimmed;
  try {
    const parsed = new URL(trimmed, "https://example.invalid");
    if (trimmed.startsWith("/")) {
      return trimmed;
    }
    return SAFE_URL_PROTOCOLS.has(parsed.protocol.toLowerCase()) ? trimmed : null;
  } catch {
    return null;
  }
}

// Strict sanitization schema: disallow images/scripts/forms/iframes and raw HTML
const STRICT_SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (tag) => tag !== "img" && tag !== "input"
  ),
  attributes: {
    ...defaultSchema.attributes,
    a: ["href", "title"],
    code: ["className"],
  },
};

/**
 * Splits markdown into completed block segments + trailing active block so
 * completed sections stay memoized during fast token streaming.
 */
export function splitMarkdownBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const lines = markdown.split(/\r?\n/);
  let current: string[] = [];
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }
    current.push(line);
    if (!inFence && line.trim() === "" && current.length > 1) {
      blocks.push(current.join("\n"));
      current = [];
    }
  }
  if (current.length > 0) {
    blocks.push(current.join("\n"));
  }
  return blocks;
}

/**
 * Stabilizes incomplete inline markdown while streaming so partial fences or
 * dangling emphasis tokens do not flicker awkwardly before closing tokens arrive.
 */
export function stabilizeStreamingMarkdown(raw: string): string {
  let text = raw;
  const fenceCount = (text.match(/^\s*```/gm) ?? []).length;
  if (fenceCount % 2 === 1) {
    text += "\n```";
  }
  // Remove single trailing dangling ** only if unbalanced at very end of buffer
  const boldCount = (text.match(/\*\*/g) ?? []).length;
  if (boldCount % 2 === 1 && text.endsWith("**")) {
    text = text.slice(0, -2);
  }
  return text;
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(className ?? "");
  const language = langMatch?.[1] ?? "text";
  const codeString = String(children).replace(/\n$/, "");

  return (
    <div className="my-3 max-w-full overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2 text-[11px]">
        <span className="font-mono uppercase tracking-wider text-[var(--ink-muted)]">
          {language}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(codeString);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="min-h-[32px] rounded-[6px] px-2 py-1 font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-w-full overflow-x-auto p-3 text-xs leading-relaxed font-mono text-[var(--ink)]">
        <code>{codeString}</code>
      </pre>
    </div>
  );
}

const MarkdownBlock = memo(function MarkdownBlock({
  content,
  showTrailingCaret = false,
}: {
  content: string;
  showTrailingCaret?: boolean;
}) {
  return (
    <div className="space-y-3 min-w-0 max-w-full text-[14.5px] leading-[1.6] text-[var(--ink)] [overflow-wrap:anywhere]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, STRICT_SANITIZE_SCHEMA]]}
        components={{
          h1: ({ children }) => (
            <h2 className="mt-3 text-lg font-semibold text-[var(--ink)]">
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h3 className="mt-2.5 text-base font-semibold text-[var(--ink)]">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4 className="mt-2 text-sm font-semibold text-[var(--ink)]">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="leading-[1.6]">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--ink)]">
              {children}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1">{children}</ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-[var(--accent)] pl-3 italic text-[var(--ink-secondary)]">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 max-w-full overflow-x-auto rounded-[8px] border border-[var(--border)]">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 font-semibold text-[var(--ink)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[var(--border)] px-3 py-2 text-[var(--ink-secondary)]">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            const safe = sanitizeMarkdownUrl(href);
            if (!safe) {
              return <span className="text-[var(--ink-secondary)]">{children}</span>;
            }
            return (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
              >
                {children}
              </a>
            );
          },
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...rest }) => {
            const text = String(children);
            const isBlock = Boolean(className) || text.includes("\n");
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code
                {...rest}
                className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--ink)]"
              >
                {children}
              </code>
            );
          },
          img: () => null,
        }}
      >
        {content}
      </ReactMarkdown>
      {showTrailingCaret ? (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-1.5 align-middle rounded-[6px] bg-[var(--accent)] motion-safe:animate-pulse motion-reduce:hidden"
        />
      ) : null}
    </div>
  );
});

export function MarkdownRenderer({
  content,
  isStreaming = false,
}: {
  content: string;
  isStreaming?: boolean;
}) {
  const blocks = useMemo(() => {
    const rawBlocks = splitMarkdownBlocks(content);
    if (!isStreaming || rawBlocks.length === 0) return rawBlocks;
    const copy = [...rawBlocks];
    copy[copy.length - 1] = stabilizeStreamingMarkdown(copy[copy.length - 1]);
    return copy;
  }, [content, isStreaming]);

  if (!content.trim()) return null;

  return (
    <div className="space-y-2.5 min-w-0 max-w-full">
      {blocks.map((block, idx) => {
        const isLast = idx === blocks.length - 1;
        return (
          <MarkdownBlock
            key={isLast ? `live-${idx}` : `done-${idx}`}
            content={block}
            showTrailingCaret={isStreaming && isLast}
          />
        );
      })}
    </div>
  );
}
