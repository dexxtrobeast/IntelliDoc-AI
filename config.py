"""Centralized configuration for IntelliDoc AI."""

from __future__ import annotations

import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class AppConfig:
    """Application-wide configuration loaded from environment variables."""

    # LLM & Embeddings
    google_api_key: str = os.getenv("GOOGLE_API_KEY", "")
    llm_model: str = os.getenv("LLM_MODEL", "google_genai:gemini-3.5-flash-lite")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "gemini-embedding-2")

    # Supabase
    supabase_url: str = os.getenv("SUPABASE_URL", "")
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "")
    supabase_storage_bucket: str = os.getenv("SUPABASE_STORAGE_BUCKET", "intellidoc-pdfs")

    # Document Library Limits
    max_pdfs_per_user: int = int(os.getenv("MAX_PDFS_PER_USER", "10"))
    max_file_size_mb: int = int(os.getenv("MAX_FILE_SIZE_MB", "25"))

    # Chunking
    chunk_size: int = int(os.getenv("CHUNK_SIZE", "900"))
    chunk_overlap: int = int(os.getenv("CHUNK_OVERLAP", "150"))

    # Retrieval & Context Engineering
    initial_retrieval_k: int = int(os.getenv("INITIAL_RETRIEVAL_K", "20"))
    rerank_top_k: int = int(os.getenv("RERANK_TOP_K", "6"))
    max_context_tokens: int = int(os.getenv("MAX_CONTEXT_TOKENS", "6000"))

    # Memory
    short_term_token_limit: int = int(os.getenv("SHORT_TERM_TOKEN_LIMIT", "2000"))
    summary_trigger_turns: int = int(os.getenv("SUMMARY_TRIGGER_TURNS", "8"))

    # OCR
    tesseract_cmd: str = os.getenv("TESSERACT_CMD", "")
    ocr_min_text_chars_per_page: int = int(os.getenv("OCR_MIN_TEXT_CHARS_PER_PAGE", "50"))
    ocr_render_dpi: int = int(os.getenv("OCR_RENDER_DPI", "200"))

    @property
    def is_supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key)


config = AppConfig()
