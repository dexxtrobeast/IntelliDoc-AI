"""Supabase Authentication service with persistent SQLite fallback (salted PBKDF2)."""

from __future__ import annotations

import hashlib
import hmac
import os
import sqlite3
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from database.client import get_supabase_client

DEFAULT_LOCAL_DB = Path("data/intellidoc_local.db")


@dataclass
class AuthResult:
    success: bool
    user_id: Optional[str] = None
    email: Optional[str] = None
    full_name: Optional[str] = None
    access_token: Optional[str] = None
    error: Optional[str] = None


def _hash_password(password: str, salt: Optional[bytes] = None) -> tuple[str, str]:
    salt_bytes = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return salt_bytes.hex(), dk.hex()


def _verify_password(password: str, salt_hex: str, hash_hex: str) -> bool:
    _, computed = _hash_password(password, bytes.fromhex(salt_hex))
    return hmac.compare_digest(computed, hash_hex)


class AuthService:
    """Handles signup, login, logout, and password recovery."""

    def __init__(self, local_db_path: Path = DEFAULT_LOCAL_DB) -> None:
        self._client = get_supabase_client()
        self._db_path = local_db_path
        if not self._client:
            self._init_local_db()

    def _init_local_db(self) -> None:
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS local_users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL
                )
                """
            )
            conn.commit()

    @property
    def is_remote(self) -> bool:
        return self._client is not None

    def signup(
        self, full_name: str, email: str, password: str, confirm_password: str
    ) -> AuthResult:
        email_norm = email.strip().lower()
        if not full_name.strip():
            return AuthResult(success=False, error="Full name is required.")
        if "@" not in email_norm:
            return AuthResult(success=False, error="Valid email address is required.")
        if len(password) < 8:
            return AuthResult(success=False, error="Password must be at least 8 characters.")
        if password != confirm_password:
            return AuthResult(success=False, error="Passwords do not match.")

        if self._client:
            try:
                res = self._client.auth.sign_up(
                    {
                        "email": email_norm,
                        "password": password,
                        "options": {"data": {"full_name": full_name.strip()}},
                    }
                )
                user = res.user
                session = res.session
                return AuthResult(
                    success=True,
                    user_id=user.id if user else None,
                    email=email_norm,
                    full_name=full_name.strip(),
                    access_token=session.access_token if session else None,
                )
            except Exception as exc:
                msg = str(exc)
                if "already registered" in msg.lower():
                    return AuthResult(
                        success=False,
                        error="An account with this email already exists. Please log in.",
                    )
                return AuthResult(success=False, error=msg)

        # Persistent local SQLite fallback
        with sqlite3.connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT id FROM local_users WHERE email = ?", (email_norm,)
            ).fetchone()
            if row:
                return AuthResult(
                    success=False,
                    error="An account with this email already exists. Please log in.",
                )
            user_id = str(uuid.uuid4())
            salt_hex, hash_hex = _hash_password(password)
            conn.execute(
                "INSERT INTO local_users (id, email, full_name, salt, password_hash) VALUES (?, ?, ?, ?, ?)",
                (user_id, email_norm, full_name.strip(), salt_hex, hash_hex),
            )
            conn.commit()
        return AuthResult(
            success=True,
            user_id=user_id,
            email=email_norm,
            full_name=full_name.strip(),
            access_token="local-session-token",
        )

    def login(self, email: str, password: str) -> AuthResult:
        email_norm = email.strip().lower()
        if not email_norm or not password:
            return AuthResult(success=False, error="Email and password are required.")

        if self._client:
            try:
                res = self._client.auth.sign_in_with_password(
                    {"email": email_norm, "password": password}
                )
                user = res.user
                session = res.session
                return AuthResult(
                    success=True,
                    user_id=user.id,
                    email=user.email,
                    full_name=(user.user_metadata or {}).get("full_name", email_norm),
                    access_token=session.access_token if session else None,
                )
            except Exception as exc:
                msg = str(exc)
                if "invalid login credentials" in msg.lower():
                    return AuthResult(
                        success=False,
                        error="Invalid credentials or account not found. Please sign up before logging in.",
                    )
                return AuthResult(success=False, error=f"Login failed: {msg}")

        # Persistent local SQLite fallback — NEVER allow unregistered users!
        with sqlite3.connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT id, full_name, salt, password_hash FROM local_users WHERE email = ?",
                (email_norm,),
            ).fetchone()
        if not row:
            return AuthResult(
                success=False,
                error="Account not found. Please sign up before logging in.",
            )
        user_id, full_name, salt_hex, hash_hex = row
        if not _verify_password(password, salt_hex, hash_hex):
            return AuthResult(success=False, error="Invalid password.")

        return AuthResult(
            success=True,
            user_id=user_id,
            email=email_norm,
            full_name=full_name,
            access_token="local-session-token",
        )

    def send_password_reset(self, email: str) -> AuthResult:
        email_norm = email.strip().lower()
        if "@" not in email_norm:
            return AuthResult(success=False, error="Valid email address is required.")
        if self._client:
            try:
                self._client.auth.reset_password_email(email_norm)
                return AuthResult(success=True, email=email_norm)
            except Exception as exc:
                return AuthResult(success=False, error=str(exc))
        return AuthResult(success=True, email=email_norm)
