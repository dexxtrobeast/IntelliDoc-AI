"""Agent tools for user-isolated hybrid document retrieval."""

from __future__ import annotations

import uuid
from typing import Optional

from deepagents.backends import StateBackend
from langchain.tools import tool

from config import config
from retrieval.context_builder import adaptive_top_k, build_validated_context
from retrieval.hybrid_search import HybridRetriever, RetrievedChunk
from retrieval.reranker import Reranker


def create_search_documents_tool(
    retriever: HybridRetriever,
    reranker: Reranker,
    backend: StateBackend,
    user_id: str,
    document_ids: Optional[list[str]] = None,
    retrieved_sink: Optional[list[RetrievedChunk]] = None,
):
    """Create a user-scoped `search_documents` tool for DeepAgent."""

    @tool(parse_docstring=True)
    def search_documents(query: str) -> str:
        """Search the user's selected PDF documents and save matching chunks to `/retrieved/`.

        Args:
            query: Natural-language search query.

        Returns:
            File paths where retrieved chunks were saved under `/retrieved/`.
        """
        candidates = retriever.search(
            query=query,
            user_id=user_id,
            document_ids=document_ids,
            top_k=config.initial_retrieval_k,
        )
        top_k = adaptive_top_k(query, default_k=config.rerank_top_k)
        reranked = reranker.rerank(query=query, candidates=candidates, top_k=top_k)
        selected, is_sufficient = build_validated_context(
            reranked, max_tokens=config.max_context_tokens
        )

        if not is_sufficient:
            return "No relevant document chunks were found for this query."

        if retrieved_sink is not None:
            retrieved_sink.extend(selected)

        batch_id = uuid.uuid4().hex[:8]
        uploads: list[tuple[str, bytes]] = []
        saved_paths: list[str] = []

        for index, chunk in enumerate(selected, start=1):
            path = f"/retrieved/{batch_id}/chunk_{index}.md"
            content = (
                f"# Source: {chunk.source}\n"
                f"# Page: {chunk.page_number}\n"
                f"# Chunk ID: {chunk.chunk_id}\n"
                f"# Extraction Method: {chunk.extraction_method}\n\n"
                f"{chunk.content}\n"
            )
            uploads.append((path, content.encode("utf-8")))
            saved_paths.append(path)

        backend.upload_files(uploads)
        return f"Saved {len(saved_paths)} document chunks:\n" + "\n".join(saved_paths)

    return search_documents
