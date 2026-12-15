"""Supabase client factory."""

from __future__ import annotations

from typing import Optional
from supabase import Client, create_client

from config import config


def get_supabase_client(access_token: Optional[str] = None) -> Optional[Client]:
    """Return an authenticated Supabase client using the anon key + user JWT."""
    if not config.is_supabase_configured:
        return None
    client = create_client(config.supabase_url, config.supabase_anon_key)
    if access_token:
        client.postgrest.auth(access_token)
    return client
