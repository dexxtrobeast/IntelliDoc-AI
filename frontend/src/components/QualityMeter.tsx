"use client";

import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronDown, ShieldCheck } from "lucide-react";
import type { QualityMetrics } from "@/lib/api";
import { cx } from "@/lib/format";

function band(score: number): "success" | "warning" | "danger" {
  if (score >= 75) return "success";
  if (score >= 45) return "warning";
  return "danger";
}

const DOT_CLASS: Record<"success" | "warning" | "danger", string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

/** Compact, quiet trigger shown in the assistant action row. */
export function EvidenceBadge({
  metrics,
  open,
  onToggle,
}: {
  metrics?: QualityMetrics;
  open: boolean;
  onToggle: () => void;
}) {
  if (!metrics || metrics.overall_quality === undefined) return null;
  const overall = Math.round(metrics.overall_quality);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors duration-150",
        open
          ? "border-line-strong bg-surface2 text-ink"
          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
      )}
      title="Estimated evidence quality — click for the breakdown"
    >
      <span className={cx("h-1.5 w-1.5 rounded-full", DOT_CLASS[band(overall)])} aria-hidden="true" />
      <span>Evidence</span>
      <span className="tabular-nums text-ink">{overall}%</span>
      <ChevronDown
        className={cx("h-3 w-3 text-faint transition-transform duration-200", open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
  );
}

/** Expandable breakdown of the real evaluation metrics returned by the RAG backend. */
export function QualityMeter({ metrics }: { metrics?: QualityMetrics }) {
  const reduce = useReducedMotion();
  if (!metrics || metrics.overall_quality === undefined) return null;

  const bars = [
    { label: "Evidence support", value: metrics.evidence_confidence },
    { label: "Question relevance", value: metrics.question_relevance },
    { label: "Citation coverage", value: metrics.citation_coverage },
  ];

  return (
    <div className="w-full max-w-xl rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
          <ShieldCheck className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
          Estimated evidence quality
        </span>
        <span className="text-sm font-semibold tabular-nums text-ink">
          {Math.round(metrics.overall_quality)}%
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {bars.map((b, i) => (
          <div key={b.label}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="text-[11.5px] text-muted">{b.label}</span>
              <span className="text-[11.5px] font-medium tabular-nums text-ink">
                {Math.round(b.value)}%
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-surface2">
              <motion.div
                initial={{ width: reduce ? `${Math.min(100, Math.max(0, b.value))}%` : 0 }}
                animate={{ width: `${Math.min(100, Math.max(0, b.value))}%` }}
                transition={{ duration: reduce ? 0 : 0.55, delay: reduce ? 0 : 0.05 * i, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-accent"
              />
            </div>
          </div>
        ))}
      </div>

      {metrics.warning && (
        <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{metrics.warning}</span>
        </p>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-faint">
        Reflects retrieved chunk support and citation validity — not a guarantee of factual
        accuracy.
      </p>
    </div>
  );
}
