"""FastAPI server exposing IntelliDoc AI's Python RAG, Auth, Library, and Memory services."""

from __future__ import annotations

from typing import Optional

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from pydantic import BaseModel

from auth.authentication import AuthService
from config import config
from database.repositories import DataRepository
from library.document_manager import (
    CapacityExceededError,
    DocumentManager,
    DuplicateDocumentError,
)
from library.storage_manager import StorageManager
from memory.conversation_manager import ConversationMemoryManager
from memory.summarizer import summarize_conversation
from retrieval.fast_rag import run_fast_rag
from retrieval.hybrid_search import HybridRetriever

app = FastAPI(title="IntelliDoc AI API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_auth_service = AuthService()
_memory_mgr = ConversationMemoryManager(short_term_token_limit=config.short_term_token_limit)
_embeddings = (
    GoogleGenerativeAIEmbeddings(model=config.embedding_model)
    if config.google_api_key
    else None
)


def _require_user(x_user_id: Optional[str]) -> str:
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return x_user_id


class SignupRequest(BaseModel):
    full_name: str
    email: str
    password: str
    confirm_password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ResetRequest(BaseModel):
    email: str


class CreateConversationRequest(BaseModel):
    title: str = "New Conversation"


class ChatRequest(BaseModel):
    conversation_id: str
    question: str
    document_ids: list[str]
    answer_depth: str = "Balanced"


@app.get("/api/health")
def health():
    return {"status": "ok", "max_pdfs_per_user": config.max_pdfs_per_user}


@app.post("/api/auth/signup")
def signup(req: SignupRequest):
    res = _auth_service.signup(req.full_name, req.email, req.password, req.confirm_password)
    if not res.success:
        raise HTTPException(status_code=400, detail=res.error)
    return {
        "user_id": res.user_id,
        "email": res.email,
        "full_name": res.full_name,
        "access_token": res.access_token,
    }


@app.post("/api/auth/login")
def login(req: LoginRequest):
    res = _auth_service.login(req.email, req.password)
    if not res.success:
        raise HTTPException(status_code=401, detail=res.error)
    return {
        "user_id": res.user_id,
        "email": res.email,
        "full_name": res.full_name,
        "access_token": res.access_token,
    }


@app.post("/api/auth/reset-password")
def reset_password(req: ResetRequest):
    res = _auth_service.send_password_reset(req.email)
    if not res.success:
        raise HTTPException(status_code=400, detail=res.error)
    return {"message": "If an account exists, a recovery email has been sent."}


@app.get("/api/documents")
def list_documents(
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    return {"documents": repo.list_documents(user_id), "max_pdfs": config.max_pdfs_per_user}


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    storage = StorageManager(access_token=x_access_token)
    doc_manager = DocumentManager(
        repo=repo,
        storage=storage,
        embed_batch_fn=_embeddings.embed_documents if _embeddings else None,
    )
    pdf_bytes = await file.read()
    try:
        record, ingest_res = doc_manager.upload_and_ingest(
            user_id=user_id,
            filename=file.filename or "document.pdf",
            pdf_bytes=pdf_bytes,
        )
        return {
            "document": record,
            "page_count": ingest_res.page_count,
            "chunk_count": len(ingest_res.chunks),
            "ocr_pages": ingest_res.ocr_pages,
            "warnings": ingest_res.warnings,
        }
    except (CapacityExceededError, DuplicateDocumentError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/documents/{document_id}")
def delete_document(
    document_id: str,
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    storage = StorageManager(access_token=x_access_token)
    doc_manager = DocumentManager(repo=repo, storage=storage)
    try:
        doc_manager.delete_document(user_id, document_id)
        return {"deleted": document_id}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/conversations")
def list_conversations(
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    return {"conversations": repo.list_conversations(user_id)}


@app.post("/api/conversations")
def create_conversation(
    req: CreateConversationRequest,
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    return {"conversation": repo.create_conversation(user_id, title=req.title)}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    repo.delete_conversation(user_id, conversation_id)
    return {"deleted": conversation_id}


@app.get("/api/conversations/{conversation_id}/messages")
def get_messages(
    conversation_id: str,
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    return {"messages": repo.get_messages(user_id, conversation_id)}


@app.post("/api/chat")
def chat(
    req: ChatRequest,
    x_user_id: Optional[str] = Header(default=None),
    x_access_token: Optional[str] = Header(default=None),
):
    user_id = _require_user(x_user_id)
    repo = DataRepository(access_token=x_access_token)
    messages = repo.get_messages(user_id, req.conversation_id)
    summary = repo.get_memory_summary(user_id, req.conversation_id)
    mem_ctx = _memory_mgr.build_memory_context(req.question, messages, summary=summary)

    user_chunks = repo.get_user_chunks(user_id, document_ids=req.document_ids)
    retriever = HybridRetriever(
        chunks=user_chunks,
        embed_fn=_embeddings.embed_query if _embeddings else None,
    )

    rag_res = run_fast_rag(
        question=req.question,
        retriever=retriever,
        user_id=user_id,
        document_ids=req.document_ids,
        recent_turns=mem_ctx["recent_turns"],
        summary=mem_ctx["summary"],
        answer_depth=req.answer_depth,
    )

    repo.add_message(user_id, req.conversation_id, "user", req.question)
    repo.add_message(
        user_id,
        req.conversation_id,
        "assistant",
        rag_res["answer"],
        answer_quality_metrics=rag_res["quality_metrics"],
    )

    if len(messages) + 2 >= config.summary_trigger_turns:
        new_summary = summarize_conversation(
            summary,
            messages[-6:]
            + [
                {"role": "user", "content": req.question},
                {"role": "assistant", "content": rag_res["answer"]},
            ],
        )
        repo.upsert_memory_summary(user_id, req.conversation_id, new_summary)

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
    }
