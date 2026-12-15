"""Page-level PDF text extraction and OCR-need detection."""

from __future__ import annotations

from dataclasses import dataclass
import fitz  # PyMuPDF


@dataclass
class ExtractedPage:
    page_number: int
    text: str
    needs_ocr: bool
    extraction_method: str = "native"
    ocr_confidence: float | None = None
    warning: str | None = None


def extract_pages_from_bytes(
    pdf_bytes: bytes,
    min_text_chars: int = 50,
) -> list[ExtractedPage]:
    """Extract text page-by-page using PyMuPDF and flag pages needing OCR."""
    pages: list[ExtractedPage] = []
    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            text = (page.get_text("text") or "").strip()
            needs_ocr = len(text) < min_text_chars
            pages.append(
                ExtractedPage(
                    page_number=idx,
                    text=text,
                    needs_ocr=needs_ocr,
                    extraction_method="native" if not needs_ocr else "pending_ocr",
                )
            )
    return pages
