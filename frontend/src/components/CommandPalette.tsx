"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FileText,
  FolderOpen,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings2,
  Sun,
  Upload,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import type { ConversationItem, DocumentItem } from "@/lib/api";
import { cx } from "@/lib/format";

interface CommandItem {
  id: string;
  group: "Actions" | "Conversations" | "Documents";
  label: string;
  hint?: string;
  icon: ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationItem[];
  activeConvId: string | null;
  docs: DocumentItem[];
  selectedDocIds: string[];
  theme: "light" | "dark";
  onNewChat: () => void;
  onUpload: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onSelectConversation: (id: string) => void;
  onToggleDoc: (id: string) => void;
  onPreviewDoc: (doc: DocumentItem) => void;
}

export function CommandPalette({
  open,
  onClose,
  conversations,
  activeConvId,
  docs,
  selectedDocIds,
  theme,
  onNewChat,
  onUpload,
  onOpenLibrary,
  onOpenSettings,
  onToggleTheme,
  onSelectConversation,
  onToggleDoc,
  onPreviewDoc,
}: CommandPaletteProps) {
  // Workspace remounts this component with a fresh key each time it opens,
  // so query / active always start clean.
  const [query, setQuery] = useState("");
  const [activeRaw, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const wrap = (fn: () => void) => () => {
      fn();
      onClose();
    };

    const allActions: CommandItem[] = [
      { id: "new", group: "Actions", label: "New chat", hint: "Start a fresh conversation", icon: <Plus className="h-4 w-4" />, run: wrap(onNewChat) },
      { id: "upload", group: "Actions", label: "Upload PDF", hint: "Add a document to your library", icon: <Upload className="h-4 w-4" />, run: wrap(onUpload) },
      { id: "library", group: "Actions", label: "Open document library", hint: "Manage, preview and select PDFs", icon: <FolderOpen className="h-4 w-4" />, run: wrap(onOpenLibrary) },
      { id: "theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />, run: wrap(onToggleTheme) },
      { id: "settings", group: "Actions", label: "Open settings", icon: <Settings2 className="h-4 w-4" />, run: wrap(onOpenSettings) },
    ];
    const actions = allActions.filter((a) => !q || a.label.toLowerCase().includes(q));

    const convItems: CommandItem[] = conversations
      .filter((c) => !q || c.title.toLowerCase().includes(q))
      .slice(0, 6)
      .map((c) => ({
        id: `conv-${c.id}`,
        group: "Conversations",
        label: c.title,
        hint: c.id === activeConvId ? "Current" : "Open conversation",
        icon: <MessageSquare className="h-4 w-4" />,
        run: wrap(() => onSelectConversation(c.id)),
      }));

    const docItems: CommandItem[] = docs
      .filter((d) => !q || d.filename.toLowerCase().includes(q))
      .slice(0, 6)
      .map((d) => {
        const selected = selectedDocIds.includes(d.id);
        return {
          id: `doc-${d.id}`,
          group: "Documents",
          label: d.filename,
          hint: selected ? "In context · Enter to remove" : "Not in context · Enter to add",
          icon: <FileText className="h-4 w-4" />,
          run: wrap(() => onToggleDoc(d.id)),
        };
      });

    return [...actions, ...convItems, ...docItems];
  }, [
    query,
    theme,
    conversations,
    activeConvId,
    docs,
    selectedDocIds,
    onClose,
    onNewChat,
    onUpload,
    onOpenLibrary,
    onToggleTheme,
    onOpenSettings,
    onSelectConversation,
    onToggleDoc,
  ]);

  // Preview items only appear while searching to keep the default list calm.
  const previewItem: CommandItem | null = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const doc = docs.find((d) => d.filename.toLowerCase().includes(q));
    if (!doc) return null;
    return {
      id: `preview-${doc.id}`,
      group: "Documents",
      label: `Preview “${doc.filename}”`,
      hint: "Open document preview",
      icon: <Search className="h-4 w-4" />,
      run: () => {
        onClose();
        onPreviewDoc(doc);
      },
    };
  }, [query, docs, onClose, onPreviewDoc]);

  const allItems = useMemo(
    () => (previewItem ? [...items, previewItem] : items),
    [items, previewItem]
  );

  // Clamp the highlighted row whenever the filtered list shrinks.
  const active = Math.min(activeRaw, Math.max(0, allItems.length - 1));

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const groups: Array<CommandItem["group"]> = ["Actions", "Conversations", "Documents"];

  return (
    <Modal open={open} onClose={onClose} align="top" hideClose labelledBy="palette-title" className="max-w-[560px] overflow-hidden">
      <h2 id="palette-title" className="sr-only">
        Command palette
      </h2>
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search className="h-4 w-4 shrink-0 text-faint" strokeWidth={1.75} />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (allItems.length > 0) setActive((active + 1) % allItems.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (allItems.length > 0) setActive((active - 1 + allItems.length) % allItems.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              allItems[active]?.run();
            }
          }}
          placeholder="Search actions, conversations and documents…"
          aria-label="Search commands"
          className="h-13 w-full bg-transparent py-4 text-[14.5px] text-ink outline-none placeholder:text-faint focus-visible:outline-none"
        />
        <span className="kbd hidden shrink-0 sm:inline-flex">Esc</span>
      </div>

      <div ref={listRef} className="max-h-[min(420px,55vh)] overflow-y-auto p-2">
        {allItems.length === 0 && (
          <p className="px-3 py-8 text-center text-[13px] text-muted">
            No results for “{query.trim()}”.
          </p>
        )}

        {groups.map((group) => {
          const groupItems = allItems.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group} className="mb-1 last:mb-0">
              <p className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">
                {group}
              </p>
              {groupItems.map((item) => {
                const index = allItems.indexOf(item);
                const isActive = index === active;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-index={index}
                    onMouseMove={() => setActive(index)}
                    onClick={item.run}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-100",
                      isActive ? "bg-surface2 text-ink" : "text-muted"
                    )}
                  >
                    <span className={cx("shrink-0", isActive ? "text-accent" : "text-faint")}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{item.label}</span>
                    {item.hint && (
                      <span className="hidden shrink-0 text-[11.5px] text-faint sm:block">
                        {item.hint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-faint">
        <span className="flex items-center gap-1.5">
          <span className="kbd">↑</span>
          <span className="kbd">↓</span> navigate
        </span>
        <span className="flex items-center gap-1.5">
          <span className="kbd">↵</span> select
        </span>
        <span className="ml-auto">IntelliDoc AI</span>
      </div>
    </Modal>
  );
}
