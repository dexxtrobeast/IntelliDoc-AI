"""Claim-level evidence verification against retrieved document chunks."""

from __future__ import annotations

import re
from dataclasses import dataclass

from retrieval.hybrid_search import RetrievedChunk


@dataclass
class ClaimVerificationResult:
    total_claims: int
    supported_claims: int
    partially_supported_claims: int
    unsupported_claims: int
    support_ratio: float


def _split_claims(answer: str) -> list[str]:
    cleaned = re.sub(r"\[Source:[^\]]+\]", "", answer)
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) > 20]
    return sentences


def verify_claims(answer: str, chunks: list[RetrievedChunk]) -> ClaimVerificationResult:
    """Verify sentence-level claims against retrieved chunk text using token overlap."""
    claims = _split_claims(answer)
    if not claims or not chunks:
        return ClaimVerificationResult(
            total_claims=len(claims),
            supported_claims=0,
            partially_supported_claims=0,
            unsupported_claims=len(claims),
            support_ratio=0.0,
        )

    corpus_tokens = [set(re.findall(r"\w+", c.content.lower())) for c in chunks]
    supported = 0
    partial = 0
    unsupported = 0

    for claim in claims:
        c_tokens = {w for w in re.findall(r"\w+", claim.lower()) if len(w) > 3}
        if not c_tokens:
            supported += 1
            continue
        best_overlap = max(len(c_tokens & ct) / len(c_tokens) for ct in corpus_tokens)
        if best_overlap >= 0.45:
            supported += 1
        elif best_overlap >= 0.22:
            partial += 1
        else:
            unsupported += 1

    score = (supported + 0.5 * partial) / len(claims)
    return ClaimVerificationResult(
        total_claims=len(claims),
        supported_claims=supported,
        partially_supported_claims=partial,
        unsupported_claims=unsupported,
        support_ratio=round(score, 4),
    )
