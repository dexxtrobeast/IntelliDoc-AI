"""Supabase Storage manager for original PDFs."""

from __future__ import annotations

from typing import Optional

from config import config
from database.client import get_supabase_client


class StorageManager:
    """Manages private per-user PDF storage in Supabase Storage."""

    def __init__(self, access_token: Optional[str] = None) -> None:
        self._client = get_supabase_client(access_token)
        self._bucket = config.supabase_storage_bucket
        self._local_files: dict[str, bytes] = {}

    @staticmethod
    def build_path(user_id: str, document_id: str) -> str:
        return f"users/{user_id}/documents/{document_id}/original.pdf"

    def upload_pdf(self, user_id: str, document_id: str, pdf_bytes: bytes) -> str:
        path = self.build_path(user_id, document_id)
        if self._client:
            self._client.storage.from_(self._bucket).upload(
                path=path,
                file=pdf_bytes,
                file_options={"content-type": "application/pdf"},
            )
            return path
        self._local_files[path] = pdf_bytes
        return path

    def delete_pdf(self, storage_path: str) -> None:
        if self._client:
            self._client.storage.from_(self._bucket).remove([storage_path])
            return
        self._local_files.pop(storage_path, None)
