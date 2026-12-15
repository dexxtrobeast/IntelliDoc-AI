export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export interface AuthUser {
  user_id: string;
  email: string;
  full_name: string;
  access_token: string;
}

export interface DocumentItem {
  id: string;
  user_id: string;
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

export type FeedbackRating = "up" | "down";

export interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  answer_quality_metrics?: QualityMetrics;
  latency_ms?: Record<string, number>;
  sources?: SourceSnippet[];
  timestamp?: string;
  /** Client-only flags (not persisted). */
  clientOnly?: boolean;
  isError?: boolean;
}

export interface ChatResponse {
  answer: string;
  quality_metrics: QualityMetrics;
  latency_ms: Record<string, number>;
  sources: SourceSnippet[];
  user_message_id: string | null;
  assistant_message_id: string;
}

function authHeaders(user: AuthUser): HeadersInit {
  return {
    "x-user-id": user.user_id,
    "x-access-token": user.access_token || "",
  };
}

async function errorDetail(res: Response): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return (
    (typeof data.detail === "string" && data.detail) ||
    (typeof data.message === "string" && data.message) ||
    `Request failed (${res.status})`
  );
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(await errorDetail(res));
  }
  return (await res.json().catch(() => ({}))) as T;
}

export const api = {
  login: async (email: string, password: string): Promise<AuthUser> =>
    handleJson(
      await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
    ),

  signup: async (
    full_name: string,
    email: string,
    password: string,
    confirm_password: string
  ): Promise<AuthUser> =>
    handleJson(
      await fetch(`${API_BASE}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name, email, password, confirm_password }),
      })
    ),

  resetPassword: async (email: string): Promise<{ message: string }> =>
    handleJson(
      await fetch(`${API_BASE}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
    ),

  listDocuments: async (user: AuthUser): Promise<{ documents: DocumentItem[]; max_pdfs: number }> =>
    handleJson(await fetch(`${API_BASE}/api/documents`, { headers: authHeaders(user) })),

  uploadDocument: async (user: AuthUser, file: File) => {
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
        headers: authHeaders(user),
        body: form,
      })
    );
  },

  /** Fetch the stored original PDF for in-app preview (authenticated). */
  getDocumentFile: async (user: AuthUser, documentId: string): Promise<Blob> => {
    const res = await fetch(`${API_BASE}/api/documents/${documentId}/file`, {
      headers: authHeaders(user),
    });
    if (!res.ok) {
      throw new Error(await errorDetail(res));
    }
    return res.blob();
  },

  deleteDocument: async (user: AuthUser, documentId: string) =>
    handleJson(
      await fetch(`${API_BASE}/api/documents/${documentId}`, {
        method: "DELETE",
        headers: authHeaders(user),
      })
    ),

  listConversations: async (user: AuthUser): Promise<{ conversations: ConversationItem[] }> =>
    handleJson(await fetch(`${API_BASE}/api/conversations`, { headers: authHeaders(user) })),

  createConversation: async (
    user: AuthUser,
    title = "New Conversation"
  ): Promise<{ conversation: ConversationItem }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations`, {
        method: "POST",
        headers: { ...authHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      })
    ),

  renameConversation: async (
    user: AuthUser,
    conversationId: string,
    title: string
  ): Promise<{ conversation: ConversationItem }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { ...authHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      })
    ),

  deleteConversation: async (user: AuthUser, conversationId: string) =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}`, {
        method: "DELETE",
        headers: authHeaders(user),
      })
    ),

  getMessages: async (user: AuthUser, conversationId: string): Promise<{ messages: ChatMessage[] }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}/messages`, {
        headers: authHeaders(user),
      })
    ),

  getFeedback: async (
    user: AuthUser,
    conversationId: string
  ): Promise<{ feedback: Record<string, FeedbackRating> }> =>
    handleJson(
      await fetch(`${API_BASE}/api/conversations/${conversationId}/feedback`, {
        headers: authHeaders(user),
      })
    ),

  setFeedback: async (
    user: AuthUser,
    conversationId: string,
    messageId: string,
    rating: FeedbackRating | null
  ): Promise<{ message_id: string; rating: FeedbackRating | null }> =>
    handleJson(
      await fetch(
        `${API_BASE}/api/conversations/${conversationId}/messages/${messageId}/feedback`,
        {
          method: "POST",
          headers: { ...authHeaders(user), "Content-Type": "application/json" },
          body: JSON.stringify({ rating }),
        }
      )
    ),

  chat: async (
    user: AuthUser,
    payload: {
      conversation_id: string;
      question: string;
      document_ids: string[];
      answer_depth: string;
      regenerate?: boolean;
    }
  ) => handleJson<ChatResponse>(
    await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: { ...authHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  ),
};
