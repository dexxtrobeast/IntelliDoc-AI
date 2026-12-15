"""Comprehensive test suite for IntelliDoc AI."""

from __future__ import annotations

from pathlib import Path
import pytest

from auth.authentication import AuthService
from database.repositories import DataRepository
from document_processing.ingestion import ingest_pdf_bytes
from evaluation.rag_evaluation import EvalSample, evaluate_answer_citations, evaluate_retrieval
from library.document_manager import (
    CapacityExceededError,
    DocumentManager,
    DuplicateDocumentError,
)
from library.storage_manager import StorageManager
from memory.conversation_manager import ConversationMemoryManager
from memory.summarizer import summarize_conversation
from prompts import (
    CHUNK_ANALYST_INSTRUCTIONS,
    RAG_WORKFLOW_INSTRUCTIONS,
    SUBAGENT_DELEGATION_INSTRUCTIONS,
)
from retrieval.context_builder import (
    build_validated_context,
    estimate_complexity,
    rewrite_query,
    validate_citations,
)
from retrieval.hybrid_search import HybridRetriever
from retrieval.reranker import Reranker


def _sample_pdf_bytes(text: str = "Solar energy is radiant light and heat from the Sun.") -> bytes:
    """Create a minimal valid in-memory PDF using PyMuPDF."""
    import fitz

    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    return doc.tobytes()


def test_prompts_are_pdf_oriented():
    assert "IntelliDoc AI" in RAG_WORKFLOW_INSTRUCTIONS
    assert "search_documents" in RAG_WORKFLOW_INSTRUCTIONS
    assert "untrusted reference data" in CHUNK_ANALYST_INSTRUCTIONS
    assert "{max_concurrent_analysts}" in SUBAGENT_DELEGATION_INSTRUCTIONS


def test_hybrid_retrieval_reranking_and_citations():
    chunks = [
        {
            "chunk_id": "c1",
            "document_id": "d1",
            "user_id": "user-a",
            "content": "Convolutional neural networks (CNNs) excel at image classification.",
            "source": "ml.pdf",
            "page_number": 2,
            "extraction_method": "native",
        },
        {
            "chunk_id": "c2",
            "document_id": "d1",
            "user_id": "user-a",
            "content": "CNNs have limitations including high compute cost and sensitivity to rotation.",
            "source": "ml.pdf",
            "page_number": 5,
            "extraction_method": "native",
        },
        {
            "chunk_id": "c3",
            "document_id": "d2",
            "user_id": "user-b",
            "content": "Secret User B document about proprietary pricing.",
            "source": "secret.pdf",
            "page_number": 1,
            "extraction_method": "native",
        },
    ]
    retriever = HybridRetriever(chunks=chunks)
    results = retriever.search("limitations of CNNs", user_id="user-a", top_k=10)
    assert all(r.user_id == "user-a" for r in results)
    assert len(results) == 2

    reranked = Reranker().rerank("limitations", results, top_k=1)
    assert reranked[0].chunk_id == "c2"

    selected, sufficient = build_validated_context(reranked, max_tokens=1000)
    assert sufficient is True

    valid_ans = "CNNs have high compute cost [Source: ml.pdf, Page 5]."
    assert validate_citations(valid_ans, selected)["is_valid"] is True

    invalid_ans = "CNNs have high compute cost [Source: fake.pdf, Page 99]."
    assert validate_citations(invalid_ans, selected)["is_valid"] is False


def test_query_rewriting_and_complexity():
    history = [
        {"role": "user", "content": "What is a convolutional neural network?"},
        {"role": "assistant", "content": "A CNN is a deep learning architecture."},
    ]
    rewritten = rewrite_query("What are its limitations?", history)
    assert "convolutional neural network" in rewritten.lower()
    assert estimate_complexity("What is solar energy?") == "simple"
    assert estimate_complexity("Compare solar energy and wind energy across efficiency and cost") == "complex"


def test_conversational_memory():
    mgr = ConversationMemoryManager(short_term_token_limit=30)
    msgs = [
        {"role": "user", "content": "First topic: solar photovoltaic cells convert sunlight."},
        {"role": "assistant", "content": "Yes, PV cells use the photovoltaic effect."},
        {"role": "user", "content": "Second topic: wind turbines use kinetic energy."},
        {"role": "assistant", "content": "Wind turns blades connected to a generator."},
        {"role": "user", "content": "Tell me more about the first topic."},
    ]
    ctx = mgr.build_memory_context("solar photovoltaic", msgs, summary="Discussed energy.")
    assert ctx["summary"] == "Discussed energy."
    assert len(ctx["recent_turns"]) >= 1
    assert any("photovoltaic" in t["content"].lower() for t in ctx["relevant_older_turns"])

    new_sum = summarize_conversation("", msgs[:2])
    assert "Topics discussed" in new_sum


def test_real_pdf_ingestion():
    pdf_path = Path("pdfs/solar_energy.pdf")
    if pdf_path.exists():
        res = ingest_pdf_bytes(pdf_path.read_bytes(), "user-a", "doc-1", "solar_energy.pdf")
        assert res.page_count >= 1
        assert len(res.chunks) >= 1
        assert res.chunks[0]["extraction_method"] == "native"


def test_auth_validation():
    auth = AuthService()
    bad = auth.signup("Test", "invalid-email", "123", "123")
    assert bad.success is False
    ok = auth.signup("Test User", "test@example.com", "password123", "password123")
    assert ok.success is True
    assert ok.user_id is not None


def test_multi_user_isolation_and_library_capacity():
    repo = DataRepository()
    storage = StorageManager()
    mgr = DocumentManager(repo=repo, storage=storage, max_pdfs=2)

    # User A uploads 2 PDFs (reaches capacity)
    mgr.upload_and_ingest("user-a", "a1.pdf", _sample_pdf_bytes("Document A1 content"))
    mgr.upload_and_ingest("user-a", "a2.pdf", _sample_pdf_bytes("Document A2 content"))

    # Duplicate rejected
    with pytest.raises(DuplicateDocumentError):
        mgr.upload_and_ingest("user-a", "a1_copy.pdf", _sample_pdf_bytes("Document A1 content"))

    # Capacity enforced
    with pytest.raises(CapacityExceededError):
        mgr.upload_and_ingest("user-a", "a3.pdf", _sample_pdf_bytes("Document A3 content"))

    # User B has independent capacity and cannot see User A's docs
    b_doc, _ = mgr.upload_and_ingest("user-b", "b1.pdf", _sample_pdf_bytes("Document B1 content"))
    assert len(repo.list_documents("user-a")) == 2
    assert len(repo.list_documents("user-b")) == 1
    assert repo.get_document("user-a", b_doc["id"]) is None

    # User A deletes one and uploads replacement
    a_docs = repo.list_documents("user-a")
    mgr.delete_document("user-a", a_docs[0]["id"])
    mgr.upload_and_ingest("user-a", "a3.pdf", _sample_pdf_bytes("Document A3 content"))
    assert len(repo.list_documents("user-a")) == 2


def test_rag_evaluation_harness():
    chunks = [
        {
            "chunk_id": "c1",
            "document_id": "d1",
            "user_id": "u1",
            "content": "Photovoltaic cells convert sunlight directly into electricity.",
            "source": "solar.pdf",
            "page_number": 1,
        }
    ]
    retriever = HybridRetriever(chunks=chunks)
    samples = [
        EvalSample(
            question="How do photovoltaic cells work?",
            expected_keywords=["photovoltaic", "sunlight", "electricity"],
            expected_sources=["solar.pdf"],
        )
    ]
    metrics = evaluate_retrieval(samples, lambda q: retriever.search(q, user_id="u1", top_k=1))
    assert metrics["retrieval_precision"] == 1.0
    assert metrics["retrieval_recall"] == 1.0

    cit = evaluate_answer_citations(
        "They convert sunlight [Source: solar.pdf, Page 1].",
        retriever.search("photovoltaic", user_id="u1", top_k=1),
    )
    assert cit["citation_accuracy"] == 1.0
