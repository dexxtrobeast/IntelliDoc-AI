"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Command,
  Copy,
  FileText,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  api,
  type AuthUser,
  type ChatMessage,
  type ConversationItem,
  type DocumentItem,
} from "@/lib/api";
import { QualityMeter } from "@/components/QualityMeter";
import { PipelinePanel } from "@/components/PipelinePanel";

export function Workspace({
  user,
  onLogout,
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [maxPdfs, setMaxPdfs] = useState(10);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [docSearch, setDocSearch] = useState("");
  const [docView, setDocView] = useState<"list" | "grid">("list");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [convs, setConvs] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [answerDepth, setAnswerDepth] = useState<"Balanced" | "Concise" | "Detailed">("Balanced");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const [cmdOpen, setCmdOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const refreshData = useCallback(async () => {
    const [dRes, cRes] = await Promise.all([api.listDocuments(user), api.listConversations(user)]);
    setDocs(dRes.documents);
    setMaxPdfs(dRes.max_pdfs);
    setSelectedDocIds((prev) =>
      prev.length > 0 ? prev.filter((id) => dRes.documents.some((d) => d.id === id)) : dRes.documents.map((d) => d.id)
    );
    let convList = cRes.conversations;
    if (convList.length === 0) {
      const created = await api.createConversation(user, "Initial Conversation");
      convList = [created.conversation];
    }
    setConvs(convList);
    setActiveConvId((prev) => (prev && convList.some((c) => c.id === prev) ? prev : convList[0].id));
  }, [user]);

  useEffect(() => {
    refreshData().catch(() => {});
  }, [refreshData]);

  useEffect(() => {
    if (!activeConvId) return;
    api
      .getMessages(user, activeConvId)
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [user, activeConvId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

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

  const filteredDocs = useMemo(
    () => docs.filter((d) => d.filename.toLowerCase().includes(docSearch.toLowerCase())),
    [docs, docSearch]
  );

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      await api.uploadDocument(user, file);
      await refreshData();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    await api.deleteDocument(user, id);
    await refreshData();
  };

  const handleNewChat = async () => {
    const res = await api.createConversation(user, "New Conversation");
    setConvs((prev) => [res.conversation, ...prev]);
    setActiveConvId(res.conversation.id);
    setMessages([]);
  };

  const handleDeleteConv = async (id: string) => {
    await api.deleteConversation(user, id);
    await refreshData();
  };

  const handleSend = async (textOverride?: string) => {
    const q = (textOverride ?? question).trim();
    if (!q || !activeConvId || selectedDocIds.length === 0 || sending) return;

    if (!textOverride) setQuestion("");
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setSending(true);
    try {
      const res = await api.chat(user, {
        conversation_id: activeConvId,
        question: q,
        document_ids: selectedDocIds,
        answer_depth: answerDepth,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          answer_quality_metrics: res.quality_metrics,
          latency_ms: res.latency_ms,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Request failed"}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const copyText = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#070b0a] text-zinc-100">
      {/* Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 320, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="flex h-full shrink-0 flex-col border-r border-zinc-800/80 bg-[#0b1110] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3.5">
              <div className="flex items-center gap-2 font-bold text-white">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <span>IntelliDoc AI</span>
              </div>
              <button
                onClick={() => setCmdOpen(true)}
                className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-400 hover:text-white"
                title="Command Palette"
              >
                <Command className="h-3 w-3" /> K
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
              {/* Conversations */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Conversations
                  </span>
                  <button
                    onClick={handleNewChat}
                    className="flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3 w-3" /> New
                  </button>
                </div>
                <div className="space-y-1">
                  {convs.map((c) => (
                    <div
                      key={c.id}
                      className={`group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                        c.id === activeConvId
                          ? "bg-zinc-800/90 text-white"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                      }`}
                      onClick={() => setActiveConvId(c.id)}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{c.title}</span>
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteConv(c.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-rose-400"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Document Library */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Library ({docs.length}/{maxPdfs})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setDocView("list")}
                      className={`p-1 rounded ${docView === "list" ? "bg-zinc-800 text-white" : "text-zinc-500"}`}
                      aria-label="List view"
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setDocView("grid")}
                      className={`p-1 rounded ${docView === "grid" ? "bg-zinc-800 text-white" : "text-zinc-500"}`}
                      aria-label="Grid view"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, (docs.length / Math.max(1, maxPdfs)) * 100)}%` }}
                  />
                </div>

                {/* Drag & Drop Upload */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleUpload(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-3 text-center hover:border-emerald-500/60 transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => handleUpload(e.target.files?.[0])}
                  />
                  <Upload className="mx-auto h-4 w-4 text-emerald-400 mb-1" />
                  <p className="text-[11px] text-zinc-300">
                    {uploading ? "Processing PDF & OCR..." : "Drop PDF or click to upload"}
                  </p>
                </div>

                {uploadError && (
                  <p className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-2 text-[11px] text-rose-300">
                    {uploadError}
                  </p>
                )}

                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Filter documents..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/70 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className={docView === "grid" ? "grid grid-cols-2 gap-2" : "space-y-1.5"}>
                  {filteredDocs.map((doc) => {
                    const checked = selectedDocIds.includes(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className={`group rounded-xl border p-2 text-xs transition-all ${
                          checked
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-zinc-800/80 bg-zinc-900/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <label className="flex items-start gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedDocIds((prev) =>
                                  checked ? prev.filter((i) => i !== doc.id) : [...prev, doc.id]
                                )
                              }
                              className="mt-0.5 accent-emerald-500"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-zinc-200">{doc.filename}</p>
                              <p className="text-[10px] text-zinc-500">
                                {doc.page_count}p · {doc.processing_status}
                              </p>
                            </div>
                          </label>
                          <button
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-rose-400"
                            aria-label="Delete document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Footer: User & Depth */}
            <div className="border-t border-zinc-800/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Depth</span>
                <select
                  value={answerDepth}
                  onChange={(e) => setAnswerDepth(e.target.value as typeof answerDepth)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                >
                  <option value="Balanced">Balanced</option>
                  <option value="Concise">Concise</option>
                  <option value="Detailed">Detailed</option>
                </select>
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="truncate text-xs">
                  <p className="font-medium text-zinc-200 truncate">{user.full_name}</p>
                  <p className="text-[10px] text-zinc-500 truncate">{user.email}</p>
                </div>
                <button
                  onClick={onLogout}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  title="Sign Out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3 bg-[#070b0a]/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-white">Document Intelligence Workspace</h2>
              <p className="text-[11px] text-zinc-400">
                {selectedDocIds.length} of {docs.length} PDFs active in context
              </p>
            </div>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-8 text-center space-y-4"
              >
                <FileText className="mx-auto h-8 w-8 text-emerald-400" />
                <h3 className="text-lg font-semibold text-white">Ask anything about your PDFs</h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Select documents in the sidebar and ask a question. Answers include inline
                  citations and an evidence-based quality score.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {[
                    "Summarize the key findings",
                    "What are the main limitations?",
                    "Compare the methods discussed",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSend(prompt)}
                      disabled={selectedDocIds.length === 0}
                      className="rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs text-zinc-300 hover:border-emerald-500/50 hover:text-white disabled:opacity-40"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {messages.map((m, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-2xl border p-4 sm:p-5 ${
                  m.role === "user"
                    ? "border-zinc-800 bg-zinc-900/60 ml-8 sm:ml-16"
                    : "border-zinc-800/80 border-l-2 border-l-emerald-500 bg-zinc-950/80 mr-4 sm:mr-10"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    {m.role === "user" ? user.full_name : "IntelliDoc AI"}
                  </span>
                  {m.role === "assistant" && (
                    <button
                      onClick={() => copyText(m.content, idx)}
                      className="text-zinc-500 hover:text-zinc-200"
                      title="Copy response"
                    >
                      {copiedIdx === idx ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                  {m.content}
                </div>
                {m.role === "assistant" && (
                  <>
                    <QualityMeter metrics={m.answer_quality_metrics} />
                    <PipelinePanel latency={m.latency_ms} sources={m.sources} />
                  </>
                )}
              </motion.div>
            ))}

            {sending && (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/80 p-4 text-xs text-zinc-400 animate-pulse">
                Retrieving evidence, reranking chunks, and generating grounded answer...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Floating Composer */}
        <div className="border-t border-zinc-800/80 bg-[#070b0a]/90 p-4">
          <div className="mx-auto max-w-3xl flex items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-2.5 focus-within:border-emerald-500/60 transition-colors">
            <textarea
              rows={1}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                selectedDocIds.length === 0
                  ? "Upload & select a PDF in the sidebar first..."
                  : "Ask a question about your selected PDFs... (Enter to send)"
              }
              disabled={selectedDocIds.length === 0 || sending}
              className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none"
            />
            <button
              onClick={() => handleSend()}
              disabled={selectedDocIds.length === 0 || !question.trim() || sending}
              className="rounded-xl bg-emerald-500 p-2.5 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors"
              aria-label="Send question"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      {/* Command Palette (Ctrl/Cmd + K) */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 p-4 backdrop-blur-sm"
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <span className="text-xs font-semibold text-zinc-300">Command Palette</span>
                <button onClick={() => setCmdOpen(false)} className="text-zinc-500 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1 text-xs">
                <button
                  onClick={() => {
                    handleNewChat();
                    setCmdOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-zinc-200 hover:bg-zinc-900"
                >
                  <Plus className="h-4 w-4 text-emerald-400" /> New Conversation
                </button>
                <button
                  onClick={() => {
                    fileInputRef.current?.click();
                    setCmdOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-zinc-200 hover:bg-zinc-900"
                >
                  <Upload className="h-4 w-4 text-emerald-400" /> Upload PDF
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
