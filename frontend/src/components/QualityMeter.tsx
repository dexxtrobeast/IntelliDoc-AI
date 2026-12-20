"use client";

import { useState } from "react";
import { ShieldCheck, ChevronDown, AlertTriangle } from "lucide-react";
import type { QualityMetrics } from "@/lib/api";

export function QualityMeter({
  metrics,
  dark = true,
  open,
  onToggle,
}: {
  metrics?: QualityMetrics;
  dark?: boolean;
  open?: boolean;
  onToggle?: () => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const expanded = open !== undefined ? open : internalOpen;
  const toggle = onToggle ?? (() => setInternalOpen((v) => !v));

  if (!metrics || metrics.overall_quality === undefined) return null;

  const overall = metrics.overall_quality;
  const badgeColor =
    overall >= 75
      ? "text-emerald-500"
      : overall >= 45
      ? "text-amber-500"
      : "text-rose-500";

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={toggle}
        className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
          dark
            ? "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200"
            : "border-zinc-200 bg-zinc-100 text-zinc-600 hover:text-zinc-900"
        }`}
      >
        <ShieldCheck className={`h-3.5 w-3.5 ${badgeColor}`} />
        <span>Evidence Quality</span>
        <span className={`font-semibold tabular-nums ${badgeColor}`}>{overall}%</span>
        <ChevronDown
          className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded && (
        <div
          className={`mt-2 rounded-xl border p-3 text-[11px] space-y-2 ${
            dark
              ? "border-zinc-800/80 bg-zinc-900/50 text-zinc-300"
              : "border-zinc-200 bg-zinc-50 text-zinc-700"
          }`}
        >
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Evidence", value: metrics.evidence_confidence },
              { label: "Relevance", value: metrics.question_relevance },
              { label: "Citations", value: metrics.citation_coverage },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="opacity-70">{item.label}</span>
                  <span className="font-semibold tabular-nums">{item.value}%</span>
                </div>
                <div
                  className={`h-1 w-full overflow-hidden rounded-full ${
                    dark ? "bg-zinc-800" : "bg-zinc-200"
                  }`}
                >
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          {metrics.warning && (
            <div className="flex items-center gap-1.5 text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{metrics.warning}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const EvidenceBadge = QualityMeter;
