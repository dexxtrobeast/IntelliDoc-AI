"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Command,
  Eye,
  FileText,
  Loader2,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Wordmark } from "@/components/Logo";
import { useTheme } from "@/components/ThemeProvider";
import type { AuthUser, ConversationItem, DocumentItem } from "@/lib/api";
import { cx, formatBytes, initials } from "@/lib/format";

export const SIDEBAR_WIDTH = 300;

export interface SidebarContentProps {
  user: AuthUser;
  conversations: ConversationItem[];
  activeConvId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => Promise<void>;
  onRequestDeleteConversation: (conv: ConversationItem) => void;

  docs: DocumentItem[];
  maxPdfs: number;
  selectedDocIds: string[];
  onToggleDoc: (id: string) => void;
  onUploadDocs: (files: File[]) => void;
  uploading: boolean;
  uploadFileName: string | null;
  onRequestDeleteDoc: (doc: DocumentItem) => void;
  onPreviewDoc: (doc: DocumentItem) => void;
  onOpenLibrary: () => void;

  view: "chat" | "library";
  onOpenSettings: () => void;
  onLogout: () => void;
  onOpenCommand: () => void;
  /** Desktop: collapse the sidebar. Mobile: close the drawer. */
  onCollapse: () => void;
  isMobile?: boolean;
}

export function SidebarContent(props: SidebarContentProps) {
  const {
    user,
    conversations,
    activeConvId,
    onSelectConversation,
    onNewChat,
    onRenameConversation,
    onRequestDeleteConversation,
    docs,
    maxPdfs,
    selectedDocIds,
    onToggleDoc,
    onUploadDocs,
    uploading,
    uploadFileName,
    onRequestDeleteDoc,
    onPreviewDoc,
    onOpenLibrary,
    view,
    onOpenSettings,
    onLogout,
    onOpenCommand,
    onCollapse,
    isMobile,
  } = props;

  const { theme, toggleTheme } = useTheme();
  const reduce = useReducedMotion();

  const [convQuery, setConvQuery] = useState("");
  const [docQuery, setDocQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const renameCancelled = useRef(false);

  const filteredConvs = useMemo(() => {
    const q = convQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, convQuery]);

  const filteredDocs = useMemo(() => {
    const q = docQuery.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => d.filename.toLowerCase().includes(q));
  }, [docs, docQuery]);

  const startRename = (conv: ConversationItem) => {
    renameCancelled.current = false;
    setRenamingId(conv.id);
    setRenameValue(conv.title);
  };

  const commitRename = async () => {
    const id = renamingId;
    if (!id || renameCancelled.current) return;
    const title = renameValue.trim();
    const original = conversations.find((c) => c.id === id)?.title ?? "";
    setRenamingId(null);
    if (!title || title === original) return;
    try {
      await onRenameConversation(id, title);
    } catch {
      // parent surfaces the error via toast and keeps the old title
    }
  };

  const pickFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    const rejected = list.length - files.length;
    if (files.length > 0) onUploadDocs(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (rejected > 0 && files.length === 0) {
      // Let the parent show a consistent toast.
      onUploadDocs([]);
    }
  };

  const usage = Math.min(100, (docs.length / Math.max(1, maxPdfs)) * 100);

  return (
    <div className="flex h-full w-full flex-col bg-surface">
      {/* ---------- Brand + collapse ---------- */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 pl-4 pr-3">
        <Wordmark markSize={26} />
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Open command palette"
            data-tip="Command palette · Ctrl K"
            className="tip tip-right-inline hidden h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface2 hover:text-ink sm:inline-flex"
          >
            <Command className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label={isMobile ? "Close navigation" : "Collapse sidebar"}
            data-tip={isMobile ? "Close" : "Collapse sidebar"}
            className={cx(
              "flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface2 hover:text-ink",
              !isMobile && "tip"
            )}
          >
            {isMobile ? <X className="h-4 w-4" /> : <CollapseIcon />}
          </button>
        </div>
      </div>

      {/* ---------- New chat ---------- */}
      <div className="shrink-0 px-3 pb-2.5">
        <button
          type="button"
          onClick={onNewChat}
          className="group flex h-9 w-full items-center justify-between rounded-xl border border-line bg-bg px-3 text-[13px] font-medium text-ink shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-all duration-150 hover:border-line-strong hover:bg-surface2 active:scale-[0.99]"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-muted transition-colors group-hover:text-accent" strokeWidth={2} />
            New chat
          </span>
          <span className="kbd hidden sm:inline-flex">⌘K</span>
        </button>
      </div>

      {/* ---------- Scrollable middle ---------- */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {/* Conversations */}
        <section aria-label="Conversations">
          <div className="relative mb-1.5">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={convQuery}
              onChange={(e) => setConvQuery(e.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
              className="h-8 w-full rounded-lg border border-transparent bg-transparent pl-8 pr-7 text-[12.5px] text-ink outline-none transition-colors placeholder:text-faint hover:bg-surface2 focus:border-line focus:bg-bg focus:ring-2 focus:ring-accent-soft"
            />
            {convQuery && (
              <button
                type="button"
                onClick={() => setConvQuery("")}
                aria-label="Clear conversation search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-faint hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {filteredConvs.map((c) => {
              const active = c.id === activeConvId && view === "chat";
              const renaming = renamingId === c.id;
              return (
                <div
                  key={c.id}
                  className={cx(
                    "group relative flex items-center rounded-lg transition-colors duration-150",
                    active ? "bg-surface2" : "hover:bg-surface2/70"
                  )}
                >
                  {renaming ? (
                    <input
                      autoFocus
                      value={renameValue}
                      maxLength={120}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={() => void commitRename()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          renameCancelled.current = true;
                          setRenamingId(null);
                        }
                      }}
                      aria-label="Conversation title"
                      className="m-0.5 h-8 min-w-0 flex-1 rounded-md border border-accent/50 bg-bg px-2.5 text-[13px] text-ink outline-none ring-2 ring-accent-soft"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(c.id)}
                        title={c.title}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 pl-2.5 pr-1 text-left text-[13px]"
                      >
                        <span
                          className={cx(
                            "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
                            active ? "bg-accent" : "bg-line-strong/70"
                          )}
                          aria-hidden="true"
                        />
                        <span className={cx("truncate", active ? "font-medium text-ink" : "text-muted group-hover:text-ink")}>
                          {c.title}
                        </span>
                      </button>
                      <div
                        className={cx(
                          "flex shrink-0 items-center gap-0.5 pr-1 transition-opacity duration-150",
                          "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => startRename(c)}
                          aria-label={`Rename ${c.title}`}
                          title="Rename"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-bg hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteConversation(c)}
                          aria-label={`Delete ${c.title}`}
                          title="Delete"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-bg hover:text-danger"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {filteredConvs.length === 0 && (
              <p className="px-2.5 py-3 text-[12.5px] text-faint">
                {convQuery ? "No conversations match your search." : "No conversations yet."}
              </p>
            )}
          </div>
        </section>

        <div className="mx-1 my-4 h-px bg-line" role="separator" />

        {/* Document library */}
        <section aria-label="Document library">
          <div className="mb-2 flex items-center justify-between px-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
              Library
            </h3>
            <div className="flex items-center gap-1.5">
              <span className="text-[11.5px] tabular-nums text-faint">
                {docs.length}/{maxPdfs}
              </span>
              <button
                type="button"
                onClick={onOpenLibrary}
                aria-label="Open document library"
                title="Open document library"
                className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface2 hover:text-ink"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Capacity */}
          <div className="mx-1 mb-2.5 h-[3px] overflow-hidden rounded-full bg-surface2" aria-hidden="true">
            <motion.div
              className="h-full rounded-full bg-accent/80"
              initial={false}
              animate={{ width: `${usage}%` }}
              transition={{ duration: reduce ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          {/* Upload dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              pickFiles(e.dataTransfer.files);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => pickFiles(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className={cx(
                "flex w-full items-center gap-2.5 rounded-xl border border-dashed px-3 py-2.5 text-left transition-all duration-200 disabled:cursor-wait",
                dragOver
                  ? "border-accent bg-accent-soft"
                  : "border-line-strong/70 bg-bg/60 hover:border-line-strong hover:bg-surface2/70"
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                ) : (
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-medium text-ink">
                  {uploading ? "Uploading & indexing…" : dragOver ? "Drop to upload" : "Add a PDF"}
                </span>
                <span className="block truncate text-[11px] text-faint">
                  {uploading && uploadFileName ? uploadFileName : "Click or drag a file here"}
                </span>
              </span>
            </button>
          </div>

          {uploading && (
            <div className="mx-1 mt-2 h-0.5 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
              <div className="bar-indeterminate h-full w-1/3 rounded-full bg-accent" />
            </div>
          )}

          {/* Library search */}
          {docs.length > 3 && (
            <div className="relative mt-2.5">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={docQuery}
                onChange={(e) => setDocQuery(e.target.value)}
                placeholder="Filter documents"
                aria-label="Filter documents"
                className="h-8 w-full rounded-lg border border-transparent bg-transparent pl-8 pr-2.5 text-[12.5px] text-ink outline-none transition-colors placeholder:text-faint hover:bg-surface2 focus:border-line focus:bg-bg focus:ring-2 focus:ring-accent-soft"
              />
            </div>
          )}

          {/* Documents */}
          <div className="mt-1.5 max-h-[248px] space-y-0.5 overflow-y-auto pr-0.5">
            <AnimatePresence initial={false}>
              {filteredDocs.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                return (
                  <motion.div
                    key={doc.id}
                    layout={!reduce}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                    transition={{ duration: 0.18 }}
                    className={cx(
                      "group flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors duration-150",
                      checked ? "bg-accent-soft/60" : "hover:bg-surface2/70"
                    )}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`${checked ? "Remove" : "Include"} ${doc.filename} in chat context`}
                      onClick={() => onToggleDoc(doc.id)}
                      className={cx(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150",
                        checked
                          ? "border-accent bg-accent text-accent-fg"
                          : "border-line-strong bg-bg text-transparent hover:border-accent/60"
                      )}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleDoc(doc.id)}
                      title={doc.filename}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p
                        className={cx(
                          "truncate text-[12.5px] leading-tight",
                          checked ? "text-ink" : "text-muted group-hover:text-ink"
                        )}
                      >
                        {doc.filename}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight text-faint">
                        {doc.processing_status === "ready" ? (
                          <>
                            <span className="tabular-nums">{doc.page_count}p</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatBytes(doc.file_size)}</span>
                          </>
                        ) : doc.processing_status === "failed" ? (
                          <span className="flex items-center gap-1 text-danger">
                            <AlertCircle className="h-3 w-3" /> Failed
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-warning">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            {doc.processing_status === "uploading" ? "Uploading" : "Processing"}
                          </span>
                        )}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 lg:opacity-0 lg:transition-opacity lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => onPreviewDoc(doc)}
                        aria-label={`Preview ${doc.filename}`}
                        title="Preview"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-bg hover:text-ink"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteDoc(doc)}
                        aria-label={`Delete ${doc.filename}`}
                        title="Delete"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-bg hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {docs.length === 0 && (
              <div className="rounded-xl border border-line bg-bg/60 px-3 py-4 text-center">
                <FileText className="mx-auto h-4 w-4 text-faint" strokeWidth={1.75} />
                <p className="mt-1.5 text-[12.5px] text-muted">No documents yet</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
                  Add a PDF to start a conversation.
                </p>
              </div>
            )}
            {docs.length > 0 && filteredDocs.length === 0 && (
              <p className="px-2.5 py-3 text-[12.5px] text-faint">No documents match.</p>
            )}
          </div>
        </section>
      </div>

      {/* ---------- Footer ---------- */}
      <div className="shrink-0 border-t border-line p-3">
        <div className="flex items-center gap-2.5 px-1 py-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[11.5px] font-semibold text-bg">
            {initials(user.full_name || user.email)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium leading-tight text-ink">
              {user.full_name || "Account"}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] leading-tight text-faint">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface2 hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-bg/60 text-[12.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <Settings2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            Settings
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-bg/60 text-[12.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CollapseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M9 4v16" />
      <path d="M16 10l-2 2 2 2" />
    </svg>
  );
}
