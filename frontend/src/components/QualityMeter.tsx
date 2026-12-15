"use client";

import { motion } from "framer-motion";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import type { QualityMetrics } from "@/lib/api";

export function QualityMeter({ metrics }: { metrics?: QualityMetrics }) {
  if (!metrics || metrics.overall_quality === undefined) return null;

  const overall = metrics.overall_quality;
  const color =
    overall >= 75
      ? "text-emerald-400"
      : overall >= 45
      ? "text-amber-400"
      : "text-rose-400";

  const bars = [
    { label: "Evidence Support", value: metrics.evidence_confidence },
    { label: "Question Relevance", value: metrics.question_relevance },
    { label: "Citation Coverage", value: metrics.citation_coverage },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 font-medium text-zinc-200">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Estimated Evidence Quality</span>
        </div>
        <span className={`font-bold tabular-nums ${color}`}>{overall}%</span>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {bars.map((b) => (
          <div key={b.label} className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>{b.label}</span>
              <span className="tabular-nums text-zinc-200">{b.value}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, Math.max(0, b.value))}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
              />
            </div>
          </div>
        ))}
      </div>

      {metrics.warning && (
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{metrics.warning}</span>
        </div>
      )}
      <p className="mt-2 text-[10px] text-zinc-500">
        Reflects retrieved chunk support and citation validity, not guaranteed factual truth.
      </p>
    </motion.div>
  );
}
