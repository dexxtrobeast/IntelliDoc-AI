"""Token-aware short-term memory and context assembly."""

from __future__ import annotations

from typing import Any

from memory.memory_retriever import MemoryRetriever
from retrieval.context_builder import estimate_tokens


class ConversationMemoryManager:
    """Assembles summary, recent window, and relevant older turns within token budgets."""

    def __init__(self, short_term_token_limit: int = 2000) -> None:
        self.short_term_token_limit = short_term_token_limit
        self.retriever = MemoryRetriever()

    def select_recent_window(self, messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Select the most recent messages fitting within `short_term_token_limit`."""
        selected: list[dict[str, Any]] = []
        used = 0
        for msg in reversed(messages):
            tokens = estimate_tokens(msg.get("content", ""))
            if used + tokens > self.short_term_token_limit and selected:
                break
            selected.append(msg)
            used += tokens
        selected.reverse()
        return selected

    def build_memory_context(
        self,
        query: str,
        messages: list[dict[str, Any]],
        summary: str = "",
    ) -> dict[str, Any]:
        """Return structured memory context: summary, recent_turns, relevant_older_turns."""
        recent = self.select_recent_window(messages)
        recent_count = len(recent)
        older = messages[:-recent_count] if recent_count < len(messages) else []
        relevant_older = self.retriever.retrieve_relevant_turns(query, older, top_k=3)

        return {
            "summary": summary,
            "recent_turns": recent,
            "relevant_older_turns": relevant_older,
        }
