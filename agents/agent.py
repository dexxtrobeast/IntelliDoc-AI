"""DeepAgent initialization for IntelliDoc AI."""

from __future__ import annotations

from typing import Optional

from deepagents import create_deep_agent
from deepagents.backends import StateBackend
from langchain.chat_models import init_chat_model

from agents.subagents import get_chunk_analyst_subagent
from agents.tools import create_search_documents_tool
from config import config
from prompts import RAG_WORKFLOW_INSTRUCTIONS, SUBAGENT_DELEGATION_INSTRUCTIONS
from retrieval.hybrid_search import HybridRetriever, RetrievedChunk
from retrieval.reranker import Reranker


def build_intellidoc_agent(
    retriever: HybridRetriever,
    user_id: str,
    document_ids: Optional[list[str]] = None,
    retrieved_sink: Optional[list[RetrievedChunk]] = None,
    max_concurrent_analysts: int = 3,
):
    """Build a user-scoped DeepAgent with hybrid retrieval and chunk-analyst subagent."""
    backend = StateBackend()
    reranker = Reranker()
    search_tool = create_search_documents_tool(
        retriever=retriever,
        reranker=reranker,
        backend=backend,
        user_id=user_id,
        document_ids=document_ids,
        retrieved_sink=retrieved_sink,
    )

    instructions = (
        RAG_WORKFLOW_INSTRUCTIONS
        + "\n\n"
        + SUBAGENT_DELEGATION_INSTRUCTIONS.format(
            max_concurrent_analysts=max_concurrent_analysts
        )
    )

    model = init_chat_model(model=config.llm_model)
    return create_deep_agent(
        model=model,
        tools=[search_tool],
        backend=backend,
        system_prompt=instructions,
        subagents=[get_chunk_analyst_subagent()],
    )
