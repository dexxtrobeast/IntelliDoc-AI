"""Hybrid retrieval combining dense vector similarity and sparse BM25 search."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

import numpy as np
from rank_bm25 import BM25Okapi


@dataclass
class RetrievedChunk:
    """Represents a retrieved document chunk with full provenance metadata."""

    chunk_id: str
    document_id: str
    user_id: str
    content: str
    source: str
    page_number: int
    extraction_method: str = "native"
    score: float = 0.0
    metadata: dict[str, Any] = field(default_factory=dict)


def _tokenize(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0:
        return 0.0
    return float(np.dot(va, vb) / denom)


class HybridRetriever:
    """User-isolated hybrid retriever (dense + BM25 with Reciprocal Rank Fusion)."""

    def __init__(
        self,
        chunks: list[dict[str, Any]] | None = None,
        embed_fn: Optional[Callable[[str], list[float]]] = None,
    ) -> None:
        self._chunks: list[dict[str, Any]] = chunks or []
        self._embed_fn = embed_fn

    def set_chunks(self, chunks: list[dict[str, Any]]) -> None:
        self._chunks = chunks

    def search(
        self,
        query: str,
        user_id: str,
        document_ids: Optional[list[str]] = None,
        top_k: int = 20,
        dense_weight: float = 0.6,
        sparse_weight: float = 0.4,
    ) -> list[RetrievedChunk]:
        """Search chunks strictly scoped to `user_id` and optional `document_ids`."""
        if not user_id:
            raise ValueError("user_id is required for isolated retrieval.")

        scoped = [
            c
            for c in self._chunks
            if c.get("user_id") == user_id
            and (not document_ids or c.get("document_id") in document_ids)
        ]
        if not scoped:
            return []

        # 1. Sparse BM25 ranking
        tokenized_corpus = [_tokenize(c.get("content", "")) for c in scoped]
        bm25 = BM25Okapi(tokenized_corpus)
        bm25_scores = bm25.get_scores(_tokenize(query))
        sparse_order = np.argsort(-bm25_scores)

        # 2. Dense vector ranking (if embeddings are available)
        dense_order: list[int] = list(range(len(scoped)))
        has_dense = self._embed_fn is not None and any(c.get("embedding") for c in scoped)
        if has_dense and self._embed_fn is not None:
            q_emb = self._embed_fn(query)
            dense_scores = [
                _cosine_similarity(q_emb, c["embedding"]) if c.get("embedding") else 0.0
                for c in scoped
            ]
            dense_order = list(np.argsort(-np.asarray(dense_scores)))

        # 3. Reciprocal Rank Fusion (RRF)
        rrf_k = 60
        fused_scores: dict[int, float] = {i: 0.0 for i in range(len(scoped))}
        for rank, idx in enumerate(sparse_order):
            fused_scores[int(idx)] += sparse_weight / (rrf_k + rank + 1)
        if has_dense:
            for rank, idx in enumerate(dense_order):
                fused_scores[int(idx)] += dense_weight / (rrf_k + rank + 1)

        ranked_indices = sorted(fused_scores.keys(), key=lambda i: fused_scores[i], reverse=True)[
            :top_k
        ]

        results: list[RetrievedChunk] = []
        for idx in ranked_indices:
            c = scoped[idx]
            meta = c.get("metadata") or {}
            results.append(
                RetrievedChunk(
                    chunk_id=str(c.get("chunk_id", f"chunk_{idx}")),
                    document_id=str(c.get("document_id", "")),
                    user_id=user_id,
                    content=c.get("content", ""),
                    source=str(c.get("source") or meta.get("source", "unknown")),
                    page_number=int(c.get("page_number") or meta.get("page_number", 1)),
                    extraction_method=str(
                        c.get("extraction_method") or meta.get("extraction_method", "native")
                    ),
                    score=float(fused_scores[idx]),
                    metadata=meta,
                )
            )
        return results
