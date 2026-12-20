"""Fast, instrumented direct RAG pipeline with Low/Medium/High effort modes."""

from __future__ import annotations

import time
from typing import Any, Optional

import requests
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
from retrieval.hybrid_search import HybridRetriever
from retrieval.reranker import Reranker

_EFFORT_GUIDANCE = {
    "Low": (
        "Effort Level: LOW. Provide a basic, clear answer in 1-2 short paragraphs. "
        "Keep it direct and easy to read, with inline [Source: filename, Page N] citations."
    ),
    "Medium": (
        "Effort Level: MEDIUM. Provide a well-structured, ChatGPT-style response in 3-4 paragraphs. "
        "Explain the concept clearly, include key details and an example if helpful, "
        "and cite sources inline as [Source: filename, Page N]."
    ),
    "High": (
        "Effort Level: HIGH. Provide a very detailed, comprehensive, ChatGPT-style answer. "
        "Use clear headings, bullet points, and thorough explanations. "
        "Synthesize BOTH the uploaded PDF evidence (cited as [Source: filename, Page N]) "
        "AND the provided External Web Sources (cited with their URLs), clearly distinguishing "
        "what comes from the PDFs vs. external sites."
    ),
}


def fetch_external_sources(query: str, max_results: int = 3) -> list[dict[str, str]]:
    """Fetch external context from Wikipedia & DuckDuckGo Instant Answer API."""
    results: list[dict[str, str]] = []
    try:
        ddg = requests.get(
            "https://api.duckduckgo.com/",
            params={"q": query, "format": "json", "no_html": 1, "skip_disambig": 1},
            timeout=4,
        ).json()
        if ddg.get("AbstractText"):
            results.append(
                {
                    "title": ddg.get("Heading") or "DuckDuckGo Summary",
                    "url": ddg.get("AbstractURL") or "https://duckduckgo.com",
                    "snippet": ddg["AbstractText"],
                }
            )
    except Exception:
        pass

    try:
        wiki = requests.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "list": "search",
                "srsearch": query,
                "format": "json",
                "srlimit": max_results,
            },
            headers={"User-Agent": "IntelliDocAI/2.0"},
            timeout=4,
        ).json()
        for item in wiki.get("query", {}).get("search", [])[:max_results]:
            title = item.get("title", "")
            snippet = (
                item.get("snippet", "")
                .replace('<span class="searchmatch">', "")
                .replace("</span>", "")
            )
            if title and snippet:
                results.append(
                    {
                        "title": title,
                        "url": f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}",
                        "snippet": snippet,
                    }
                )
    except Exception:
        pass

    return results[:max_results]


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
    effort: str = "Medium",
    llm: Optional[Any] = None,
) -> dict[str, Any]:
    """Execute instrumented direct RAG with Low/Medium/High effort."""
    t_start = time.perf_counter()

    # 1. Query rewriting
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

    # 5. Optional external web sources for High effort
    external_sources: list[dict[str, str]] = []
    if effort == "High":
        external_sources = fetch_external_sources(standalone_query)

    if not is_sufficient and not external_sources:
        total_ms = (time.perf_counter() - t_start) * 1000
        return {
            "answer": "The selected documents do not contain sufficient information to answer this question.",
            "retrieved_chunks": [],
            "external_sources": [],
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

    # 6. Generation
    t0 = time.perf_counter()
    context_blocks = "\n\n---\n\n".join(
        f"[Source: {c.source}, Page {c.page_number} | Method: {c.extraction_method}]\n{c.content}"
        for c in selected
    )
    ext_block = ""
    if external_sources:
        ext_lines = "\n".join(
            f"- {s['title']} ({s['url']}): {s['snippet']}" for s in external_sources
        )
        ext_block = f"\n\nExternal Web Sources:\n{ext_lines}\n"

    effort_instruction = _EFFORT_GUIDANCE.get(effort, _EFFORT_GUIDANCE["Medium"])
    mem_block = f"Conversation Summary:\n{summary}\n\n" if summary else ""

    prompt = (
        f"{SYSTEM_INSTRUCTIONS}\n\n{DOCUMENT_ANALYSIS_INSTRUCTIONS}\n\n"
        f"{ANSWER_GENERATION_INSTRUCTIONS}\n\n{CITATION_AND_GROUNDING_INSTRUCTIONS}\n\n"
        f"{SAFETY_AND_INJECTION_INSTRUCTIONS}\n\n"
        f"{effort_instruction}\n\n"
        f"{mem_block}"
        f"Retrieved Document Context:\n{context_blocks or 'None'}"
        f"{ext_block}\n\n"
        f"User Question: {question}"
    )

    model = llm or init_chat_model(model=config.llm_model)
    resp = model.invoke(prompt)
    answer = _extract_text(resp)
    generation_ms = (time.perf_counter() - t0) * 1000

    quality_metrics = compute_answer_quality(question, answer, selected)
    total_ms = (time.perf_counter() - t_start) * 1000

    return {
        "answer": answer,
        "retrieved_chunks": selected,
        "external_sources": external_sources,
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
