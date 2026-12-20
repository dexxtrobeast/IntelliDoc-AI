"""Stateless FastAPI server for IntelliDoc AI (no database, no auth, max 5 PDFs per session)."""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from pydantic import BaseModel

from config import config
from document_processing.ingestion import ingest_pdf_bytes
from memory.conversation_manager import ConversationMemoryManager
from memory.summarizer import summarize_conversation
from retrieval.fast_rag import run_fast_rag
from retrieval.hybrid_search import HybridRetriever

MAX_PDFS_PER_SESSION = 5

app = FastAPI(title="IntelliDoc AI API", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_memory_mgr = ConversationMemoryManager(short_term_token_limit=config.short_term_token_limit)
_embeddings = (
    GoogleGenerativeAIEmbeddings(model=config.embedding_model)
    if config.google_api_key
    else None
)

# Ephemeral in-memory session store (cleared on server restart)
_sessions: dict[str, dict[str, Any]] = {}


def _get_session(session_id: Optional[str]) -> tuple[str, dict[str, Any]]:
    sid = (session_id or "default").strip() or "default"
    if sid not in _sessions:
        _sessions[sid] = {
            "documents": {},
            "chunks": [],
            "conversations": {},
            "messages": [],
            "summaries": {},
        }
    return sid, _sessions[sid]


class CreateConversationRequest(BaseModel):
    title: str = "New Conversation"


class ChatRequest(BaseModel):
    conversation_id: str
    question: str
    document_ids: list[str]
    effort: str = "Medium"


@app.get("/api/health")
def health():
    return {"status": "ok", "max_pdfs": MAX_PDFS_PER_SESSION}


@app.get("/api/documents")
def list_documents(x_session_id: Optional[str] = Header(default="default")):
    _, sess = _get_session(x_session_id)
    docs = list(sess["documents"].values())
    return {"documents": docs, "max_pdfs": MAX_PDFS_PER_SESSION}


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    x_session_id: Optional[str] = Header(default="default"),
):
    sid, sess = _get_session(x_session_id)
    if len(sess["documents"]) >= MAX_PDFS_PER_SESSION:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum of {MAX_PDFS_PER_SESSION} PDFs reached. Delete a PDF to upload another.",
        )

    pdf_bytes = await file.read()
    if not pdf_bytes.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Only valid PDF files are supported.")

    doc_hash = hashlib.sha256(pdf_bytes).hexdigest()
    for existing in sess["documents"].values():
        if existing["document_hash"] == doc_hash:
            raise HTTPException(
                status_code=400,
                detail=f"'{file.filename}' is already uploaded in this session.",
            )

    doc_id = str(uuid.uuid4())
    filename = file.filename or "document.pdf"
    ingest_res = ingest_pdf_bytes(
        pdf_bytes=pdf_bytes,
        user_id=sid,
        document_id=doc_id,
        filename=filename,
    )

    if _embeddings and ingest_res.chunks:
        texts = [c["content"] for c in ingest_res.chunks]
        embs = _embeddings.embed_documents(texts)
        for chunk, emb in zip(ingest_res.chunks, embs):
            chunk["embedding"] = emb

    record = {
        "id": doc_id,
        "user_id": sid,
        "filename": filename,
        "file_size": len(pdf_bytes),
        "page_count": ingest_res.page_count,
        "processing_status": "ready",
        "upload_date": datetime.now(timezone.utc).isoformat(),
        "document_hash": doc_hash,
    }
    sess["documents"][doc_id] = record
    sess["chunks"].extend(ingest_res.chunks)

    return {
        "document": record,
        "page_count": ingest_res.page_count,
        "chunk_count": len(ingest_res.chunks),
        "ocr_pages": ingest_res.ocr_pages,
        "warnings": ingest_res.warnings,
    }


@app.delete("/api/documents/{document_id}")
def delete_document(
    document_id: str,
    x_session_id: Optional[str] = Header(default="default"),
):
    _, sess = _get_session(x_session_id)
    if document_id not in sess["documents"]:
        raise HTTPException(status_code=404, detail="Document not found.")
    del sess["documents"][document_id]
    sess["chunks"] = [c for c in sess["chunks"] if c["document_id"] != document_id]
    return {"deleted": document_id}


@app.get("/api/conversations")
def list_conversations(x_session_id: Optional[str] = Header(default="default")):
    _, sess = _get_session(x_session_id)
    convs = sorted(
        sess["conversations"].values(), key=lambda c: c["updated_at"], reverse=True
    )
    return {"conversations": convs}


@app.post("/api/conversations")
def create_conversation(
    req: CreateConversationRequest,
    x_session_id: Optional[str] = Header(default="default"),
):
    _, sess = _get_session(x_session_id)
    now = datetime.now(timezone.utc).isoformat()
    conv = {
        "id": str(uuid.uuid4()),
        "title": req.title,
        "created_at": now,
        "updated_at": now,
    }
    sess["conversations"][conv["id"]] = conv
    return {"conversation": conv}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    x_session_id: Optional[str] = Header(default="default"),
):
    _, sess = _get_session(x_session_id)
    sess["conversations"].pop(conversation_id, None)
    sess["messages"] = [
        m for m in sess["messages"] if m["conversation_id"] != conversation_id
    ]
    sess["summaries"].pop(conversation_id, None)
    return {"deleted": conversation_id}


@app.get("/api/conversations/{conversation_id}/messages")
def get_messages(
    conversation_id: str,
    x_session_id: Optional[str] = Header(default="default"),
):
    _, sess = _get_session(x_session_id)
    msgs = [m for m in sess["messages"] if m["conversation_id"] == conversation_id]
    return {"messages": msgs}


@app.post("/api/chat")
def chat(
    req: ChatRequest,
    x_session_id: Optional[str] = Header(default="default"),
):
    sid, sess = _get_session(x_session_id)
    conv_msgs = [m for m in sess["messages"] if m["conversation_id"] == req.conversation_id]
    summary = sess["summaries"].get(req.conversation_id, "")
    mem_ctx = _memory_mgr.build_memory_context(req.question, conv_msgs, summary=summary)

    scoped_chunks = [
        c for c in sess["chunks"] if c["document_id"] in req.document_ids
    ]
    retriever = HybridRetriever(
        chunks=scoped_chunks,
        embed_fn=_embeddings.embed_query if _embeddings else None,
    )

    rag_res = run_fast_rag(
        question=req.question,
        retriever=retriever,
        user_id=sid,
        document_ids=req.document_ids,
        recent_turns=mem_ctx["recent_turns"],
        summary=mem_ctx["summary"],
        effort=req.effort,
    )

    now = datetime.now(timezone.utc).isoformat()
    sess["messages"].append(
        {
            "id": str(uuid.uuid4()),
            "conversation_id": req.conversation_id,
            "role": "user",
            "content": req.question,
            "timestamp": now,
        }
    )
    sess["messages"].append(
        {
            "id": str(uuid.uuid4()),
            "conversation_id": req.conversation_id,
            "role": "assistant",
            "content": rag_res["answer"],
            "timestamp": now,
            "answer_quality_metrics": rag_res["quality_metrics"],
        }
    )
    if req.conversation_id in sess["conversations"]:
        sess["conversations"][req.conversation_id]["updated_at"] = now

    if len(conv_msgs) + 2 >= config.summary_trigger_turns:
        new_summary = summarize_conversation(
            summary,
            conv_msgs[-6:]
            + [
                {"role": "user", "content": req.question},
                {"role": "assistant", "content": rag_res["answer"]},
            ],
        )
        sess["summaries"][req.conversation_id] = new_summary

    sources = [
        {
            "source": c.source,
            "page_number": c.page_number,
            "chunk_id": c.chunk_id,
            "extraction_method": c.extraction_method,
            "snippet": c.content[:220],
        }
        for c in rag_res["retrieved_chunks"]
    ]

    return {
        "answer": rag_res["answer"],
        "quality_metrics": rag_res["quality_metrics"],
        "latency_ms": rag_res["latency_ms"],
        "sources": sources,
        "external_sources": rag_res.get("external_sources", []),
    }
