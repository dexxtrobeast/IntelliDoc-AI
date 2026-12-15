"""Data repositories for documents, chunks, conversations, messages, and memories."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from database.client import get_supabase_client


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class InMemoryStore:
    """Thread/session-safe fallback store when Supabase is not configured."""

    def __init__(self) -> None:
        self.documents: dict[str, dict[str, Any]] = {}
        self.chunks: list[dict[str, Any]] = []
        self.conversations: dict[str, dict[str, Any]] = {}
        self.messages: list[dict[str, Any]] = []
        self.memories: dict[str, dict[str, Any]] = {}


class DataRepository:
    """Unified repository supporting Supabase (with RLS) and local fallback."""

    def __init__(self, access_token: Optional[str] = None) -> None:
        self._client = get_supabase_client(access_token)
        self._local = InMemoryStore()

    @property
    def is_remote(self) -> bool:
        return self._client is not None

    # --- Documents ---
    def list_documents(self, user_id: str) -> list[dict[str, Any]]:
        if self._client:
            res = (
                self._client.table("documents")
                .select("*")
                .eq("user_id", user_id)
                .order("upload_date", desc=True)
                .execute()
            )
            return res.data or []
        return [d for d in self._local.documents.values() if d["user_id"] == user_id]

    def get_document(self, user_id: str, document_id: str) -> Optional[dict[str, Any]]:
        if self._client:
            res = (
                self._client.table("documents")
                .select("*")
                .eq("user_id", user_id)
                .eq("id", document_id)
                .execute()
            )
            return res.data[0] if res.data else None
        doc = self._local.documents.get(document_id)
        return doc if doc and doc["user_id"] == user_id else None

    def find_document_by_hash(self, user_id: str, doc_hash: str) -> Optional[dict[str, Any]]:
        for doc in self.list_documents(user_id):
            if doc.get("document_hash") == doc_hash:
                return doc
        return None

    def create_document(self, record: dict[str, Any]) -> dict[str, Any]:
        if self._client:
            res = self._client.table("documents").insert(record).execute()
            return res.data[0]
        self._local.documents[record["id"]] = record
        return record

    def update_document_status(
        self, user_id: str, document_id: str, status: str, page_count: Optional[int] = None
    ) -> None:
        payload: dict[str, Any] = {"processing_status": status}
        if page_count is not None:
            payload["page_count"] = page_count
        if self._client:
            (
                self._client.table("documents")
                .update(payload)
                .eq("user_id", user_id)
                .eq("id", document_id)
                .execute()
            )
            return
        doc = self._local.documents.get(document_id)
        if doc and doc["user_id"] == user_id:
            doc.update(payload)

    def delete_document(self, user_id: str, document_id: str) -> None:
        if self._client:
            (
                self._client.table("documents")
                .delete()
                .eq("user_id", user_id)
                .eq("id", document_id)
                .execute()
            )
            return
        doc = self._local.documents.get(document_id)
        if doc and doc["user_id"] == user_id:
            del self._local.documents[document_id]
        self._local.chunks = [
            c
            for c in self._local.chunks
            if not (c["user_id"] == user_id and c["document_id"] == document_id)
        ]

    # --- Chunks ---
    def insert_chunks(self, chunks: list[dict[str, Any]]) -> None:
        if not chunks:
            return
        if self._client:
            self._client.table("document_chunks").insert(chunks).execute()
            return
        self._local.chunks.extend(chunks)

    def get_user_chunks(
        self, user_id: str, document_ids: Optional[list[str]] = None
    ) -> list[dict[str, Any]]:
        if self._client:
            q = self._client.table("document_chunks").select("*").eq("user_id", user_id)
            if document_ids:
                q = q.in_("document_id", document_ids)
            return q.execute().data or []
        return [
            c
            for c in self._local.chunks
            if c["user_id"] == user_id
            and (not document_ids or c["document_id"] in document_ids)
        ]

    # --- Conversations & Messages ---
    def list_conversations(self, user_id: str) -> list[dict[str, Any]]:
        if self._client:
            res = (
                self._client.table("conversations")
                .select("*")
                .eq("user_id", user_id)
                .order("updated_at", desc=True)
                .execute()
            )
            return res.data or []
        convs = [c for c in self._local.conversations.values() if c["user_id"] == user_id]
        return sorted(convs, key=lambda c: c["updated_at"], reverse=True)

    def create_conversation(self, user_id: str, title: str = "New Conversation") -> dict[str, Any]:
        conv = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "title": title,
            "created_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        if self._client:
            return self._client.table("conversations").insert(conv).execute().data[0]
        self._local.conversations[conv["id"]] = conv
        return conv

    def delete_conversation(self, user_id: str, conversation_id: str) -> None:
        if self._client:
            (
                self._client.table("conversations")
                .delete()
                .eq("user_id", user_id)
                .eq("id", conversation_id)
                .execute()
            )
            return
        conv = self._local.conversations.get(conversation_id)
        if conv and conv["user_id"] == user_id:
            del self._local.conversations[conversation_id]
        self._local.messages = [
            m
            for m in self._local.messages
            if not (m["user_id"] == user_id and m["conversation_id"] == conversation_id)
        ]
        self._local.memories.pop(conversation_id, None)

    def add_message(
        self, user_id: str, conversation_id: str, role: str, content: str
    ) -> dict[str, Any]:
        msg = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "timestamp": _now_iso(),
        }
        if self._client:
            res = self._client.table("messages").insert(msg).execute()
            self._client.table("conversations").update({"updated_at": _now_iso()}).eq(
                "id", conversation_id
            ).eq("user_id", user_id).execute()
            return res.data[0]
        self._local.messages.append(msg)
        if conversation_id in self._local.conversations:
            self._local.conversations[conversation_id]["updated_at"] = _now_iso()
        return msg

    def get_messages(self, user_id: str, conversation_id: str) -> list[dict[str, Any]]:
        if self._client:
            res = (
                self._client.table("messages")
                .select("*")
                .eq("user_id", user_id)
                .eq("conversation_id", conversation_id)
                .order("timestamp", desc=False)
                .execute()
            )
            return res.data or []
        return [
            m
            for m in self._local.messages
            if m["user_id"] == user_id and m["conversation_id"] == conversation_id
        ]

    # --- Conversation Memories ---
    def get_memory_summary(self, user_id: str, conversation_id: str) -> str:
        if self._client:
            res = (
                self._client.table("conversation_memories")
                .select("summary")
                .eq("user_id", user_id)
                .eq("conversation_id", conversation_id)
                .execute()
            )
            return res.data[0]["summary"] if res.data else ""
        mem = self._local.memories.get(conversation_id)
        return mem["summary"] if mem and mem["user_id"] == user_id else ""

    def upsert_memory_summary(
        self, user_id: str, conversation_id: str, summary: str
    ) -> None:
        if self._client:
            self._client.table("conversation_memories").upsert(
                {
                    "user_id": user_id,
                    "conversation_id": conversation_id,
                    "summary": summary,
                    "updated_at": _now_iso(),
                },
                on_conflict="conversation_id",
            ).execute()
            return
        self._local.memories[conversation_id] = {
            "user_id": user_id,
            "conversation_id": conversation_id,
            "summary": summary,
            "updated_at": _now_iso(),
        }
