"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  FileText,
  RefreshCw,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Timer,
} from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { Markdown } from "@/components/Markdown";
import { EvidenceBadge, QualityMeter } from "@/components/QualityMeter";
import { PipelinePanel, SourcesPanel } from "@/components/PipelinePanel";
import type { ChatMessage, FeedbackRating } from "@/lib/api";
import { cx, relativeTime } from "@/lib/format";

type Panel = "quality" | "sources" | "pipeline" | null;

const EASE = [0.22, 1, 0.36, 1] as const;

/* ------------------------------ pieces ------------------------------ */

function ActionButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      data-tip={label}
      className={cx(
        "tip inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors duration-150 disabled:opacity-35",
        active
          ? "bg-accent-soft text-accent"
          : "text-faint hover:bg-surface2 hover:text-ink"
      )}
    >
      {children}
    </button>
  );
}

function PillButton({
  label,
  open,
  onClick,
  icon,
  count,
  disabled,
}: {
  label: string;
  open: boolean;
  onClick: () => void;
  icon?: ReactNode;
  count?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={open}
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors duration-150 disabled:opacity-40",
        open
          ? "border-line-strong bg-surface2 text-ink"
          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
      )}
    >
      {icon}
      <span>{label}</span>
      {count !== undefined && <span className="tabular-nums text-ink">{count}</span>}
      <ChevronDown
        className={cx("h-3 w-3 text-faint transition-transform duration-200", open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
  );
}

function PanelReveal({
  show,
  children,
  reduce,
}: {
  show: boolean;
  children: ReactNode;
  reduce: boolean | null;
}) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, height: "auto" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={{ duration: reduce ? 0.01 : 0.26, ease: EASE }}
          className="overflow-hidden"
        >
          <div className="pt-2.5">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* --------------------------- message item --------------------------- */

export interface ChatMessageItemProps {
  message: ChatMessage;
  index: number;
  feedback?: FeedbackRating;
  /** True only for the final assistant reply, which Regenerate acts on. */
  canRegenerate: boolean;
  busy: boolean;
  onCopy: (text: string) => void;
  onFeedback: (messageId: string, rating: FeedbackRating) => void;
  onRegenerate: (index: number) => void;
  /** Re-send the question after a failed request (index = the error message). */
  onRetry: (index: number) => void;
}

export function ChatMessageItem({
  message,
  index,
  feedback,
  canRegenerate,
  busy,
  onCopy,
  onFeedback,
  onRegenerate,
  onRetry,
}: ChatMessageItemProps) {
  const [panel, setPanel] = useState<Panel>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const reduce = useReducedMotion();

  /* ------------------------------ user ------------------------------ */
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-bubble px-4 py-2.5 text-[15px] leading-relaxed text-ink sm:max-w-[78%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  /* --------------------------- assistant error --------------------------- */
  if (message.isError) {
    return (
      <div className="flex gap-3 sm:gap-4">
        <LogoMark size={26} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-medium leading-6 text-ink">IntelliDoc AI</p>
          <div
            role="alert"
            className="mt-2 flex flex-col gap-3 rounded-xl border border-danger/25 bg-danger-soft p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message.content}</span>
            </div>
            <button
              type="button"
              onClick={() => onRetry(index)}
              disabled={busy}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-line bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface2 disabled:opacity-50 sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------- assistant ---------------------------- */
  const sources = message.sources ?? [];
  const metrics = message.answer_quality_metrics;
  const latency = message.latency_ms;
  const hasQuality = !!metrics && metrics.overall_quality !== undefined;
  const hasPipeline = !!latency && Object.keys(latency).length > 0;
  const messageId = message.id;

  const toggle = (next: Exclude<Panel, null>) => {
    setPanel((prev) => (prev === next ? null : next));
  };

  const handleCitation = (source: string, page: number) => {
    setFocusKey(`${source}::${page}`);
    setPanel("sources");
  };

  const handleCopy = () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex gap-3 sm:gap-4">
      <LogoMark size={26} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="text-[12.5px] font-medium leading-6 text-ink">IntelliDoc AI</p>
          {message.timestamp && (
            <span className="text-[11px] text-faint">{relativeTime(message.timestamp)}</span>
          )}
        </div>

        <div className="mt-1">
          <Markdown content={message.content} onCitationClick={handleCitation} />
        </div>

        {/* Action row */}
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <ActionButton label={copied ? "Copied" : "Copy response"} onClick={handleCopy}>
            {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          </ActionButton>

          {canRegenerate && (
            <ActionButton
              label="Regenerate response"
              onClick={() => onRegenerate(index)}
              disabled={busy}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </ActionButton>
          )}

          {messageId && (
            <>
              <ActionButton
                label="Helpful"
                active={feedback === "up"}
                onClick={() => onFeedback(messageId, "up")}
                disabled={busy}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
              </ActionButton>
              <ActionButton
                label="Not helpful"
                active={feedback === "down"}
                onClick={() => onFeedback(messageId, "down")}
                disabled={busy}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </ActionButton>
            </>
          )}

          {(hasQuality || sources.length > 0 || hasPipeline) && (
            <span className="mx-1 hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
          )}

          <EvidenceBadge
            metrics={metrics}
            open={panel === "quality"}
            onToggle={() => toggle("quality")}
          />

          {sources.length > 0 && (
            <PillButton
              label="Sources"
              count={sources.length}
              icon={<FileText className="h-3.5 w-3.5" strokeWidth={1.75} />}
              open={panel === "sources"}
              onClick={() => toggle("sources")}
            />
          )}

          {hasPipeline && (
            <PillButton
              label="Pipeline"
              icon={<Timer className="h-3.5 w-3.5" strokeWidth={1.75} />}
              open={panel === "pipeline"}
              onClick={() => toggle("pipeline")}
            />
          )}
        </div>

        {/* Expandable panels */}
        <PanelReveal show={panel === "quality"} reduce={reduce}>
          <QualityMeter metrics={metrics} />
        </PanelReveal>
        <PanelReveal show={panel === "sources"} reduce={reduce}>
          <SourcesPanel sources={sources} focusKey={focusKey} />
        </PanelReveal>
        <PanelReveal show={panel === "pipeline"} reduce={reduce}>
          <PipelinePanel latency={latency} />
        </PanelReveal>
      </div>
    </div>
  );
}
