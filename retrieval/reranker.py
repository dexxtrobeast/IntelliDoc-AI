"""Reranking stage for retrieved document chunks."""

from __future__ import annotations

import re
from typing import Callable, Optional

from retrieval.hybrid_search import RetrievedChunk


def _token_overlap_score(query: str, text: str) -> float:
    q_tokens = set(re.findall(r"\w+", query.lower()))
    t_tokens = set(re.findall(r"\w+", text.lower()))
    if not q_tokens:
        return 0.0
    exact_phrase_bonus = 0.25 if query.lower().strip() in text.lower() else 0.0
    return (len(q_tokens & t_tokens) / len(q_tokens)) + exact_phrase_bonus


class Reranker:
    """Reranks candidate chunks using lexical overlap + RRF score (or optional cross-encoder)."""

    def __init__(self, score_fn: Optional[Callable[[str, str], float]] = None) -> None:
        self._score_fn = score_fn or _token_overlap_score

    def rerank(
        self,
        query: str,
        candidates: list[RetrievedChunk],
        top_k: int = 6,
    ) -> list[RetrievedChunk]:
        if not candidates:
            return []

        reranked: list[RetrievedChunk] = []
        for chunk in candidates:
            rel_score = self._score_fn(query, chunk.content)
            combined = 0.65 * rel_score + 0.35 * chunk.score
            chunk.score = combined
            reranked.append(chunk)

        reranked.sort(key=lambda c: c.score, reverse=True)
        return reranked[:top_k]
