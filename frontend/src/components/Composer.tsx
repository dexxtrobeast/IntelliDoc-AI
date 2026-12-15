"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  ChevronDown,
  FileText,
  FolderOpen,
  Loader2,
  Paperclip,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { DocumentItem } from "@/lib/api";
import { cx } from "@/lib/format";

export type AnswerDepth = "Balanced" | "Concise" | "Detailed";

const DEPTHS: AnswerDepth[] = ["Concise", "Balanced", "Detailed"];

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onPickFile: () => void;
  sending: boolean;
  docs: DocumentItem[];
  selectedDocIds: string[];
  onToggleDoc: (id: string) => void;
  onOpenLibrary: () => void;
  answerDepth: AnswerDepth;
  onDepthChange: (depth: AnswerDepth) => void;
  uploading: boolean;
}

export function Composer({
  value,
  onChange,
  onSend,
  onPickFile,
  sending,
  docs,
  selectedDocIds,
  onToggleDoc,
  onOpenLibrary,
  answerDepth,
  onDepthChange,
  uploading,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reduce = useReducedMotion();

  const selectedDocs = docs.filter((d) => selectedDocIds.includes(d.id));
  const hasDocs = selectedDocs.length > 0;
  const canSend = hasDocs && value.trim().length > 0 && !sending;

  // Auto-grow the textarea up to ~200px, then scroll internally.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  // Keep focus in the composer when a conversation finishes loading.
  useEffect(() => {
    if (!sending && hasDocs) {
      const el = textareaRef.current;
      if (el && document.activeElement === document.body) el.focus({ preventScroll: true });
    }
  }, [sending, hasDocs]);

  const visibleDocs = selectedDocs.slice(0, 3);
  const extraCount = selectedDocs.length - visibleDocs.length;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className={cx(
          "rounded-[22px] border bg-surface shadow-composer transition-[border-color,box-shadow] duration-200",
          "focus-within:border-accent/45 focus-within:shadow-[var(--elev-composer-focus)]",
          hasDocs ? "border-line" : "border-line"
        )}
      >
        {/* Context chips */}
        {(selectedDocs.length > 0 || docs.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2.5">
            <AnimatePresence initial={false} mode="popLayout">
              {visibleDocs.map((doc) => (
                <motion.span
                  key={doc.id}
                  layout={!reduce}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex h-6 max-w-[200px] items-center gap-1.5 rounded-lg border border-line bg-bg pl-2 pr-1 text-[11.5px] text-muted"
                  title={doc.filename}
                >
                  <FileText className="h-3 w-3 shrink-0 text-faint" strokeWidth={1.75} />
                  <span className="truncate">{doc.filename}</span>
                  <button
                    type="button"
                    onClick={() => onToggleDoc(doc.id)}
                    aria-label={`Remove ${doc.filename} from context`}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-surface2 hover:text-ink"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>

            {extraCount > 0 && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex h-6 items-center rounded-lg border border-line bg-bg px-2 text-[11.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                +{extraCount} more
              </button>
            )}

            {!hasDocs && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex h-6 items-center gap-1.5 rounded-lg border border-line bg-bg px-2 text-[11.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                <FolderOpen className="h-3 w-3" strokeWidth={1.75} />
                No documents selected — choose from library
              </button>
            )}
          </div>
        )}

        {/* Text input */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          disabled={!hasDocs || sending}
          aria-label="Ask a question about your documents"
          placeholder={
            docs.length === 0
              ? "Add a PDF to start asking questions…"
              : !hasDocs
                ? "Select at least one document to ask a question…"
                : sending
                  ? "Generating an answer…"
                  : "Ask a question about your documents…"
          }
          className="block max-h-[200px] w-full resize-none bg-transparent px-4 pb-1 pt-3 text-[15px] leading-6 text-ink outline-none placeholder:text-faint focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />

        {/* Bottom bar */}
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
          <div className="flex min-w-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onPickFile}
              disabled={uploading}
              aria-label="Attach a PDF"
              data-tip="Attach a PDF"
              className={cx(
                "tip inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink",
                uploading && "cursor-wait opacity-60"
              )}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
              ) : (
                <Paperclip className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>

            <label className="relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] text-muted transition-colors hover:bg-surface2 hover:text-ink">
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Depth</span>
              <select
                value={answerDepth}
                onChange={(e) => onDepthChange(e.target.value as AnswerDepth)}
                aria-label="Answer depth"
                className="cursor-pointer appearance-none bg-transparent pr-4 text-[12.5px] font-medium text-ink outline-none focus-visible:outline-none"
              >
                {DEPTHS.map((d) => (
                  <option key={d} value={d} className="bg-surface text-ink">
                    {d}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-1.5 h-3 w-3 text-faint"
                aria-hidden="true"
              />
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 text-[11px] text-faint lg:flex">
              <span className="kbd">↵</span> send
              <span className="ml-1 kbd">⇧↵</span> new line
            </span>
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label={sending ? "Generating answer" : "Send question"}
              className={cx(
                "flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 active:scale-95",
                canSend
                  ? "bg-accent text-accent-fg shadow-soft hover:bg-accent-hover"
                  : "bg-surface2 text-faint"
              )}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
              )}
            </button>
          </div>
        </div>
      </div>

      <p className="mt-2 hidden text-center text-[11px] leading-relaxed text-faint sm:block">
        IntelliDoc AI grounds answers in your documents. Verify important details against the cited
        pages.
      </p>
    </div>
  );
}
