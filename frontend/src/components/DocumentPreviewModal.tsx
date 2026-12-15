"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Download, ExternalLink, FileText, Loader2, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { api, type AuthUser, type DocumentItem } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";

interface DocumentPreviewModalProps {
  doc: DocumentItem | null;
  user: AuthUser;
  onClose: () => void;
}

interface PreviewResult {
  key: string;
  url?: string;
  error?: string;
}

export function DocumentPreviewModal({ doc, user, onClose }: DocumentPreviewModalProps) {
  const [attempt, setAttempt] = useState(0);
  // Result is tagged with the request key so a previous document's URL or error is never shown.
  const [result, setResult] = useState<PreviewResult | null>(null);

  const requestKey = doc ? `${doc.id}:${attempt}` : null;

  useEffect(() => {
    if (!doc || !requestKey) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    api
      .getDocumentFile(user, doc.id)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ key: requestKey, url: objectUrl });
      })
      .catch((err) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            error: err instanceof Error ? err.message : "Could not load this document.",
          });
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc, user, requestKey]);

  const current = result && result.key === requestKey ? result : null;
  const url = current?.url ?? null;
  const error = current?.error ?? null;

  const titleId = "preview-dialog-title";

  return (
    <Modal
      open={!!doc}
      onClose={onClose}
      hideClose
      labelledBy={titleId}
      className="max-w-5xl overflow-hidden"
    >
      {doc && (
        <div className="flex h-[86vh] max-h-[860px] flex-col">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface2 text-muted">
              <FileText className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate text-[14px] font-medium text-ink" title={doc.filename}>
                {doc.filename}
              </h2>
              <p className="mt-0.5 truncate text-[12px] text-faint">
                {doc.page_count || "—"} {doc.page_count === 1 ? "page" : "pages"} ·{" "}
                {formatBytes(doc.file_size)} · Uploaded {formatDate(doc.upload_date) || "—"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {url && (
                <>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open PDF in a new tab"
                    title="Open in new tab"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
                  >
                    <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                  </a>
                  <a
                    href={url}
                    download={doc.filename}
                    aria-label="Download PDF"
                    title="Download"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
                  >
                    <Download className="h-4 w-4" strokeWidth={1.75} />
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="relative min-h-0 flex-1 bg-surface2">
            {!url && !error && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <p className="text-[13px]">Loading preview…</p>
              </div>
            )}

            {error && (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-danger-soft text-danger">
                  <AlertCircle className="h-5 w-5" />
                </span>
                <p className="mt-3 text-[14px] font-medium text-ink">Preview unavailable</p>
                <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">{error}</p>
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="mt-4 inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface2"
                >
                  Try again
                </button>
              </div>
            )}

            {url && (
              <iframe
                key={url}
                src={`${url}#view=FitH`}
                title={`Preview of ${doc.filename}`}
                className="h-full w-full border-0 bg-surface2"
              />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
