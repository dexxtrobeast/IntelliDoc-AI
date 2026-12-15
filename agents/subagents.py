"""Subagent definitions for IntelliDoc AI."""

from prompts import CHUNK_ANALYST_INSTRUCTIONS


def get_chunk_analyst_subagent() -> dict:
    """Return the chunk-analyst subagent configuration."""
    return {
        "name": "chunk-analyst",
        "description": (
            "Analyze one retrieved PDF document chunk file under /retrieved/. "
            "Pass the user question and a single file path."
        ),
        "system_prompt": CHUNK_ANALYST_INSTRUCTIONS,
    }
