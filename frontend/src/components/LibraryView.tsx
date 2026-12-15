"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { DocumentItem } from "@/lib/api";
import { cx, formatBytes, formatDate } from "@/lib/format";

type StatusFilter = "all" | "ready" | "processing" | "failed";

interface LibraryViewProps {
  docs: DocumentItem[];
  maxPdfs: number;
  selectedDocIds: string[];
  onToggleDoc: (id: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onUploadDocs: (files: File[]) => void;
  uploading: boolean;
  uploadFileName: string | null;
  uploadError: string | null;
  onDismissUploadError: () => void;
  onRequestDeleteDoc: (doc: DocumentItem) => void;
  onPreviewDoc: (doc: DocumentItem) => void;
  onBackToChat: () => void;
}

function statusOf(doc: DocumentItem): Exclude<StatusFilter, "all"> {
  if (doc.processing_status === "failed") return "failed";
  if (doc.processing_status === "ready") return "ready";
  return "processing";
}

function StatusBadge({ status }: { status: Exclude<StatusFilter, "all"> }) {
  if (status === "ready") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-success">
        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
        Ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-danger">
        <AlertCircle className="h-3 w-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-warning">
      <Loader2 className="h-3 w-3 animate-spin" />
      Processing
    </span>
  );
}

function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150",
        checked
          ? "border-accent bg-accent text-accent-fg"
          : "border-line-strong bg-bg text-transparent"
      )}
    >
      <Check className="h-2.5 w-2.5" strokeWidth={3} />
    </span>
  );
}

export function LibraryView({
  docs,
  maxPdfs,
  selectedDocIds,
  onToggleDoc,
  onSelectAll,
  onClearSelection,
  onUploadDocs,
  uploading,
  uploadFileName,
  uploadError,
  onDismissUploadError,
  onRequestDeleteDoc,
  onPreviewDoc,
  onBackToChat,
}: LibraryViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  const counts = useMemo(() => {
    const c = { all: docs.length, ready: 0, processing: 0, failed: 0 };
    for (const d of docs) c[statusOf(d)] += 1;
    return c;
  }, [docs]);

  // If the chosen filter empties out (e.g. after deleting the last failed doc), behave as All.
  const activeFilter: StatusFilter = filter !== "all" && counts[filter] === 0 ? "all" : filter;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      if (activeFilter !== "all" && statusOf(d) !== activeFilter) return false;
      if (q && !d.filename.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [docs, activeFilter, query]);

  const filters: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    ...(counts.ready > 0 ? [{ key: "ready" as const, label: "Ready", count: counts.ready }] : []),
    ...(counts.processing > 0
      ? [{ key: "processing" as const, label: "Processing", count: counts.processing }]
      : []),
    ...(counts.failed > 0 ? [{ key: "failed" as const, label: "Failed", count: counts.failed }] : []),
  ];

  const pick = (list: FileList | null) => {
    if (!list) return;
    onUploadDocs(Array.from(list));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const selectedReady = docs.filter(
    (d) => selectedDocIds.includes(d.id) && d.processing_status === "ready"
  ).length;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-7 sm:px-8 sm:pt-9">
        {/* Heading */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">
              Document Library
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
              {docs.length === 0
                ? "Add PDFs to your private library, then choose which ones the assistant can read."
                : `${selectedReady} of ${docs.length} ${docs.length === 1 ? "document" : "documents"} selected for chat context.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToChat}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surface2 sm:self-auto"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to chat
          </button>
        </div>

        {/* Selection helpers */}
        {docs.length > 0 && (
          <div className="mt-4 flex items-center gap-3 text-[12.5px]">
            <span className="text-faint">
              {selectedReady}/{docs.length} in context
            </span>
            <span className="h-3.5 w-px bg-line" aria-hidden="true" />
            <button
              type="button"
              onClick={onSelectAll}
              disabled={selectedReady === counts.ready}
              className="font-medium text-muted transition-colors hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
            >
              Select all ready
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              disabled={selectedDocIds.length === 0}
              className="font-medium text-muted transition-colors hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
            >
              Clear selection
            </button>
          </div>
        )}

        {/* Upload dropzone */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload PDF documents"
          onClick={() => !uploading && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !uploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!uploading) pick(e.dataTransfer.files);
          }}
          className={cx(
            "mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent/50",
            dragOver
              ? "border-accent bg-accent-soft"
              : "border-line-strong/70 bg-surface hover:border-accent/45 hover:bg-surface/80",
            uploading && "cursor-wait"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => pick(e.target.files)}
          />
          {uploading ? (
            <>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-bg">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
              </span>
              <p className="mt-3 text-[14px] font-medium text-ink">
                Uploading &amp; indexing{uploadFileName ? ` ${uploadFileName}` : " your PDF"}…
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                Extracting text, chunking and embedding. Large or scanned PDFs can take a moment.
              </p>
              <div className="mt-4 h-1 w-full max-w-xs overflow-hidden rounded-full bg-surface2" aria-hidden="true">
                <div className="bar-indeterminate h-full w-1/3 rounded-full bg-accent" />
              </div>
            </>
          ) : (
            <>
              <span
                className={cx(
                  "flex h-11 w-11 items-center justify-center rounded-xl border bg-bg transition-colors duration-200",
                  dragOver ? "border-accent text-accent" : "border-line text-muted"
                )}
              >
                <Upload className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <p className="mt-3 text-[14px] font-medium text-ink">
                {dragOver ? "Drop to upload" : "Drop PDFs here, or click to browse"}
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                PDF only · {docs.length} of {maxPdfs} library slots used · duplicates are detected
                automatically
              </p>
            </>
          )}
        </div>

        {/* Upload error */}
        <AnimatePresence initial={false}>
          {uploadError && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div
                role="alert"
                className="mt-3 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] leading-relaxed text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex-1">{uploadError}</span>
                <button
                  type="button"
                  onClick={onDismissUploadError}
                  aria-label="Dismiss error"
                  className="rounded-md p-0.5 transition-colors hover:bg-danger/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Toolbar */}
        {docs.length > 0 && (
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search documents"
                  aria-label="Search documents"
                  className="h-9 w-full rounded-lg border border-line bg-surface pl-8.5 pr-8 text-[13px] text-ink outline-none transition-colors placeholder:text-faint hover:border-line-strong focus:border-accent focus:ring-4 focus:ring-accent-soft"
                  style={{ paddingLeft: "2.1rem" }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-faint hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    aria-pressed={activeFilter === f.key}
                    className={cx(
                      "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors duration-150",
                      activeFilter === f.key
                        ? "border-line-strong bg-surface2 text-ink"
                        : "border-transparent text-muted hover:bg-surface2 hover:text-ink"
                    )}
                  >
                    {f.label}
                    <span className="text-[11px] tabular-nums text-faint">{f.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 self-end rounded-lg border border-line bg-surface p-0.5 sm:self-auto">
              <button
                type="button"
                onClick={() => setLayoutMode("grid")}
                aria-label="Grid view"
                aria-pressed={layoutMode === "grid"}
                className={cx(
                  "flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                  layoutMode === "grid" ? "bg-surface2 text-ink" : "text-faint hover:text-ink"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("list")}
                aria-label="List view"
                aria-pressed={layoutMode === "list"}
                className={cx(
                  "flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                  layoutMode === "list" ? "bg-surface2 text-ink" : "text-faint hover:text-ink"
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Documents */}
        <div className={cx("mt-4", layoutMode === "grid" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "flex flex-col gap-2")}>
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map((doc) => {
              const checked = selectedDocIds.includes(doc.id);
              const status = statusOf(doc);
              const meta = `${doc.page_count || "—"} ${doc.page_count === 1 ? "page" : "pages"} · ${formatBytes(doc.file_size)} · Uploaded ${formatDate(doc.upload_date) || "—"}`;

              const actions = (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onPreviewDoc(doc)}
                    aria-label={`Preview ${doc.filename}`}
                    title="Preview document"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface2 hover:text-ink"
                  >
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {layoutMode === "grid" ? "Preview" : <span className="sr-only">Preview</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteDoc(doc)}
                    aria-label={`Delete ${doc.filename}`}
                    title="Delete document"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              );

              if (layoutMode === "list") {
                return (
                  <motion.div
                    key={doc.id}
                    layout={!reduce}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className={cx(
                      "flex items-center gap-3 rounded-xl border bg-surface px-3.5 py-3 transition-colors duration-150",
                      checked ? "border-accent/45 bg-accent-soft" : "border-line hover:border-line-strong"
                    )}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`${checked ? "Remove" : "Include"} ${doc.filename} in chat context`}
                      onClick={() => onToggleDoc(doc.id)}
                      className="rounded-md p-1"
                    >
                      <CheckBox checked={checked} />
                    </button>
                    <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface2 text-muted sm:flex">
                      <FileText className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-ink" title={doc.filename}>
                        {doc.filename}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-faint">{meta}</p>
                    </div>
                    <div className="hidden shrink-0 sm:block">
                      <StatusBadge status={status} />
                    </div>
                    {actions}
                  </motion.div>
                );
              }

              return (
                <motion.div
                  key={doc.id}
                  layout={!reduce}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  whileHover={reduce ? undefined : { y: -2 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className={cx(
                    "flex flex-col rounded-2xl border p-4 transition-[border-color,background-color,box-shadow] duration-200",
                    checked
                      ? "border-accent/45 bg-accent-soft shadow-soft"
                      : "border-line bg-surface hover:border-line-strong hover:shadow-soft"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface2 text-muted">
                      {status === "processing" ? (
                        <Loader2 className="h-4 w-4 animate-spin text-accent" />
                      ) : (
                        <FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      )}
                    </span>
                    <StatusBadge status={status} />
                  </div>

                  <p
                    className="mt-3.5 line-clamp-2 break-words text-[13.5px] font-medium leading-snug text-ink"
                    title={doc.filename}
                  >
                    {doc.filename}
                  </p>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-faint">
                    {doc.page_count || "—"} {doc.page_count === 1 ? "page" : "pages"} ·{" "}
                    {formatBytes(doc.file_size)}
                    <br />
                    Uploaded {formatDate(doc.upload_date) || "—"}
                  </p>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/80 pt-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => onToggleDoc(doc.id)}
                      className="-ml-1 inline-flex h-8 items-center gap-2 rounded-lg px-1.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface2/70 hover:text-ink"
                    >
                      <CheckBox checked={checked} />
                      {checked ? "In context" : "Add to context"}
                    </button>
                    {actions}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Empty states */}
        {docs.length === 0 && (
          <div className="mt-6 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-bg text-muted">
              <FileText className="h-5 w-5" strokeWidth={1.5} />
            </span>
            <p className="mt-3 text-[14px] font-medium text-ink">Your library is empty</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted">
              Upload your first PDF to unlock grounded answers with page-level citations.
            </p>
          </div>
        )}

        {docs.length > 0 && visible.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
            <p className="text-[13.5px] font-medium text-ink">No documents match</p>
            <p className="mt-1 text-[12.5px] text-muted">
              Try a different search term or clear the status filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="mt-4 inline-flex h-8 items-center rounded-lg border border-line bg-bg px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface2"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
