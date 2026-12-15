"""Periodic conversation summarization."""

from __future__ import annotations

from typing import Any, Optional
from prompts import CONVERSATION_SUMMARY_PROMPT


def summarize_conversation(
    existing_summary: str,
    turns: list[dict[str, str]],
    llm: Optional[Any] = None,
) -> str:
    """Generate or update a compact conversation summary."""
    if not turns:
        return existing_summary

    formatted = "\n".join(f"{t['role'].capitalize()}: {t['content']}" for t in turns)

    if llm is not None:
        try:
            prompt = CONVERSATION_SUMMARY_PROMPT.format(
                existing_summary=existing_summary or "None",
                recent_turns=formatted,
            )
            resp = llm.invoke(prompt)
            text = getattr(resp, "content", str(resp)).strip()
            if text:
                return text
        except Exception:
            pass

    # Deterministic fallback summary
    user_topics = [t["content"][:120] for t in turns if t.get("role") == "user"]
    joined = "; ".join(user_topics[-5:])
    prefix = f"{existing_summary}\n" if existing_summary else ""
    return f"{prefix}Topics discussed: {joined}".strip()
