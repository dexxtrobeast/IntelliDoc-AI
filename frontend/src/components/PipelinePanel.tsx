"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Cpu, FileText, Sparkles } from "lucide-react";
import type { SourceSnippet } from "@/lib/api";

export function PipelinePanel({
  latency,
  sources,
}: {
  latency?: Record<string, number>;
  sources?: SourceSnippet[];
}) {
  const [open, setOpen] = useState(false);

  if (!latency && (!sources || sources.length === 0)) return null;

  const stages = [
    { name: "Query Rewrite", ms: latency?.query_rewrite_ms },
    { name: "Hybrid Retrieval", ms: latency?.retrieval_ms },
    { name: "Reranking", ms: latency?.rerank_ms },
    { name: "Context", ms: latency?.context_ms },
    { name: "Gemini", ms: latency?.generation_ms },
  ];

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 text-[11px] font-medium text-zinc-400 hover:text-emerald-400 transition-colors"
      >
        <Cpu className="h-3.5 w-3.5" />
        <span>
          Intelligence Pipeline
          {latency?.total_ms !== undefined ? ` · ${Math.round(latency.total_ms)} ms` : ""}
          {sources && sources.length > 0 ? ` · ${sources.length} sources` : ""}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3 space-y-3">
              {latency && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {stages.map((s, idx) => (
                    <div key={s.name} className="flex items-center gap-1.5">
                      <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                        {s.name}{" "}
                        <span className="text-emerald-400 tabular-nums">
                          {s.ms !== undefined ? `${Math.round(s.ms)}ms` : "—"}
                        </span>
                      </span>
                      {idx < stages.length - 1 && <span className="text-zinc-600">→</span>}
                    </div>
                  ))}
                </div>
              )}

              {sources && sources.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                    <Sparkles className="h-3 w-3 text-emerald-400" />
                    <span>Retrieved Evidence Chunks</span>
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {sources.map((src) => (
                      <div
                        key={src.chunk_id}
                        className="rounded-lg border border-zinc-800/70 bg-zinc-900/60 p-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between text-zinc-300 font-medium mb-1">
                          <span className="flex items-center gap-1 truncate">
                            <FileText className="h-3 w-3 text-emerald-400 shrink-0" />
                            {src.source} · p.{src.page_number}
                          </span>
                          <span className="text-[10px] uppercase text-zinc-500">
                            {src.extraction_method}
                          </span>
                        </div>
                        <p className="text-zinc-400 line-clamp-2">{src.snippet}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
