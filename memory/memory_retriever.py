"""Semantic and lexical retrieval over older conversation turns."""

from __future__ import annotations

import re
from typing import Any


def _overlap(a: str, b: str) -> float:
    ta = set(re.findall(r"\w+", a.lower()))
    tb = set(re.findall(r"\w+", b.lower()))
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta)


class MemoryRetriever:
    """Retrieves relevant older turns from the same user's conversation."""

    def retrieve_relevant_turns(
        self,
        query: str,
        older_turns: list[dict[str, Any]],
        top_k: int = 3,
        min_score: float = 0.15,
    ) -> list[dict[str, Any]]:
        if not older_turns or not query.strip():
            return []

        scored: list[tuple[float, dict[str, Any]]] = []
        for turn in older_turns:
            score = _overlap(query, turn.get("content", ""))
            if score >= min_score:
                scored.append((score, turn))

        scored.sort(key=lambda x: x[0], reverse=True)
        return [item[1] for item in scored[:top_k]]
