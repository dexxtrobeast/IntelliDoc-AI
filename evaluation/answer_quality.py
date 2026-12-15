"""Evidence-based Answer Quality Meter."""

from __future__ import annotations

import re
from typing import Any

from evaluation.citation_validator import validate_citations
from evaluation.claim_verifier import verify_claims
from retrieval.hybrid_search import RetrievedChunk


def compute_answer_quality(
    question: str,
    answer: str,
    retrieved_chunks: list[RetrievedChunk],
) -> dict[str, Any]:
    """Compute evidence-based quality metrics (0-100%) with uncertainty handling."""
    if not retrieved_chunks:
        return {
            "evidence_confidence": 0,
            "question_relevance": 0,
            "citation_coverage": 0,
            "overall_quality": 0,
            "warning": "No relevant document chunks were retrieved.",
        }

    # 1. Claim-level evidence support (40%)
    claim_res = verify_claims(answer, retrieved_chunks)
    claim_score = claim_res.support_ratio

    # 2. Retrieval relevance (25%)
    avg_ret_score = sum(min(1.0, c.score) for c in retrieved_chunks) / len(retrieved_chunks)
    retrieval_rel = min(1.0, max(0.2, avg_ret_score * 1.5))

    # 3. Answer relevance to question (20%)
    q_tokens = {w for w in re.findall(r"\w+", question.lower()) if len(w) > 3}
    a_tokens = set(re.findall(r"\w+", answer.lower()))
    ans_rel = (len(q_tokens & a_tokens) / len(q_tokens)) if q_tokens else 0.7

    # 4. Citation coverage & validity (10%)
    cit_res = validate_citations(answer, retrieved_chunks)
    total_cit = cit_res["total_citations"]
    invalid_cit = len(cit_res["invalid_citations"])
    if total_cit == 0:
        cit_score = 0.2
    else:
        cit_score = max(0.0, (total_cit - invalid_cit) / total_cit)

    # 5. Answer completeness (5%)
    completeness = min(1.0, len(answer.split()) / 60.0)

    # Penalize poor OCR quality if present
    ocr_penalty = 0.0
    if any(c.extraction_method == "ocr_failed" for c in retrieved_chunks):
        ocr_penalty = 0.2

    overall = (
        0.40 * claim_score
        + 0.25 * retrieval_rel
        + 0.20 * ans_rel
        + 0.10 * cit_score
        + 0.05 * completeness
    )
    overall = max(0.0, min(1.0, overall - ocr_penalty))

    return {
        "evidence_confidence": round(claim_score * 100),
        "question_relevance": round(ans_rel * 100),
        "citation_coverage": round(cit_score * 100),
        "overall_quality": round(overall * 100),
        "invalid_citations": cit_res["invalid_citations"],
        "unsupported_claims": claim_res.unsupported_claims,
    }
