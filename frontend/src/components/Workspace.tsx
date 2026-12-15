"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FileText, FolderOpen, Menu, MessageSquare, Moon, Sun } from "lucide-react";
import { ChatView } from "@/components/ChatView";
import { CommandPalette } from "@/components/CommandPalette";
import type { AnswerDepth } from "@/components/Composer";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";
import { LibraryView } from "@/components/LibraryView";
import { SettingsModal } from "@/components/SettingsModal";
import { SIDEBAR_WIDTH, SidebarContent } from "@/components/Sidebar";
import { useTheme } from "@/components/ThemeProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import {
  api,
  type AuthUser,
  type ChatMessage,
  type ConversationItem,
  type DocumentItem,
  type FeedbackRating,
} from "@/lib/api";
import { cx, titleFromQuestion } from "@/lib/format";

const EASE = [0.22, 1, 0.36, 1] as const;
const DEFAULT_TITLE = "New Conversation";

type View = "chat" | "library";

type ConfirmState =
  | { kind: "doc"; doc: DocumentItem }
  | { kind: "conv"; conv: ConversationItem }
  | null;

type ChatMode =
  | { kind: "send"; tempUserId: string; firstMessage: boolean }
  | { kind: "regenerate"; replaceIndex: number; oldAssistantId?: string }
  | { kind: "retry" };

function errorMessage(err: unknown, fallback = "Request failed. Please try again."): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function Workspace({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const reduce = useReducedMotion();

  /* ------------------------------ layout ------------------------------ */
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem("intellidoc-sidebar") !== "closed";
    } catch {
      return true;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [view, setView] = useState<View>("chat");

  /* ----------------------------- documents ---------------------------- */
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [maxPdfs, setMaxPdfs] = useState(10);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const selectionInitialized = useRef(false);

  /* --------------------------- conversations -------------------------- */
  const [convs, setConvs] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  /** Conversation id whose transcript + feedback are currently loaded. */
  const [loadedConvId, setLoadedConvId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, FeedbackRating>>({});
  const messagesLoading = !!activeConvId && loadedConvId !== activeConvId;

  /* -------------------------------- chat ------------------------------ */
  const [question, setQuestion] = useState("");
  // The workspace only mounts on the client, so reading the saved depth here is hydration-safe.
  const [answerDepth, setAnswerDepth] = useState<AnswerDepth>(() => {
    if (typeof window === "undefined") return "Balanced";
    try {
      const saved = localStorage.getItem("intellidoc-depth");
      if (saved === "Concise" || saved === "Balanced" || saved === "Detailed") return saved;
    } catch {
      // ignore storage errors
    }
    return "Balanced";
  });
  const [sending, setSending] = useState(false);
  const [sendingConvId, setSendingConvId] = useState<string | null>(null);
  const [thinkingSince, setThinkingSince] = useState<number | null>(null);

  /* ------------------------------- modals ----------------------------- */
  const [cmdOpen, setCmdOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const activeConvRef = useRef<string | null>(null);
  const convsRef = useRef<ConversationItem[]>([]);
  useEffect(() => {
    activeConvRef.current = activeConvId;
  }, [activeConvId]);
  useEffect(() => {
    convsRef.current = convs;
  }, [convs]);

  const handleDepthChange = (depth: AnswerDepth) => {
    setAnswerDepth(depth);
    try {
      localStorage.setItem("intellidoc-depth", depth);
    } catch {
      // ignore storage errors
    }
  };

  /* -------------------------- conversation sync ----------------------- */
  const syncConversations = useCallback(async () => {
    try {
      const res = await api.listConversations(user);
      setConvs(res.conversations);
    } catch {
      // non-fatal: keep the current list
    }
  }, [user]);

  /* ----------------------------- initial load ------------------------- */
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [dRes, cRes] = await Promise.all([
          api.listDocuments(user),
          api.listConversations(user),
        ]);
        if (cancelled) return;

        let convList = cRes.conversations;
        if (convList.length === 0) {
          const created = await api.createConversation(user, DEFAULT_TITLE);
          if (cancelled) return;
          convList = [created.conversation];
        }

        setDocs(dRes.documents);
        setMaxPdfs(dRes.max_pdfs);
        // Decide the initial selection outside the state updater: updaters must stay
        // pure (React StrictMode invokes them twice in development).
        const isInitialSelection = !selectionInitialized.current;
        if (isInitialSelection) selectionInitialized.current = true;
        const readyIds = dRes.documents
          .filter((d) => d.processing_status === "ready")
          .map((d) => d.id);
        setSelectedDocIds((prev) =>
          isInitialSelection
            ? readyIds
            : prev.filter((id) => dRes.documents.some((d) => d.id === id))
        );
        setConvs(convList);
        setActiveConvId((prev) =>
          prev && convList.some((c) => c.id === prev) ? prev : convList[0].id
        );
      } catch (err) {
        if (cancelled) return;
        toast({
          title: "Couldn't load your workspace",
          description: errorMessage(err, "Check that the IntelliDoc API is running and try again."),
          variant: "error",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, toast]);

  /* ---------------------- load messages for a chat -------------------- */
  useEffect(() => {
    if (!activeConvId) return;
    let cancelled = false;
    const convId = activeConvId;

    // `messagesLoading` is derived from loadedConvId, so no state is set synchronously here.
    Promise.all([
      api.getMessages(user, convId),
      api
        .getFeedback(user, convId)
        .catch(() => ({ feedback: {} as Record<string, FeedbackRating> })),
    ])
      .then(([mRes, fRes]) => {
        if (cancelled) return;
        setMessages(mRes.messages);
        setFeedback(fRes.feedback);
        setLoadedConvId(convId);
      })
      .catch((err) => {
        if (cancelled) return;
        setMessages([]);
        setFeedback({});
        setLoadedConvId(convId);
        toast({
          title: "Couldn't load this conversation",
          description: errorMessage(err),
          variant: "error",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeConvId, toast]);

  /* ------------------------------ shortcuts --------------------------- */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /* ------------------------------ sidebar ----------------------------- */
  const toggleSidebar = () => {
    setSidebarOpen((v) => {
      const next = !v;
      try {
        localStorage.setItem("intellidoc-sidebar", next ? "open" : "closed");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  /* --------------------------- conversations -------------------------- */
  const selectConversation = (id: string) => {
    setActiveConvId(id);
    setView("chat");
    setMobileNavOpen(false);
    if (id !== activeConvId) setQuestion("");
  };

  const handleNewChat = async () => {
    setMobileNavOpen(false);
    const current = convs.find((c) => c.id === activeConvId);
    if (current && current.title === DEFAULT_TITLE && messages.length === 0 && view === "chat") {
      return; // an empty draft conversation already exists — reuse it
    }
    try {
      const res = await api.createConversation(user, DEFAULT_TITLE);
      setConvs((prev) => [res.conversation, ...prev]);
      setActiveConvId(res.conversation.id);
      setMessages([]);
      setFeedback({});
      setQuestion("");
      setView("chat");
    } catch (err) {
      toast({ title: "Couldn't start a new chat", description: errorMessage(err), variant: "error" });
    }
  };

  const handleRenameConversation = async (id: string, title: string) => {
    const previous = convs;
    setConvs((list) => list.map((c) => (c.id === id ? { ...c, title } : c)));
    try {
      await api.renameConversation(user, id, title);
    } catch (err) {
      setConvs(previous);
      toast({ title: "Couldn't rename conversation", description: errorMessage(err), variant: "error" });
      throw err;
    }
  };

  /* ------------------------------ documents --------------------------- */
  const handleToggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllDocs = () => {
    setSelectedDocIds(docs.filter((d) => d.processing_status === "ready").map((d) => d.id));
  };

  const handleClearSelection = () => setSelectedDocIds([]);

  const handleUploadDocs = async (files: File[]) => {
    if (files.length === 0) return;
    if (uploading) return;
    setUploadError(null);

    const rejected = files.filter(
      (f) => !(f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"))
    );
    const pdfs = files.filter((f) => !rejected.includes(f));
    const errors: string[] = rejected.map((f) => `${f.name} is not a PDF file.`);

    const slots = Math.max(0, maxPdfs - docs.length);
    if (pdfs.length > 0 && slots === 0) {
      const msg = `Library capacity reached (${docs.length}/${maxPdfs}). Delete a document before uploading a new one.`;
      setUploadError(msg);
      toast({ title: "Library is full", description: msg, variant: "error" });
      return;
    }
    const batch = pdfs.slice(0, slots);
    if (pdfs.length > slots) {
      errors.push(`${pdfs.length - slots} file(s) were skipped because only ${slots} library slot(s) remained.`);
    }

    if (batch.length > 0) {
      setUploading(true);
      let ok = 0;
      let ocrNote: string | null = null;

      for (const file of batch) {
        setUploadFileName(file.name);
        try {
          const res = await api.uploadDocument(user, file);
          ok += 1;
          if (res.ocr_pages > 0) {
            ocrNote = `OCR was applied to ${res.ocr_pages} page(s) of ${file.name}.`;
          }
          // Refresh after each file so the list, capacity and selection stay accurate.
          const dRes = await api.listDocuments(user);
          setDocs(dRes.documents);
          setMaxPdfs(dRes.max_pdfs);
          setSelectedDocIds((prev) => {
            const stillThere = prev.filter((id) => dRes.documents.some((d) => d.id === id));
            return stillThere.includes(res.document.id) ? stillThere : [...stillThere, res.document.id];
          });
        } catch (err) {
          errors.push(`${file.name}: ${errorMessage(err, "Upload failed.")}`);
        }
      }

      try {
        const dRes = await api.listDocuments(user);
        setDocs(dRes.documents);
        setMaxPdfs(dRes.max_pdfs);
        setSelectedDocIds((prev) => prev.filter((id) => dRes.documents.some((d) => d.id === id)));
      } catch {
        // the per-file refresh above already updated the list
      }

      setUploading(false);
      setUploadFileName(null);

      if (ok > 0) {
        toast({
          title: `${ok} ${ok === 1 ? "document" : "documents"} ready`,
          description: ocrNote ?? "Indexed and added to your chat context.",
          variant: "success",
        });
      }
    }

    if (errors.length > 0) {
      setUploadError(errors.join(" "));
      toast({
        title: batch.length > 0 && errors.length <= batch.length ? "Upload issue" : "Upload failed",
        description: errors[0],
        variant: "error",
      });
    }
  };

  /* ------------------------------- chat ------------------------------- */
  const runChat = async (convId: string, q: string, docIds: string[], mode: ChatMode) => {
    setSending(true);
    setSendingConvId(convId);
    setThinkingSince(Date.now());
    try {
      const res = await api.chat(user, {
        conversation_id: convId,
        question: q,
        document_ids: docIds,
        answer_depth: answerDepth,
        regenerate: mode.kind === "regenerate",
      });

      const assistantMsg: ChatMessage = {
        id: res.assistant_message_id,
        role: "assistant",
        content: res.answer,
        answer_quality_metrics: res.quality_metrics,
        latency_ms: res.latency_ms,
        sources: res.sources,
        timestamp: new Date().toISOString(),
      };

      // Only touch the transcript if the user is still viewing this conversation.
      if (activeConvRef.current === convId) {
        if (mode.kind === "send") {
          setMessages((prev) => [
            ...prev.map((m) =>
              m.id === mode.tempUserId
                ? { ...m, id: res.user_message_id ?? undefined, clientOnly: false }
                : m
            ),
            assistantMsg,
          ]);
        } else if (mode.kind === "regenerate") {
          setMessages((prev) => prev.map((m, i) => (i === mode.replaceIndex ? assistantMsg : m)));
          if (mode.oldAssistantId) {
            const oldId = mode.oldAssistantId;
            setFeedback((prev) => {
              const next = { ...prev };
              delete next[oldId];
              return next;
            });
          }
        } else {
          setMessages((prev) => [...prev, assistantMsg]);
        }
      }

      // Auto-title a fresh conversation from its first question.
      if (mode.kind === "send" && mode.firstMessage) {
        const conv = convsRef.current.find((c) => c.id === convId);
        if (conv && (conv.title === DEFAULT_TITLE || conv.title === "Initial Conversation")) {
          const title = titleFromQuestion(q);
          setConvs((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
          try {
            await api.renameConversation(user, convId, title);
          } catch {
            // keep the local title; sync below will reconcile if the server rejected it
          }
        }
      }

      await syncConversations();
    } catch (err) {
      const message = errorMessage(err);
      if (activeConvRef.current === convId && mode.kind !== "regenerate") {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: `Couldn't generate an answer. ${message}`,
            isError: true,
            clientOnly: true,
          },
        ]);
      }
      toast({ title: "Request failed", description: message, variant: "error" });
    } finally {
      setSending(false);
      setSendingConvId(null);
      setThinkingSince(null);
    }
  };

  const handleSend = (textOverride?: string) => {
    const q = (textOverride ?? question).trim();
    if (!q || !activeConvId || sending) return;
    if (selectedDocIds.length === 0) {
      toast({
        title: "No documents in context",
        description: "Select at least one PDF, then ask your question.",
        variant: "error",
      });
      return;
    }
    const convId = activeConvId;
    const docIds = [...selectedDocIds];
    const firstMessage = messages.length === 0;

    if (textOverride === undefined) setQuestion("");
    if (view !== "chat") setView("chat");

    const tempUserId = `temp-user-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempUserId, role: "user", content: q, clientOnly: true }]);
    void runChat(convId, q, docIds, { kind: "send", tempUserId, firstMessage });
  };

  const handleRegenerate = (index: number) => {
    if (!activeConvId || sending) return;
    const target = messages[index];
    if (!target || target.role !== "assistant") return;
    let q = "";
    for (let i = index - 1; i >= 0; i--) {
      if (messages[i]?.role === "user") {
        q = messages[i].content;
        break;
      }
    }
    if (!q) return;
    if (selectedDocIds.length === 0) {
      toast({
        title: "No documents in context",
        description: "Select at least one PDF to regenerate this answer.",
        variant: "error",
      });
      return;
    }
    void runChat(activeConvId, q, [...selectedDocIds], {
      kind: "regenerate",
      replaceIndex: index,
      oldAssistantId: target.id,
    });
  };

  const handleRetry = (errorIndex: number) => {
    if (!activeConvId || sending) return;
    let q = "";
    for (let i = errorIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === "user") {
        q = messages[i].content;
        break;
      }
    }
    if (!q) return;
    if (selectedDocIds.length === 0) {
      toast({
        title: "No documents in context",
        description: "Select at least one PDF, then try again.",
        variant: "error",
      });
      return;
    }
    setMessages((prev) => prev.filter((_, i) => i !== errorIndex));
    void runChat(activeConvId, q, [...selectedDocIds], { kind: "retry" });
  };

  const handleCopy = (text: string) => {
    if (!navigator.clipboard) {
      toast({ title: "Couldn't copy", description: "Clipboard is unavailable in this browser.", variant: "error" });
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => toast({ title: "Copied to clipboard" }))
      .catch(() =>
        toast({ title: "Couldn't copy", description: "Your browser blocked clipboard access.", variant: "error" })
      );
  };

  const handleFeedback = async (messageId: string, rating: FeedbackRating) => {
    if (!activeConvId) return;
    const previous = feedback[messageId];
    const next: FeedbackRating | null = previous === rating ? null : rating;
    setFeedback((prev) => {
      const copy = { ...prev };
      if (next) copy[messageId] = next;
      else delete copy[messageId];
      return copy;
    });
    try {
      await api.setFeedback(user, activeConvId, messageId, next);
    } catch (err) {
      setFeedback((prev) => {
        const copy = { ...prev };
        if (previous) copy[messageId] = previous;
        else delete copy[messageId];
        return copy;
      });
      toast({ title: "Couldn't save feedback", description: errorMessage(err), variant: "error" });
    }
  };

  /* ------------------------------ deletions --------------------------- */
  const confirmDelete = async () => {
    if (!confirmState || confirmBusy) return;
    setConfirmBusy(true);
    try {
      if (confirmState.kind === "doc") {
        const doc = confirmState.doc;
        await api.deleteDocument(user, doc.id);
        const dRes = await api.listDocuments(user);
        setDocs(dRes.documents);
        setMaxPdfs(dRes.max_pdfs);
        setSelectedDocIds((prev) => prev.filter((id) => dRes.documents.some((d) => d.id === id)));
        setUploadError(null);
        if (previewDoc?.id === doc.id) setPreviewDoc(null);
        toast({ title: "Document deleted", description: doc.filename, variant: "success" });
      } else {
        const conv = confirmState.conv;
        await api.deleteConversation(user, conv.id);
        let convList = (await api.listConversations(user)).conversations;
        if (convList.length === 0) {
          const created = await api.createConversation(user, DEFAULT_TITLE);
          convList = [created.conversation];
        }
        setConvs(convList);
        setActiveConvId((prev) =>
          prev && convList.some((c) => c.id === prev) ? prev : convList[0].id
        );
        toast({ title: "Conversation deleted", description: conv.title, variant: "success" });
      }
    } catch (err) {
      toast({
        title: confirmState.kind === "doc" ? "Couldn't delete document" : "Couldn't delete conversation",
        description: errorMessage(err),
        variant: "error",
      });
    } finally {
      setConfirmBusy(false);
      setConfirmState(null);
    }
  };

  /* ------------------------------- derived ---------------------------- */
  const activeConversation = convs.find((c) => c.id === activeConvId) ?? null;
  const showThinking = sending && sendingConvId === activeConvId;

  const sidebarProps = {
    user,
    conversations: convs,
    activeConvId,
    onSelectConversation: selectConversation,
    onNewChat: handleNewChat,
    onRenameConversation: handleRenameConversation,
    onRequestDeleteConversation: (conv: ConversationItem) => setConfirmState({ kind: "conv", conv }),
    docs,
    maxPdfs,
    selectedDocIds,
    onToggleDoc: handleToggleDoc,
    onUploadDocs: (files: File[]) => void handleUploadDocs(files),
    uploading,
    uploadFileName,
    onRequestDeleteDoc: (doc: DocumentItem) => setConfirmState({ kind: "doc", doc }),
    onPreviewDoc: (doc: DocumentItem) => setPreviewDoc(doc),
    onOpenLibrary: () => {
      setView("library");
      setMobileNavOpen(false);
    },
    view,
    onOpenSettings: () => setSettingsOpen(true),
    onLogout,
    onOpenCommand: () => setCmdOpen(true),
  };

  const headerTitle =
    view === "library"
      ? "Document Library"
      : activeConversation?.title ?? (messagesLoading ? "Loading conversation…" : "New conversation");

  const headerSubtitle =
    view === "library"
      ? "Upload, preview and choose what the assistant can read"
      : activeConversation
        ? `${selectedDocIds.length} of ${docs.length} ${docs.length === 1 ? "document" : "documents"} in context`
        : "";

  return (
    <div className="flex h-full w-full overflow-hidden bg-bg text-ink">
      {/* ---------------- Desktop sidebar ---------------- */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            key="sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: SIDEBAR_WIDTH, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}
            className="hidden h-full shrink-0 overflow-hidden border-r border-line lg:block"
          >
            <div style={{ width: SIDEBAR_WIDTH }} className="h-full">
              <SidebarContent {...sidebarProps} onCollapse={toggleSidebar} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ---------------- Mobile navigation drawer ---------------- */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              key="nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden"
              aria-hidden="true"
            />
            <motion.aside
              key="nav-drawer"
              initial={{ x: reduce ? 0 : -(SIDEBAR_WIDTH + 24), opacity: reduce ? 0 : 1 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: reduce ? 0 : -(SIDEBAR_WIDTH + 24), opacity: reduce ? 0 : 1 }}
              transition={{ duration: reduce ? 0 : 0.3, ease: EASE }}
              className="fixed inset-y-0 left-0 z-50 w-[300px] max-w-[86vw] border-r border-line shadow-float lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
            >
              <SidebarContent {...sidebarProps} onCollapse={() => setMobileNavOpen(false)} isMobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ---------------- Main column ---------------- */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-bg/85 px-2.5 backdrop-blur-md sm:gap-3 sm:px-4">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink lg:hidden"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
          {!sidebarOpen && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Expand sidebar"
              data-tip="Expand sidebar"
              className="tip hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink lg:flex"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2.5" />
                <path d="M9 4v16" />
                <path d="M13.5 10l2 2-2 2" />
              </svg>
            </button>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium leading-tight text-ink">{headerTitle}</p>
            {headerSubtitle && (
              <p className="mt-0.5 hidden truncate text-[11.5px] leading-tight text-faint sm:block">
                {headerSubtitle}
              </p>
            )}
          </div>

          {/* Context chip → library */}
          <button
            type="button"
            onClick={() => setView(view === "library" ? "chat" : "library")}
            aria-label={view === "library" ? "Switch to chat" : "Open document library"}
            title={view === "library" ? "Back to chat" : "Manage documents in context"}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[12px] text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            {view === "library" ? (
              <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">{view === "library" ? "Chat" : "Library"}</span>
            <span className="h-3.5 w-px bg-line sm:hidden" aria-hidden="true" />
            <FileText className="h-3.5 w-3.5 text-faint sm:hidden" strokeWidth={1.75} />
            {view === "chat" && (
              <span className="tabular-nums font-medium text-ink">
                {selectedDocIds.length}/{docs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </header>

        {/* Chat view — kept mounted so drafts and scroll position survive view switches */}
        <div className={cx("flex min-h-0 flex-1 flex-col", view !== "chat" && "hidden")}>
          <ChatView
            user={user}
            activeConvId={activeConvId}
            messages={messages}
            messagesLoading={messagesLoading}
            docs={docs}
            selectedDocIds={selectedDocIds}
            onToggleDoc={handleToggleDoc}
            feedback={feedback}
            sending={sending}
            showThinking={showThinking}
            thinkingSince={thinkingSince}
            question={question}
            onQuestionChange={setQuestion}
            onSend={handleSend}
            onUploadDocs={(files) => void handleUploadDocs(files)}
            uploading={uploading}
            uploadFileName={uploadFileName}
            onOpenLibrary={() => setView("library")}
            answerDepth={answerDepth}
            onDepthChange={handleDepthChange}
            onCopy={handleCopy}
            onFeedback={(id, rating) => void handleFeedback(id, rating)}
            onRegenerate={handleRegenerate}
            onRetry={handleRetry}
          />
        </div>

        {/* Library view */}
        {view === "library" && (
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.24, ease: EASE }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <LibraryView
              docs={docs}
              maxPdfs={maxPdfs}
              selectedDocIds={selectedDocIds}
              onToggleDoc={handleToggleDoc}
              onSelectAll={handleSelectAllDocs}
              onClearSelection={handleClearSelection}
              onUploadDocs={(files) => void handleUploadDocs(files)}
              uploading={uploading}
              uploadFileName={uploadFileName}
              uploadError={uploadError}
              onDismissUploadError={() => setUploadError(null)}
              onRequestDeleteDoc={(doc) => setConfirmState({ kind: "doc", doc })}
              onPreviewDoc={(doc) => setPreviewDoc(doc)}
              onBackToChat={() => setView("chat")}
            />
          </motion.div>
        )}
      </main>

      {/* ---------------- Portals ---------------- */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        answerDepth={answerDepth}
        onDepthChange={handleDepthChange}
        onLogout={onLogout}
      />

      <CommandPalette
        key={cmdOpen ? "palette-open" : "palette-closed"}
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        conversations={convs}
        activeConvId={activeConvId}
        docs={docs}
        selectedDocIds={selectedDocIds}
        theme={theme}
        onNewChat={() => void handleNewChat()}
        onUpload={() => setView("library")}
        onOpenLibrary={() => setView("library")}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={toggleTheme}
        onSelectConversation={selectConversation}
        onToggleDoc={handleToggleDoc}
        onPreviewDoc={(doc) => setPreviewDoc(doc)}
      />

      <DocumentPreviewModal doc={previewDoc} user={user} onClose={() => setPreviewDoc(null)} />

      <ConfirmDialog
        open={!!confirmState}
        title={
          confirmState?.kind === "doc"
            ? "Delete this document?"
            : "Delete this conversation?"
        }
        description={
          confirmState?.kind === "doc"
            ? `“${confirmState.doc.filename}” and its indexed content will be permanently removed from your library.`
            : confirmState?.kind === "conv"
              ? `“${confirmState.conv.title}” and all of its messages will be permanently deleted.`
              : ""
        }
        confirmLabel={confirmState?.kind === "doc" ? "Delete document" : "Delete conversation"}
        loading={confirmBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
