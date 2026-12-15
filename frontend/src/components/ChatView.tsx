"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  FileText,
  FlaskConical,
  FolderOpen,
  Lightbulb,
  ListTree,
  Loader2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { ChatMessageItem } from "@/components/ChatMessageItem";
import { Composer, type AnswerDepth } from "@/components/Composer";
import { LogoMark } from "@/components/Logo";
import type {
  AuthUser,
  ChatMessage,
  DocumentItem,
  FeedbackRating,
} from "@/lib/api";
import { cx, firstName, greeting } from "@/lib/format";

const EASE = [0.22, 1, 0.36, 1] as const;

const SUGGESTIONS = [
  {
    icon: ListTree,
    title: "Summarize the key points",
    hint: "An executive overview with citations",
    prompt: "Summarize the key points of the selected documents.",
  },
  {
    icon: FlaskConical,
    title: "Explain the methodology",
    hint: "Break down how the work was done",
    prompt: "Explain the methodology described in the selected documents.",
  },
  {
    icon: Lightbulb,
    title: "What are the main conclusions?",
    hint: "Findings and takeaways, grounded in the text",
    prompt: "What are the main conclusions and findings?",
  },
  {
    icon: TriangleAlert,
    title: "Limitations and caveats",
    hint: "Surface assumptions and open issues",
    prompt: "What limitations, assumptions, or caveats are mentioned?",
  },
];

/* --------------------------- sub-components --------------------------- */

function MessageSkeleton() {
  return (
    <div className="space-y-10 py-2" aria-hidden="true">
      {[0, 1, 2].map((i) =>
        i % 2 === 0 ? (
          <div key={i} className="flex gap-4">
            <div className="h-6 w-6 shrink-0 animate-pulse rounded-lg bg-surface2" />
            <div className="flex-1 space-y-2.5 pt-1">
              <div className="h-3 w-24 animate-pulse rounded bg-surface2" />
              <div className="h-3.5 w-full animate-pulse rounded bg-surface2" />
              <div className="h-3.5 w-[88%] animate-pulse rounded bg-surface2" />
              <div className="h-3.5 w-[60%] animate-pulse rounded bg-surface2" />
            </div>
          </div>
        ) : (
          <div key={i} className="flex justify-end">
            <div className="h-10 w-56 animate-pulse rounded-2xl rounded-br-md bg-surface2" />
          </div>
        )
      )}
    </div>
  );
}

function ThinkingIndicator({ since }: { since: number | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const totalSeconds = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  const elapsed = `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;

  return (
    <div className="flex gap-3 sm:gap-4" role="status" aria-live="polite">
      <LogoMark size={26} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-medium leading-6 text-ink">IntelliDoc AI</p>
        <div className="mt-1 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-3.5 py-2.5">
          <span className="flex items-center gap-1" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="dot-breathe h-1.5 w-1.5 rounded-full bg-muted"
                style={{ animationDelay: `${i * 0.16}s` }}
              />
            ))}
          </span>
          <span className="text-[13px] text-muted">
            Searching your documents and composing an answer…
          </span>
          <span className="font-mono text-[11.5px] tabular-nums text-faint">{elapsed}</span>
        </div>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  user: AuthUser;
  docs: DocumentItem[];
  selectedCount: number;
  uploading: boolean;
  uploadFileName: string | null;
  sending: boolean;
  onPickFile: () => void;
  onDropFiles: (files: File[]) => void;
  onSend: (prompt: string) => void;
  onOpenLibrary: () => void;
}

function EmptyState({
  user,
  docs,
  selectedCount,
  uploading,
  uploadFileName,
  sending,
  onPickFile,
  onDropFiles,
  onSend,
  onOpenLibrary,
}: EmptyStateProps) {
  const [dragOver, setDragOver] = useState(false);

  /* No documents at all — onboarding */
  if (docs.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <div className="w-full max-w-xl">
          <LogoMark size={42} className="mx-auto" />
          <h1 className="mt-6 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[30px]">
            Start with a document
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-[14.5px] leading-relaxed text-muted">
            Add a PDF and IntelliDoc AI will index it so you can ask questions and get answers
            grounded in the exact pages.
          </p>

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload a PDF"
            onClick={() => !uploading && onPickFile()}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !uploading) {
                e.preventDefault();
                onPickFile();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!uploading) onDropFiles(Array.from(e.dataTransfer.files));
            }}
            className={cx(
              "mx-auto mt-8 flex max-w-lg flex-col items-center rounded-2xl border border-dashed px-6 py-8 outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent/50",
              dragOver
                ? "border-accent bg-accent-soft"
                : "border-line-strong/70 bg-surface hover:border-accent/45",
              uploading && "cursor-wait"
            )}
          >
            {uploading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <p className="mt-3 text-[13.5px] font-medium text-ink">
                  Uploading &amp; indexing{uploadFileName ? ` ${uploadFileName}` : " your PDF"}…
                </p>
                <div className="mt-3 h-1 w-48 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
                  <div className="bar-indeterminate h-full w-1/3 rounded-full bg-accent" />
                </div>
              </>
            ) : (
              <>
                <span
                  className={cx(
                    "flex h-10 w-10 items-center justify-center rounded-xl border bg-bg transition-colors",
                    dragOver ? "border-accent text-accent" : "border-line text-muted"
                  )}
                >
                  <Upload className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <p className="mt-3 text-[13.5px] font-medium text-ink">
                  {dragOver ? "Drop to upload" : "Drop a PDF here, or click to browse"}
                </p>
                <p className="mt-1 text-[12.5px] text-muted">
                  PDF only · extracted, chunked and embedded for retrieval
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* Documents exist, but none are selected */
  if (selectedCount === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
        <div className="max-w-md">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-muted">
            <FileText className="h-5 w-5" strokeWidth={1.5} />
          </span>
          <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-ink">
            No documents in context
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            You have {docs.length} {docs.length === 1 ? "document" : "documents"} in your library.
            Choose which ones the assistant should read before asking a question.
          </p>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-accent-fg transition-colors hover:bg-accent-hover"
          >
            <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
            Choose documents
          </button>
        </div>
      </div>
    );
  }

  /* Ready — greeting + suggestions */
  return (
    <div className="flex flex-1 flex-col justify-center py-6 sm:py-10">
      <div className="max-w-2xl">
        <p className="flex items-center gap-2 text-[12.5px] font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
          {greeting()}, {firstName(user.full_name)}
        </p>
        <h1 className="mt-3 text-[30px] font-semibold leading-[1.12] tracking-[-0.035em] text-ink sm:text-[38px]">
          What would you like to{" "}
          <span className="font-serif font-normal italic tracking-[-0.01em]">understand?</span>
        </h1>
        <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-muted">
          Ask in plain language. IntelliDoc AI searches your {selectedCount} selected{" "}
          {selectedCount === 1 ? "document" : "documents"} and cites the exact pages behind every
          answer.
        </p>
      </div>

      <div className="mt-8 grid max-w-2xl gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.title}
            type="button"
            onClick={() => onSend(s.prompt)}
            disabled={sending}
            className="group flex items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-left transition-all duration-200 hover:border-line-strong hover:bg-surface2/60 hover:shadow-soft active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-bg text-muted transition-colors duration-200 group-hover:text-accent">
              <s.icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-medium leading-snug text-ink">{s.title}</span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-faint opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">{s.hint}</span>
            </span>
          </button>
        ))}
      </div>

      <p className="mt-5 text-[12px] text-faint">
        Every answer is grounded only in the documents selected for this chat.
      </p>
    </div>
  );
}

/* ------------------------------- ChatView ------------------------------- */

export interface ChatViewProps {
  user: AuthUser;
  activeConvId: string | null;
  messages: ChatMessage[];
  messagesLoading: boolean;
  docs: DocumentItem[];
  selectedDocIds: string[];
  onToggleDoc: (id: string) => void;
  feedback: Record<string, FeedbackRating>;
  sending: boolean;
  showThinking: boolean;
  thinkingSince: number | null;
  question: string;
  onQuestionChange: (value: string) => void;
  onSend: (text?: string) => void;
  onUploadDocs: (files: File[]) => void;
  uploading: boolean;
  uploadFileName: string | null;
  onOpenLibrary: () => void;
  answerDepth: AnswerDepth;
  onDepthChange: (depth: AnswerDepth) => void;
  onCopy: (text: string) => void;
  onFeedback: (messageId: string, rating: FeedbackRating) => void;
  onRegenerate: (index: number) => void;
  onRetry: (index: number) => void;
}

export function ChatView({
  user,
  activeConvId,
  messages,
  messagesLoading,
  docs,
  selectedDocIds,
  onToggleDoc,
  feedback,
  sending,
  showThinking,
  thinkingSince,
  question,
  onQuestionChange,
  onSend,
  onUploadDocs,
  uploading,
  uploadFileName,
  onOpenLibrary,
  answerDepth,
  onDepthChange,
  onCopy,
  onFeedback,
  onRegenerate,
  onRetry,
}: ChatViewProps) {
  const reduce = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const nearBottomRef = useRef(true);
  const prevConvRef = useRef<string | null>(null);
  const prevCountRef = useRef(0);
  const prevThinkingRef = useRef(false);

  /* Auto-scroll:
     - conversation change / initial load → jump to the latest message
     - the user just sent a message / generation just started → smooth scroll
     - a reply arrives → follow only if the user is near the bottom
     If the user has scrolled up to read, we never yank them away. */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const behavior: ScrollBehavior = reduce ? "auto" : "smooth";
    const convChanged = prevConvRef.current !== activeConvId;
    const last = messages[messages.length - 1];
    const userJustSent = messages.length > prevCountRef.current && last?.role === "user";
    const thinkingStarted = showThinking && !prevThinkingRef.current;

    if (!messagesLoading) {
      if (convChanged) {
        el.scrollTop = el.scrollHeight;
        nearBottomRef.current = true;
      } else if (userJustSent || thinkingStarted) {
        el.scrollTo({ top: el.scrollHeight, behavior });
        nearBottomRef.current = true;
      } else if (messages.length !== prevCountRef.current || showThinking !== prevThinkingRef.current) {
        if (nearBottomRef.current) el.scrollTo({ top: el.scrollHeight, behavior });
      }
    }

    prevConvRef.current = activeConvId;
    prevCountRef.current = messages.length;
    prevThinkingRef.current = showThinking;
  }, [messages, messagesLoading, showThinking, activeConvId, reduce]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 130;
  };

  const pickFromInput = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onUploadDocs(Array.from(list));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const isEmpty = messages.length === 0 && !messagesLoading;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-8">
          {messagesLoading ? (
            <MessageSkeleton />
          ) : isEmpty && !showThinking ? (
            <EmptyState
              user={user}
              docs={docs}
              selectedCount={selectedDocIds.length}
              uploading={uploading}
              uploadFileName={uploadFileName}
              sending={sending}
              onPickFile={() => fileInputRef.current?.click()}
              onDropFiles={onUploadDocs}
              onSend={(prompt) => onSend(prompt)}
              onOpenLibrary={onOpenLibrary}
            />
          ) : (
            <div className="space-y-7 sm:space-y-8" aria-busy={showThinking}>
              <AnimatePresence initial={false}>
                {messages.map((m, idx) => {
                  const isLastAssistant =
                    idx === messages.length - 1 && m.role === "assistant" && !m.isError;
                  return (
                    <motion.div
                      key={`${activeConvId ?? "none"}-${m.id ?? `${m.role}-${idx}`}`}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduce ? 0.01 : 0.28, ease: EASE }}
                    >
                      <ChatMessageItem
                        message={m}
                        index={idx}
                        feedback={m.id ? feedback[m.id] : undefined}
                        canRegenerate={isLastAssistant && !showThinking}
                        busy={sending}
                        onCopy={onCopy}
                        onFeedback={onFeedback}
                        onRegenerate={onRegenerate}
                        onRetry={onRetry}
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              <AnimatePresence initial={false}>
                {showThinking && (
                  <motion.div
                    key="thinking"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduce ? 0.01 : 0.24, ease: EASE }}
                  >
                    <ThinkingIndicator since={thinkingSince} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-4">
        <Composer
          value={question}
          onChange={onQuestionChange}
          onSend={() => onSend()}
          onPickFile={() => fileInputRef.current?.click()}
          sending={sending}
          docs={docs}
          selectedDocIds={selectedDocIds}
          onToggleDoc={onToggleDoc}
          onOpenLibrary={onOpenLibrary}
          answerDepth={answerDepth}
          onDepthChange={onDepthChange}
          uploading={uploading}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => pickFromInput(e.target.files)}
        />
      </div>
    </div>
  );
}
