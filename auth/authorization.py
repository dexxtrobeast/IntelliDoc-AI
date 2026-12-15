"""Server-side authorization helpers."""

from __future__ import annotations

from typing import Any


def require_authenticated_user(session_state: Any) -> str:
    """Verify and return the authenticated user's UUID from session state."""
    user = session_state.get("auth_user") if isinstance(session_state, dict) else getattr(session_state, "auth_user", None)
    if not user or not user.get("user_id"):
        raise PermissionError("Authentication required.")
    return str(user["user_id"])
