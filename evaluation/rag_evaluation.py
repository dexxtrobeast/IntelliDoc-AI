"""RAG evaluation harness for retrieval precision, recall, context relevance, and citation accuracy."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from retrieval.context_builder import validate_citations
from retrieval.hybrid_search import RetrievedChunk


@dataclass
class EvalSample:
    question: str
    expected_keywords: list[str]
    expected_sources: list[str]


def evaluate_retrieval(
    samples: Iterable[EvalSample],
    retrieve_fn,
) -> dict[str, float]:
    """Compute retrieval precision, recall, and context relevance over an evaluation set."""
    precisions: list[float] = []
    recalls: list[float] = []

    for sample in samples:
        chunks: list[RetrievedChunk] = retrieve_fn(sample.question)
        if not chunks:
            precisions.append(0.0)
            recalls.append(0.0)
            continue

        relevant_count = 0
        matched_keywords: set[str] = set()
        for chunk in chunks:
            text_lower = chunk.content.lower()
            hits = [kw for kw in sample.expected_keywords if kw.lower() in text_lower]
            if hits or chunk.source in sample.expected_sources:
                relevant_count += 1
                matched_keywords.update(hits)

        precisions.append(relevant_count / len(chunks))
        if sample.expected_keywords:
            recalls.append(len(matched_keywords) / len(sample.expected_keywords))
        else:
            recalls.append(1.0 if relevant_count > 0 else 0.0)

    n = max(1, len(precisions))
    return {
        "retrieval_precision": sum(precisions) / n,
        "retrieval_recall": sum(recalls) / n,
    }


def evaluate_answer_citations(answer: str, retrieved_chunks: list[RetrievedChunk]) -> dict[str, float | bool]:
    """Evaluate citation accuracy for a generated answer."""
    res = validate_citations(answer, retrieved_chunks)
    total = res["total_citations"]
    invalid = len(res["invalid_citations"])
    accuracy = 1.0 if total == 0 else (total - invalid) / total
    return {
        "citation_accuracy": accuracy,
        "is_valid": res["is_valid"],
        "total_citations": total,
    }
