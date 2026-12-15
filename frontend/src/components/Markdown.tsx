"use client";

import { memo, useMemo, useRef, useState, type ComponentProps, type ReactElement } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy, FileText } from "lucide-react";
import { protectCurrencyDollars } from "@/lib/markdown";

type CitationHandler = (source: string, page: number) => void;

const CITATION_RE =
  /\[Source:\s*([^,\]\n]+?)\s*,\s*(?:Page|page|pg\.?|p\.?)\s*(\d+)[^\]]*\]/g;

/** Turn `[Source: file.pdf, Page 3]` into markdown links that the `a` renderer draws as citation chips. */
function linkifyCitations(markdown: string): string {
  return markdown.replace(CITATION_RE, (_match, rawName: string, rawPage: string) => {
    const name = rawName.trim().replace(/[[\]]/g, "");
    const page = rawPage.trim();
    const label = `${name.replace(/\|/g, "/")} · p.${page}`;
    return `[${label}](#cite-${encodeURIComponent(name)}-${page})`;
  });
}

function parseCitationHref(href: string): { source: string; page: number } | null {
  const m = /^#cite-(.+)-(\d+)$/.exec(href);
  if (!m) return null;
  try {
    return { source: decodeURIComponent(m[1]), page: Number(m[2]) };
  } catch {
    return null;
  }
}

/* ----------------------------- code block ----------------------------- */

function CodeBlock({ node, children, ...props }: ComponentProps<"pre"> & { node?: unknown }) {
  void node;
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const child = Array.isArray(children) ? children[0] : children;
  const childClass =
    (child as ReactElement<{ className?: string }> | undefined)?.props?.className ?? "";
  const lang = /language-([\w+#.-]+)/.exec(childClass)?.[1] ?? "";

  const copy = async () => {
    const text = preRef.current?.innerText ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable — ignore
    }
  };

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{lang || "code"}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium normal-case tracking-normal text-muted transition-colors hover:bg-surface2 hover:text-ink"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre ref={preRef} {...props}>
        {children}
      </pre>
    </div>
  );
}

function Table(props: ComponentProps<"table"> & { node?: unknown }) {
  const { node, ...rest } = props;
  void node;
  return (
    <div className="table-scroll">
      <table {...rest} />
    </div>
  );
}

/** A source mention rendered as a button that opens the matching source. */
function StaticCitationChip({ source, page }: { source: string; page: number }) {
  return (
    <span className="cite-chip" title={`${source} — page ${page}`}>
      <FileText className="h-3 w-3" />
      {source} · p.{page}
    </span>
  );
}

/* ------------------------------ Markdown ------------------------------ */

interface MarkdownProps {
  content: string;
  onCitationClick?: CitationHandler;
}

function MarkdownImpl({ content, onCitationClick }: MarkdownProps) {
  // Escape currency `$` signs before remark-math runs, then turn [Source: …] into chips.
  const processed = useMemo(
    () => linkifyCitations(protectCurrencyDollars(content)),
    [content]
  );

  const components = useMemo<Components>(
    () => ({
      pre: CodeBlock,
      table: Table,
      a: ({ node, href, children, ...props }) => {
        void node;
        const citation = href ? parseCitationHref(href) : null;
        if (citation && onCitationClick) {
          return (
            <button
              type="button"
              className="cite-chip"
              onClick={() => onCitationClick(citation.source, citation.page)}
              title={`View source: ${citation.source}, page ${citation.page}`}
            >
              <FileText className="h-3 w-3" />
              {children}
            </button>
          );
        }
        if (citation) {
          return (
            <StaticCitationChip source={citation.source} page={citation.page} />
          );
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
            {children}
          </a>
        );
      },
    }),
    [onCitationClick]
  );

  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          rehypeKatex,
          [rehypeHighlight, { detect: false, ignoreMissing: true }],
        ]}
        components={components}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
