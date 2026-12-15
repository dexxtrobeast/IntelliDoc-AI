"""Data repositories for documents, chunks, conversations, messages, and memories."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from database.client import get_supabase_client

DEFAULT_LOCAL_DB = Path("data/intellidoc_local.db")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class DataRepository:
    """Unified repository supporting Supabase (with RLS) and persistent SQLite fallback."""

    def __init__(
        self,
        access_token: Optional[str] = None,
        local_db_path: Path = DEFAULT_LOCAL_DB,
    ) -> None:
        self._client = get_supabase_client(access_token)
        self._db_path = local_db_path
        if not self._client:
            self._init_local_db()

    def _init_local_db(self) -> None:
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self._db_path) as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    storage_path TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    page_count INTEGER DEFAULT 0,
                    upload_date TEXT NOT NULL,
                    processing_status TEXT NOT NULL,
                    document_hash TEXT NOT NULL,
                    extraction_metadata TEXT DEFAULT '{}',
                    UNIQUE(user_id, document_hash)
                );
                CREATE TABLE IF NOT EXISTS document_chunks (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    document_id TEXT NOT NULL,
                    chunk_id TEXT NOT NULL,
                    content TEXT NOT NULL,
                    embedding TEXT,
                    page_number INTEGER NOT NULL,
                    extraction_method TEXT NOT NULL,
                    metadata TEXT DEFAULT '{}'
                );
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    answer_quality_metrics TEXT DEFAULT '{}'
                );
                CREATE TABLE IF NOT EXISTS conversation_memories (
                    conversation_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS message_feedback (
                    message_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    conversation_id TEXT NOT NULL,
                    rating TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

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
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM documents WHERE user_id = ? ORDER BY upload_date DESC",
                (user_id,),
            ).fetchall()
            return [dict(r) for r in rows]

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
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT * FROM documents WHERE user_id = ? AND id = ?",
                (user_id, document_id),
            ).fetchone()
            return dict(row) if row else None

    def find_document_by_hash(self, user_id: str, doc_hash: str) -> Optional[dict[str, Any]]:
        for doc in self.list_documents(user_id):
            if doc.get("document_hash") == doc_hash:
                return doc
        return None

    def create_document(self, record: dict[str, Any]) -> dict[str, Any]:
        record.setdefault("upload_date", _now_iso())
        if self._client:
            res = self._client.table("documents").insert(record).execute()
            return res.data[0]
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """
                INSERT INTO documents (id, user_id, filename, storage_path, file_size, page_count, upload_date, processing_status, document_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["user_id"],
                    record["filename"],
                    record["storage_path"],
                    record["file_size"],
                    record.get("page_count", 0),
                    record["upload_date"],
                    record["processing_status"],
                    record["document_hash"],
                ),
            )
            conn.commit()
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
        with sqlite3.connect(self._db_path) as conn:
            if page_count is not None:
                conn.execute(
                    "UPDATE documents SET processing_status = ?, page_count = ? WHERE user_id = ? AND id = ?",
                    (status, page_count, user_id, document_id),
                )
            else:
                conn.execute(
                    "UPDATE documents SET processing_status = ? WHERE user_id = ? AND id = ?",
                    (status, user_id, document_id),
                )
            conn.commit()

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
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                "DELETE FROM document_chunks WHERE user_id = ? AND document_id = ?",
                (user_id, document_id),
            )
            conn.execute(
                "DELETE FROM documents WHERE user_id = ? AND id = ?",
                (user_id, document_id),
            )
            conn.commit()

    # --- Chunks ---
    def insert_chunks(self, chunks: list[dict[str, Any]]) -> None:
        if not chunks:
            return
        if self._client:
            self._client.table("document_chunks").insert(chunks).execute()
            return
        with sqlite3.connect(self._db_path) as conn:
            for c in chunks:
                conn.execute(
                    """
                    INSERT INTO document_chunks (id, user_id, document_id, chunk_id, content, embedding, page_number, extraction_method, metadata)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        c["user_id"],
                        c["document_id"],
                        c["chunk_id"],
                        c["content"],
                        json.dumps(c.get("embedding")) if c.get("embedding") else None,
                        c.get("page_number", 1),
                        c.get("extraction_method", "native"),
                        json.dumps(c.get("metadata", {})),
                    ),
                )
            conn.commit()

    def get_user_chunks(
        self, user_id: str, document_ids: Optional[list[str]] = None
    ) -> list[dict[str, Any]]:
        if self._client:
            q = self._client.table("document_chunks").select("*").eq("user_id", user_id)
            if document_ids:
                q = q.in_("document_id", document_ids)
            return q.execute().data or []
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM document_chunks WHERE user_id = ?", (user_id,)
            ).fetchall()
            out: list[dict[str, Any]] = []
            for r in rows:
                d = dict(r)
                if document_ids and d["document_id"] not in document_ids:
                    continue
                d["metadata"] = json.loads(d["metadata"] or "{}")
                d["source"] = d["metadata"].get("source", "unknown")
                if d.get("embedding"):
                    d["embedding"] = json.loads(d["embedding"])
                out.append(d)
            return out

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
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC",
                (user_id,),
            ).fetchall()
            return [dict(r) for r in rows]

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
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                "INSERT INTO conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (conv["id"], conv["user_id"], conv["title"], conv["created_at"], conv["updated_at"]),
            )
            conn.commit()
        return conv

    def update_conversation_title(
        self, user_id: str, conversation_id: str, title: str
    ) -> Optional[dict[str, Any]]:
        if self._client:
            res = (
                self._client.table("conversations")
                .update({"title": title, "updated_at": _now_iso()})
                .eq("user_id", user_id)
                .eq("id", conversation_id)
                .execute()
            )
            return res.data[0] if res.data else None
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            conn.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE user_id = ? AND id = ?",
                (title, _now_iso(), user_id, conversation_id),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM conversations WHERE user_id = ? AND id = ?",
                (user_id, conversation_id),
            ).fetchone()
            return dict(row) if row else None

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
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                "DELETE FROM messages WHERE user_id = ? AND conversation_id = ?",
                (user_id, conversation_id),
            )
            conn.execute(
                "DELETE FROM conversation_memories WHERE user_id = ? AND conversation_id = ?",
                (user_id, conversation_id),
            )
            conn.execute(
                "DELETE FROM message_feedback WHERE user_id = ? AND conversation_id = ?",
                (user_id, conversation_id),
            )
            conn.execute(
                "DELETE FROM conversations WHERE user_id = ? AND id = ?",
                (user_id, conversation_id),
            )
            conn.commit()

    def add_message(
        self,
        user_id: str,
        conversation_id: str,
        role: str,
        content: str,
        answer_quality_metrics: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        msg = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "timestamp": _now_iso(),
            "answer_quality_metrics": answer_quality_metrics or {},
        }
        if self._client:
            res = self._client.table("messages").insert(msg).execute()
            self._client.table("conversations").update({"updated_at": _now_iso()}).eq(
                "id", conversation_id
            ).eq("user_id", user_id).execute()
            return res.data[0]
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """
                INSERT INTO messages (id, user_id, conversation_id, role, content, timestamp, answer_quality_metrics)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg["id"],
                    msg["user_id"],
                    msg["conversation_id"],
                    msg["role"],
                    msg["content"],
                    msg["timestamp"],
                    json.dumps(msg["answer_quality_metrics"]),
                ),
            )
            conn.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ? AND user_id = ?",
                (_now_iso(), conversation_id, user_id),
            )
            conn.commit()
        return msg

    def delete_message(self, user_id: str, message_id: str) -> None:
        """Remove a single message and any feedback attached to it."""
        if self._client:
            self._client.table("messages").delete().eq("user_id", user_id).eq(
                "id", message_id
            ).execute()
            return
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                "DELETE FROM messages WHERE user_id = ? AND id = ?", (user_id, message_id)
            )
            conn.execute(
                "DELETE FROM message_feedback WHERE user_id = ? AND message_id = ?",
                (user_id, message_id),
            )
            conn.commit()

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
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM messages WHERE user_id = ? AND conversation_id = ? ORDER BY timestamp ASC",
                (user_id, conversation_id),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["answer_quality_metrics"] = json.loads(d.get("answer_quality_metrics") or "{}")
                out.append(d)
            return out

    # --- Message Feedback ---
    def set_message_feedback(
        self,
        user_id: str,
        conversation_id: str,
        message_id: str,
        rating: Optional[str],
    ) -> Optional[str]:
        """Store or clear a thumbs rating for an assistant message."""
        if self._client:
            q = (
                self._client.table("message_feedback")
                .delete()
                .eq("user_id", user_id)
                .eq("message_id", message_id)
            )
            if not rating:
                q.execute()
                return None
            self._client.table("message_feedback").upsert(
                {
                    "message_id": message_id,
                    "user_id": user_id,
                    "conversation_id": conversation_id,
                    "rating": rating,
                    "updated_at": _now_iso(),
                },
                on_conflict="message_id",
            ).execute()
            return rating
        with sqlite3.connect(self._db_path) as conn:
            if not rating:
                conn.execute(
                    "DELETE FROM message_feedback WHERE user_id = ? AND message_id = ?",
                    (user_id, message_id),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO message_feedback (message_id, user_id, conversation_id, rating, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(message_id) DO UPDATE SET rating = excluded.rating, updated_at = excluded.updated_at
                    """,
                    (message_id, user_id, conversation_id, rating, _now_iso()),
                )
            conn.commit()
        return rating

    def get_feedback(self, user_id: str, conversation_id: str) -> dict[str, str]:
        if self._client:
            res = (
                self._client.table("message_feedback")
                .select("message_id, rating")
                .eq("user_id", user_id)
                .eq("conversation_id", conversation_id)
                .execute()
            )
            return {row["message_id"]: row["rating"] for row in (res.data or [])}
        with sqlite3.connect(self._db_path) as conn:
            rows = conn.execute(
                "SELECT message_id, rating FROM message_feedback WHERE user_id = ? AND conversation_id = ?",
                (user_id, conversation_id),
            ).fetchall()
            return {r[0]: r[1] for r in rows}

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
        with sqlite3.connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT summary FROM conversation_memories WHERE user_id = ? AND conversation_id = ?",
                (user_id, conversation_id),
            ).fetchone()
            return row[0] if row else ""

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
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """
                INSERT INTO conversation_memories (conversation_id, user_id, summary, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(conversation_id) DO UPDATE SET summary = excluded.summary, updated_at = excluded.updated_at
                """,
                (conversation_id, user_id, summary, _now_iso()),
            )
            conn.commit()
