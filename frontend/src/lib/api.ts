export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export type FeedbackRating = "up" | "down";

export interface AuthUser {
  user_id: string;
  email: string;
  full_name: string;
  access_token: string;
}

export interface DocumentItem {
  id: string;
  filename: string;
  file_size: number;
  page_count: number;
  processing_status: "uploading" | "processing" | "ready" | "failed";
  upload_date: string;
}

export interface ConversationItem {
  id: string;
  title: string;
  updated_at: string;
}

export interface QualityMetrics {
  evidence_confidence: number;
  question_relevance: number;
  citation_coverage: number;
  overall_quality: number;
  warning?: string;
}

export interface SourceSnippet {
  source: string;
  page_number: number;
  chunk_id: string;
  extraction_method: string;
  snippet: string;
}

export interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  isError?: boolean;
  answer_quality_metrics?: QualityMetrics;
  latency_ms?: Record<string, number>;
  sources?: SourceSnippet[];
}

function sessionHeaders(sessionId: string): HeadersInit {
  return {
    "x-session-id": sessionId,
  };
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  listDocuments: async (sessionId: string): Promise<{ documents: DocumentItem[]; max_pdfs: number }> =>
    handleJson(await fetch(`${API_BASE}/api/documents`, { headers: sessionHeaders(sessionId) })),

  uploadDocument: async (sessionId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return handleJson<{
      document: DocumentItem;
      page_count: number;
      chunk_count: number;
      ocr_pages: number;
      warnings: string[];
    }>(
      await fetch(`${API_BASE}/api/documents/upload`, {
        method: "POST",
        headers: sessionHeaders(sessionId),
        body: form,
      })
    );
  },

  deleteDocument: async (sessionId: string, documentId: string) =>
    handleJson(
      await fetch(`${API_BASE}/api/documents/${documentId}`, {
        method: "DELETE",
        headers: sessionHeaders(sessionId),
      })
    ),

  getDocumentFile: async (_user: AuthUser, _documentId: string): Promise<Blob> => {
    throw new Error("Document preview is not available in stateless mode.");
  },

  listConversations: async (sessionId: string): Promise<{ conversations: ConversationItem[] }> =>
    handleJson(await fetch(`${API_BASE}/api/conversations`, { headers: sessionHeaders(sessionId) })),

  createConversation: async (
    sessionId: string,
    title = "New Conversation"
  ): Promise<{ conversation: ConversationItem }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations`, {
        method: "POST",
        headers: { ...sessionHeaders(sessionId), "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      })
    ),

  deleteConversation: async (sessionId: string, conversationId: string) =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}`, {
        method: "DELETE",
        headers: sessionHeaders(sessionId),
      })
    ),

  getMessages: async (sessionId: string, conversationId: string): Promise<{ messages: ChatMessage[] }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}/messages`, {
        headers: sessionHeaders(sessionId),
      })
    ),

  chat: async (
    sessionId: string,
    payload: {
      conversation_id: string;
      question: string;
      document_ids: string[];
      effort: "Low" | "Medium" | "High";
    }
  ) =>
    handleJson<{
      answer: string;
      quality_metrics: QualityMetrics;
      latency_ms: Record<string, number>;
      sources: SourceSnippet[];
    }>(
      await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { ...sessionHeaders(sessionId), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    ),
};
