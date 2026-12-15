"use client";

import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { cx } from "@/lib/format";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = "confirm-dialog-title";
  return (
    <Modal open={open} onClose={loading ? () => {} : onCancel} labelledBy={titleId} className="max-w-[420px]">
      <div className="p-6">
        <h2 id={titleId} className="pr-8 text-[17px] font-semibold tracking-[-0.015em] text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-9 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface2 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={cx(
              "inline-flex h-9 min-w-[92px] items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] font-medium transition-colors disabled:opacity-60",
              tone === "danger"
                ? "bg-danger text-white hover:brightness-95 dark:text-[#1c0f0d]"
                : "bg-accent text-accent-fg hover:bg-accent-hover"
            )}
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
