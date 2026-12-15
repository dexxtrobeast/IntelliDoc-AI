"""Supabase Authentication service with local dev fallback."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Optional

from database.client import get_supabase_client


@dataclass
class AuthResult:
    success: bool
    user_id: Optional[str] = None
    email: Optional[str] = None
    full_name: Optional[str] = None
    access_token: Optional[str] = None
    error: Optional[str] = None


class AuthService:
    """Handles signup, login, logout, and password recovery via Supabase Auth."""

    def __init__(self) -> None:
        self._client = get_supabase_client()

    @property
    def is_remote(self) -> bool:
        return self._client is not None

    def signup(
        self, full_name: str, email: str, password: str, confirm_password: str
    ) -> AuthResult:
        if not full_name.strip():
            return AuthResult(success=False, error="Full name is required.")
        if "@" not in email:
            return AuthResult(success=False, error="Valid email address is required.")
        if len(password) < 8:
            return AuthResult(success=False, error="Password must be at least 8 characters.")
        if password != confirm_password:
            return AuthResult(success=False, error="Passwords do not match.")

        if self._client:
            try:
                res = self._client.auth.sign_up(
                    {
                        "email": email,
                        "password": password,
                        "options": {"data": {"full_name": full_name}},
                    }
                )
                user = res.user
                session = res.session
                return AuthResult(
                    success=True,
                    user_id=user.id if user else None,
                    email=email,
                    full_name=full_name,
                    access_token=session.access_token if session else None,
                )
            except Exception as exc:
                return AuthResult(success=False, error=str(exc))

        return AuthResult(
            success=True,
            user_id=str(uuid.uuid5(uuid.NAMESPACE_DNS, email.lower())),
            email=email,
            full_name=full_name,
            access_token="local-dev-token",
        )

    def login(self, email: str, password: str) -> AuthResult:
        if not email or not password:
            return AuthResult(success=False, error="Email and password are required.")

        if self._client:
            try:
                res = self._client.auth.sign_in_with_password(
                    {"email": email, "password": password}
                )
                user = res.user
                session = res.session
                return AuthResult(
                    success=True,
                    user_id=user.id,
                    email=user.email,
                    full_name=(user.user_metadata or {}).get("full_name", email),
                    access_token=session.access_token if session else None,
                )
            except Exception as exc:
                return AuthResult(success=False, error=f"Login failed: {exc}")

        return AuthResult(
            success=True,
            user_id=str(uuid.uuid5(uuid.NAMESPACE_DNS, email.lower())),
            email=email,
            full_name=email.split("@")[0],
            access_token="local-dev-token",
        )

    def send_password_reset(self, email: str) -> AuthResult:
        if "@" not in email:
            return AuthResult(success=False, error="Valid email address is required.")
        if self._client:
            try:
                self._client.auth.reset_password_email(email)
                return AuthResult(success=True, email=email)
            except Exception as exc:
                return AuthResult(success=False, error=str(exc))
        return AuthResult(success=True, email=email)
