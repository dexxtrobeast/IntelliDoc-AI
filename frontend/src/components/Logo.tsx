import { cx } from "@/lib/format";

/** IntelliDoc AI brand mark — a document tile with an intelligence spark. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cx("shrink-0 text-ink", className)}
    >
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M10.5 8.5h6.9L21.5 12.6V22a1.6 1.6 0 0 1-1.6 1.6h-9.4A1.6 1.6 0 0 1 8.9 22V10.1a1.6 1.6 0 0 1 1.6-1.6Z"
        fill="var(--surface)"
      />
      <path d="M17.2 8.5 21.5 12.8h-3.1a1.2 1.2 0 0 1-1.2-1.2V8.5Z" fill="var(--border-strong)" />
      <path
        d="M15.2 13.4c.22 1.62.88 2.28 2.5 2.5-1.62.22-2.28.88-2.5 2.5-.22-1.62-.88-2.28-2.5-2.5 1.62-.22 2.28-.88 2.5-2.5Z"
        fill="var(--accent)"
      />
      <rect x="11" y="19.4" width="7.2" height="1.5" rx="0.75" fill="var(--border-strong)" />
    </svg>
  );
}

export function Wordmark({
  className,
  markSize = 28,
  showBadge = true,
}: {
  className?: string;
  markSize?: number;
  showBadge?: boolean;
}) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 select-none", className)}>
      <LogoMark size={markSize} />
      <span className="flex items-baseline gap-1.5 leading-none">
        <span className="text-[15px] font-semibold tracking-[-0.025em] text-ink">IntelliDoc</span>
        {showBadge && (
          <span className="rounded-md border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none tracking-wide text-muted">
            AI
          </span>
        )}
      </span>
    </span>
  );
}
