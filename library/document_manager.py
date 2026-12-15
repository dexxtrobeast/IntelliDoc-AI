"""Document library manager enforcing capacity, deduplication, ingestion, and cleanup."""

from __future__ import annotations

import hashlib
import uuid
from typing import Any, Callable, Optional

from config import config
from database.repositories import DataRepository
from document_processing.ingestion import IngestionResult, ingest_pdf_bytes
from library.storage_manager import StorageManager


class CapacityExceededError(Exception):
    """Raised when a user's document library reaches the configured PDF limit."""


class DuplicateDocumentError(Exception):
    """Raised when the same PDF content is already in the user's library."""


class DocumentManager:
    """Coordinates PDF validation, capacity enforcement, storage, ingestion, and deletion."""

    def __init__(
        self,
        repo: DataRepository,
        storage: StorageManager,
        max_pdfs: Optional[int] = None,
        embed_batch_fn: Optional[Callable[[list[str]], list[list[float]]]] = None,
    ) -> None:
        self.repo = repo
        self.storage = storage
        self.max_pdfs = max_pdfs if max_pdfs is not None else config.max_pdfs_per_user
        self.embed_batch_fn = embed_batch_fn

    def upload_and_ingest(
        self,
        user_id: str,
        filename: str,
        pdf_bytes: bytes,
    ) -> tuple[dict[str, Any], IngestionResult]:
        if not user_id:
            raise PermissionError("Authenticated user_id is required.")

        # 1. Validate PDF format and size
        max_bytes = config.max_file_size_mb * 1024 * 1024
        if len(pdf_bytes) > max_bytes:
            raise ValueError(f"File exceeds maximum size of {config.max_file_size_mb} MB.")
        if not pdf_bytes.startswith(b"%PDF"):
            raise ValueError(f"{filename} is not a valid PDF file.")

        # 2. Enforce library capacity
        existing = self.repo.list_documents(user_id)
        if len(existing) >= self.max_pdfs:
            raise CapacityExceededError(
                f"Library capacity reached ({len(existing)}/{self.max_pdfs} PDFs). "
                "Please delete a document before uploading a new one."
            )

        # 3. Deduplicate by SHA-256 hash
        doc_hash = hashlib.sha256(pdf_bytes).hexdigest()
        dup = self.repo.find_document_by_hash(user_id, doc_hash)
        if dup:
            raise DuplicateDocumentError(
                f"'{filename}' is already in your library as '{dup['filename']}'."
            )

        # 4. Create document record & upload original PDF
        document_id = str(uuid.uuid4())
        storage_path = self.storage.build_path(user_id, document_id)
        record = {
            "id": document_id,
            "user_id": user_id,
            "filename": filename,
            "storage_path": storage_path,
            "file_size": len(pdf_bytes),
            "page_count": 0,
            "processing_status": "uploading",
            "document_hash": doc_hash,
        }
        self.repo.create_document(record)

        try:
            self.storage.upload_pdf(user_id, document_id, pdf_bytes)
            self.repo.update_document_status(user_id, document_id, "processing")

            result = ingest_pdf_bytes(
                pdf_bytes=pdf_bytes,
                user_id=user_id,
                document_id=document_id,
                filename=filename,
            )

            if self.embed_batch_fn and result.chunks:
                texts = [c["content"] for c in result.chunks]
                embeddings = self.embed_batch_fn(texts)
                for chunk, emb in zip(result.chunks, embeddings):
                    chunk["embedding"] = emb

            self.repo.insert_chunks(result.chunks)
            self.repo.update_document_status(
                user_id, document_id, "ready", page_count=result.page_count
            )
            record["processing_status"] = "ready"
            record["page_count"] = result.page_count
            return record, result
        except Exception:
            self.repo.update_document_status(user_id, document_id, "failed")
            raise

    def delete_document(self, user_id: str, document_id: str) -> None:
        doc = self.repo.get_document(user_id, document_id)
        if not doc:
            raise FileNotFoundError("Document not found or access denied.")
        self.storage.delete_pdf(doc["storage_path"])
        self.repo.delete_document(user_id, document_id)
