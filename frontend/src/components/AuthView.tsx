"use client";

import { motion } from "framer-motion";
import { ArrowRight, FileSearch, Globe, Shield, Sparkles } from "lucide-react";

export function AuthView({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070b0a] text-zinc-100 flex items-center justify-center p-4 sm:p-8">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 grid w-full max-w-5xl gap-8 lg:grid-cols-2 lg:items-center">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>IntelliDoc AI · Document Intelligence</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1]">
            Your documents. <span className="text-emerald-400">Understood.</span>
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 max-w-md">
            Turn complex PDFs into grounded conversations, verifiable citations, and
            evidence-scored insights.
          </p>

          <div className="grid gap-3 pt-2 text-sm text-zinc-300">
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-2 text-emerald-400">
                <FileSearch className="h-4 w-4" />
              </div>
              <span>Hybrid vector + keyword search with selective OCR (up to 5 PDFs)</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-2 text-emerald-400">
                <Globe className="h-4 w-4" />
              </div>
              <span>Low, Medium, and High effort modes with external web synthesis</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-2 text-emerald-400">
                <Shield className="h-4 w-4" />
              </div>
              <span>Evidence-based Answer Quality Meter on every response</span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="rounded-2xl border border-zinc-800/90 bg-zinc-950/80 p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-6"
        >
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white">Ready to explore your PDFs?</h2>
            <p className="text-sm text-zinc-400">
              No sign-up required. Upload up to 5 PDFs in your session and start asking
              questions immediately.
            </p>
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-3 text-sm font-semibold text-zinc-950 hover:from-emerald-400 hover:to-teal-400 transition-all shadow-lg shadow-emerald-500/20"
          >
            <span>Let&apos;s Continue</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.div>
      </div>
    </div>
  );
}
