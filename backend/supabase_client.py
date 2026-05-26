from __future__ import annotations

from supabase import Client, create_client

from backend.config import Config

_client: Client | None = None


def get_supabase() -> Client:
    global _client

    if _client is None:
        Config.validate()
        _client = create_client(Config.SUPABASE_URL, Config.SUPABASE_SERVICE_ROLE_KEY)

    return _client

