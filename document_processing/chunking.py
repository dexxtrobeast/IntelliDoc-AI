"""Metadata-preserving document chunking."""

from __future__ import annotations

import uuid
from typing import Any

from langchain_text_splitters import RecursiveCharacterTextSplitter

from config import config
from document_processing.pdf_extractor import ExtractedPage


def chunk_extracted_pages(
    pages: list[ExtractedPage],
    user_id: str,
    document_id: str,
    source_filename: str,
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> list[dict[str, Any]]:
    """Split extracted pages into chunks while preserving full provenance metadata."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size or config.chunk_size,
        chunk_overlap=chunk_overlap or config.chunk_overlap,
    )

    chunks: list[dict[str, Any]] = []
    for page in pages:
        if not page.text.strip():
            continue
        splits = splitter.split_text(page.text)
        for idx, text in enumerate(splits, start=1):
            chunk_id = f"{document_id}_p{page.page_number}_c{idx}_{uuid.uuid4().hex[:6]}"
            chunks.append(
                {
                    "chunk_id": chunk_id,
                    "user_id": user_id,
                    "document_id": document_id,
                    "source": source_filename,
                    "page_number": page.page_number,
                    "extraction_method": page.extraction_method,
                    "content": text,
                    "metadata": {
                        "source": source_filename,
                        "page_number": page.page_number,
                        "chunk_id": chunk_id,
                        "extraction_method": page.extraction_method,
                        "ocr_confidence": page.ocr_confidence,
                    },
                }
            )
    return chunks
