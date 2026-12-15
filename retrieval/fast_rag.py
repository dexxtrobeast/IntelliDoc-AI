"""Fast, instrumented direct RAG pipeline for low-latency PDF Q&A."""

from __future__ import annotations

import time
from typing import Any, Optional

from langchain.chat_models import init_chat_model

from config import config
from evaluation.answer_quality import compute_answer_quality
from prompts import (
    ANSWER_GENERATION_INSTRUCTIONS,
    CITATION_AND_GROUNDING_INSTRUCTIONS,
    DOCUMENT_ANALYSIS_INSTRUCTIONS,
    SAFETY_AND_INJECTION_INSTRUCTIONS,
    SYSTEM_INSTRUCTIONS,
)
from retrieval.context_builder import (
    adaptive_top_k,
    build_validated_context,
    rewrite_query,
)
from retrieval.hybrid_search import HybridRetriever, RetrievedChunk
from retrieval.reranker import Reranker

_DEPTH_GUIDANCE = {
    "Concise": "Keep the answer brief and direct (2-4 sentences) while preserving citations.",
    "Balanced": (
        "Provide a balanced, moderately detailed response: "
        "1) Direct answer, 2) Clear explanation, 3) Important details/conditions, "
        "4) Example where useful, 5) Inline source citations."
    ),
    "Detailed": (
        "Provide a comprehensive, structured explanation: "
        "1) Introduction, 2) Detailed technical explanation, 3) Step-by-step breakdown, "
        "4) Conditions/exceptions, 5) Examples, 6) Conclusion with citations."
    ),
}


def _extract_text(resp: Any) -> str:
    """Safely extract a plain string from a LangChain AIMessage (handles list content blocks)."""
    text_attr = getattr(resp, "text", None)
    if isinstance(text_attr, str) and text_attr.strip():
        return text_attr
    content = getattr(resp, "content", resp)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
        return "\n".join(parts).strip()
    return str(content)


def run_fast_rag(
    question: str,
    retriever: HybridRetriever,
    user_id: str,
    document_ids: Optional[list[str]] = None,
    recent_turns: Optional[list[dict[str, Any]]] = None,
    summary: str = "",
    answer_depth: str = "Balanced",
    llm: Optional[Any] = None,
) -> dict[str, Any]:
    """Execute instrumented direct RAG: Rewrite -> Retrieve -> Rerank -> Generate -> Score."""
    t_start = time.perf_counter()

    # 1. Query rewriting (deterministic unless LLM needed)
    t0 = time.perf_counter()
    standalone_query = rewrite_query(question, recent_turns or [])
    query_rewrite_ms = (time.perf_counter() - t0) * 1000

    # 2. Hybrid retrieval
    t0 = time.perf_counter()
    candidates = retriever.search(
        query=standalone_query,
        user_id=user_id,
        document_ids=document_ids,
        top_k=config.initial_retrieval_k,
    )
    retrieval_ms = (time.perf_counter() - t0) * 1000

    # 3. Reranking
    t0 = time.perf_counter()
    top_k = adaptive_top_k(question, default_k=config.rerank_top_k)
    reranked = Reranker().rerank(standalone_query, candidates, top_k=top_k)
    rerank_ms = (time.perf_counter() - t0) * 1000

    # 4. Context validation
    t0 = time.perf_counter()
    selected, is_sufficient = build_validated_context(
        reranked, max_tokens=config.max_context_tokens
    )
    context_ms = (time.perf_counter() - t0) * 1000

    if not is_sufficient:
        total_ms = (time.perf_counter() - t_start) * 1000
        return {
            "answer": "The selected documents do not contain sufficient information to answer this question.",
            "retrieved_chunks": [],
            "quality_metrics": compute_answer_quality(question, "", []),
            "latency_ms": {
                "query_rewrite_ms": round(query_rewrite_ms, 2),
                "retrieval_ms": round(retrieval_ms, 2),
                "rerank_ms": round(rerank_ms, 2),
                "context_ms": round(context_ms, 2),
                "generation_ms": 0.0,
                "total_ms": round(total_ms, 2),
            },
        }

    # 5. Generation
    t0 = time.perf_counter()
    context_blocks = "\n\n---\n\n".join(
        f"[Source: {c.source}, Page {c.page_number} | Method: {c.extraction_method}]\n{c.content}"
        for c in selected
    )
    depth_instruction = _DEPTH_GUIDANCE.get(answer_depth, _DEPTH_GUIDANCE["Balanced"])
    mem_block = f"Conversation Summary:\n{summary}\n\n" if summary else ""

    prompt = (
        f"{SYSTEM_INSTRUCTIONS}\n\n{DOCUMENT_ANALYSIS_INSTRUCTIONS}\n\n"
        f"{ANSWER_GENERATION_INSTRUCTIONS}\n\n{CITATION_AND_GROUNDING_INSTRUCTIONS}\n\n"
        f"{SAFETY_AND_INJECTION_INSTRUCTIONS}\n\n"
        f"Response Depth Requirement: {depth_instruction}\n\n"
        f"{mem_block}"
        f"Retrieved Document Context:\n{context_blocks}\n\n"
        f"User Question: {question}"
    )

    model = llm or init_chat_model(model=config.llm_model)
    resp = model.invoke(prompt)
    answer = _extract_text(resp)
    generation_ms = (time.perf_counter() - t0) * 1000

    # 6. Answer Quality Meter
    quality_metrics = compute_answer_quality(question, answer, selected)
    total_ms = (time.perf_counter() - t_start) * 1000

    return {
        "answer": answer,
        "retrieved_chunks": selected,
        "quality_metrics": quality_metrics,
        "latency_ms": {
            "query_rewrite_ms": round(query_rewrite_ms, 2),
            "retrieval_ms": round(retrieval_ms, 2),
            "rerank_ms": round(rerank_ms, 2),
            "context_ms": round(context_ms, 2),
            "generation_ms": round(generation_ms, 2),
            "total_ms": round(total_ms, 2),
        },
    }
