"""Unified PDF ingestion pipeline: Extract -> OCR -> Chunk."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from config import config
from document_processing.chunking import chunk_extracted_pages
from document_processing.ocr_processor import ocr_flagged_pages
from document_processing.pdf_extractor import extract_pages_from_bytes


@dataclass
class IngestionResult:
    chunks: list[dict[str, Any]]
    page_count: int
    ocr_pages: int
    warnings: list[str]


def ingest_pdf_bytes(
    pdf_bytes: bytes,
    user_id: str,
    document_id: str,
    filename: str,
) -> IngestionResult:
    """Run unified extraction, selective OCR, and metadata-preserving chunking."""
    pages = extract_pages_from_bytes(
        pdf_bytes, min_text_chars=config.ocr_min_text_chars_per_page
    )
    ocr_needed_count = sum(1 for p in pages if p.needs_ocr)
    pages = ocr_flagged_pages(pdf_bytes, pages)

    warnings = [p.warning for p in pages if p.warning]
    chunks = chunk_extracted_pages(
        pages=pages,
        user_id=user_id,
        document_id=document_id,
        source_filename=filename,
    )

    return IngestionResult(
        chunks=chunks,
        page_count=len(pages),
        ocr_pages=ocr_needed_count,
        warnings=warnings,
    )
