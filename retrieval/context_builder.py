"""Context engineering: query rewriting, adaptive budgets, validation, and citation checks."""

from __future__ import annotations

import re
from typing import Any, Optional

from prompts import QUERY_REWRITE_PROMPT
from retrieval.hybrid_search import RetrievedChunk


def estimate_tokens(text: str) -> int:
    """Fast approximate token count (~4 chars per token)."""
    return max(1, len(text) // 4)


def estimate_complexity(question: str) -> str:
    """Classify question complexity into 'simple', 'medium', or 'complex'."""
    q = question.lower().strip()
    complex_markers = (
        "compare",
        "contrast",
        "difference",
        "derive",
        "derivation",
        "step-by-step",
        "summarize",
        "summary",
        "architecture",
        "analyze",
        "across",
        "multiple",
    )
    if any(m in q for m in complex_markers) or len(q.split()) > 22:
        return "complex"
    if len(q.split()) <= 7 and any(q.startswith(w) for w in ("what is", "define", "who ", "when ")):
        return "simple"
    return "medium"


def adaptive_top_k(question: str, default_k: int = 6) -> int:
    """Return adaptive chunk count based on question complexity."""
    complexity = estimate_complexity(question)
    if complexity == "simple":
        return min(3, default_k)
    if complexity == "complex":
        return max(8, default_k)
    return default_k


def rewrite_query(
    question: str,
    history: list[dict[str, str]],
    llm: Optional[Any] = None,
) -> str:
    """Rewrite a follow-up question into a standalone search query."""
    if not history:
        return question

    recent = history[-4:]
    history_text = "\n".join(f"{m['role'].capitalize()}: {m['content']}" for m in recent)

    if llm is not None:
        try:
            prompt = QUERY_REWRITE_PROMPT.format(history=history_text, question=question)
            resp = llm.invoke(prompt)
            rewritten = getattr(resp, "content", str(resp)).strip()
            if rewritten:
                return rewritten
        except Exception:
            pass

    # Deterministic fallback for pronoun/reference follow-ups when no LLM is passed
    follow_up_cues = ("it", "its", "they", "them", "that", "this", "second", "previous", "above")
    q_words = set(re.findall(r"\w+", question.lower()))
    if q_words & set(follow_up_cues):
        last_user = next((m["content"] for m in reversed(recent) if m["role"] == "user"), "")
        if last_user:
            return f"{question} (context: {last_user})"
    return question


def build_validated_context(
    chunks: list[RetrievedChunk],
    max_tokens: int = 6000,
) -> tuple[list[RetrievedChunk], bool]:
    """Deduplicate chunks, enforce token budget, and detect insufficient retrieval.

    Returns:
        (selected_chunks, is_sufficient)
    """
    seen_hashes: set[str] = set()
    selected: list[RetrievedChunk] = []
    used_tokens = 0

    for chunk in chunks:
        norm = re.sub(r"\s+", " ", chunk.content.strip().lower())
        if not norm or norm in seen_hashes:
            continue
        chunk_tokens = estimate_tokens(chunk.content)
        if used_tokens + chunk_tokens > max_tokens and selected:
            break
        seen_hashes.add(norm)
        selected.append(chunk)
        used_tokens += chunk_tokens

    return selected, len(selected) > 0


def validate_citations(answer: str, retrieved_chunks: list[RetrievedChunk]) -> dict[str, Any]:
    """Verify that inline `[Source: filename, Page N]` citations match retrieved chunks."""
    pattern = re.compile(r"\[Source:\s*([^,\]]+?),\s*Page\s*(\d+)\s*\]", re.IGNORECASE)
    found = pattern.findall(answer)
    valid_pairs = {(c.source.lower(), str(c.page_number)) for c in retrieved_chunks}

    invalid: list[tuple[str, str]] = []
    for src, page in found:
        if (src.strip().lower(), page.strip()) not in valid_pairs:
            invalid.append((src.strip(), page.strip()))

    return {
        "total_citations": len(found),
        "invalid_citations": invalid,
        "is_valid": len(invalid) == 0,
    }
