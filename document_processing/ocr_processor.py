"""OCR processing for scanned PDF pages using PyMuPDF + Tesseract."""

from __future__ import annotations

import io
from typing import Optional

import fitz  # PyMuPDF
from PIL import Image, ImageOps
import pytesseract

from config import config
from document_processing.pdf_extractor import ExtractedPage


def _configure_tesseract() -> None:
    if config.tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = config.tesseract_cmd


def ocr_flagged_pages(
    pdf_bytes: bytes,
    pages: list[ExtractedPage],
    dpi: Optional[int] = None,
) -> list[ExtractedPage]:
    """Run OCR only on pages where `needs_ocr` is True."""
    if not any(p.needs_ocr for p in pages):
        return pages

    _configure_tesseract()
    render_dpi = dpi or config.ocr_render_dpi
    zoom = render_dpi / 72.0
    matrix = fitz.Matrix(zoom, zoom)

    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for page_info in pages:
            if not page_info.needs_ocr:
                continue
            try:
                fitz_page = doc[page_info.page_number - 1]
                pix = fitz_page.get_pixmap(matrix=matrix, alpha=False)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                gray = ImageOps.grayscale(img)

                data = pytesseract.image_to_data(
                    gray, output_type=pytesseract.Output.DICT
                )
                words = [w for w in data.get("text", []) if w.strip()]
                confs = [
                    float(c)
                    for c in data.get("conf", [])
                    if str(c).lstrip("-").isdigit() and int(c) >= 0
                ]
                avg_conf = (sum(confs) / len(confs)) if confs else 0.0
                ocr_text = " ".join(words).strip()

                page_info.text = ocr_text
                page_info.extraction_method = "ocr"
                page_info.ocr_confidence = round(avg_conf, 2)
                page_info.needs_ocr = False
                if avg_conf < 60.0 or not ocr_text:
                    page_info.warning = (
                        f"Low OCR quality on page {page_info.page_number} "
                        f"(confidence: {page_info.ocr_confidence}%)."
                    )
            except Exception as exc:
                page_info.extraction_method = "ocr_failed"
                page_info.warning = f"OCR failed on page {page_info.page_number}: {exc}"

    return pages
