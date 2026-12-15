"use client";

import { useEffect, useRef } from "react";
import { FileText, Timer } from "lucide-react";
import type { SourceSnippet } from "@/lib/api";
import { cx } from "@/lib/format";

function ms(value?: number): string {
  if (value === undefined || value === null || Number.isNaN(value)) return "—";
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

/**
 * Real per-stage timings returned by the RAG pipeline (`latency_ms`).
 * Nothing is estimated or animated — missing stages are shown as "—".
 */
export function PipelinePanel({ latency }: { latency?: Record<string, number> }) {
  if (!latency || Object.keys(latency).length === 0) return null;

  const stages = [
    { name: "Query rewrite", value: latency.query_rewrite_ms },
    { name: "Hybrid retrieval", value: latency.retrieval_ms },
    { name: "Reranking", value: latency.rerank_ms },
    { name: "Context preparation", value: latency.context_ms },
    { name: "Answer generation", value: latency.generation_ms },
  ];

  return (
    <div className="w-full max-w-xl rounded-xl border border-line bg-surface p-4">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
          <Timer className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
          Processing details
        </span>
        <span className="text-[11.5px] tabular-nums text-muted">
          Total <span className="font-medium text-ink">{ms(latency.total_ms)}</span>
        </span>
      </div>

      <dl className="divide-y divide-line">
        {stages.map((s) => (
          <div key={s.name} className="flex items-center justify-between gap-4 py-1.5 text-[12.5px]">
            <dt className="text-muted">{s.name}</dt>
            <dd className="font-mono text-[11.5px] tabular-nums text-ink">{ms(s.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
        Timings measured by the retrieval pipeline for this response.
      </p>
    </div>
  );
}

/**
 * Retrieved evidence chunks. When `focusKey` matches a chunk (`source::page`) it is
 * highlighted and scrolled into view — used by inline citation clicks.
 */
export function SourcesPanel({
  sources,
  focusKey,
}: {
  sources: SourceSnippet[];
  focusKey?: string | null;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusKey || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-source-key="${CSS.escape(focusKey)}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusKey]);

  if (sources.length === 0) {
    return (
      <div className="w-full max-w-xl rounded-xl border border-dashed border-line bg-surface p-4 text-[12.5px] text-muted">
        No evidence chunks were returned for this response.
      </div>
    );
  }

  return (
    <div ref={listRef} className="w-full max-w-xl space-y-2">
      <p className="px-0.5 text-[11.5px] text-faint">
        {sources.length} retrieved {sources.length === 1 ? "passage" : "passages"} · ranked by the
        reranker
      </p>
      {sources.map((src, i) => {
        const key = `${src.source}::${src.page_number}`;
        const active = focusKey === key;
        return (
          <div
            key={src.chunk_id || `${key}-${i}`}
            data-source-key={key}
            className={cx(
              "rounded-xl border p-3.5 transition-colors duration-200",
              active ? "border-accent/50 bg-accent-soft" : "border-line bg-surface hover:border-line-strong"
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-surface2 font-mono text-[10.5px] text-muted">
                  {i + 1}
                </span>
                <FileText className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={1.75} />
                <span className="truncate text-[12.5px] font-medium text-ink" title={src.source}>
                  {src.source}
                </span>
                <span className="shrink-0 text-[12px] text-muted">· p.{src.page_number}</span>
              </div>
              <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-faint">
                {src.extraction_method}
              </span>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{src.snippet}…</p>
          </div>
        );
      })}
    </div>
  );
}
