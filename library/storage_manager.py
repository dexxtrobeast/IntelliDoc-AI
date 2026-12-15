"""Supabase Storage manager with persistent local disk fallback."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

from config import config
from database.client import get_supabase_client

DEFAULT_LOCAL_STORAGE = Path("data/storage")


class StorageManager:
    """Manages private per-user PDF storage in Supabase Storage or local disk."""

    def __init__(
        self,
        access_token: Optional[str] = None,
        local_root: Path = DEFAULT_LOCAL_STORAGE,
    ) -> None:
        self._client = get_supabase_client(access_token)
        self._bucket = config.supabase_storage_bucket
        self._local_root = local_root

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
        dest = self._local_root / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(pdf_bytes)
        return path

    def get_pdf(self, storage_path: str) -> bytes:
        """Return the stored original PDF bytes (used for in-app preview)."""
        if self._client:
            return self._client.storage.from_(self._bucket).download(storage_path)
        target = self._local_root / storage_path
        if not target.exists():
            raise FileNotFoundError("Stored PDF file not found.")
        return target.read_bytes()

    def delete_pdf(self, storage_path: str) -> None:
        if self._client:
            self._client.storage.from_(self._bucket).remove([storage_path])
            return
        target = self._local_root / storage_path
        if target.exists():
            target.unlink()
