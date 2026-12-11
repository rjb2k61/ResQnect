"""Supabase client factory using the backend secret key."""
from functools import lru_cache

from supabase import Client, create_client

from app.core.config import get_settings


@lru_cache(maxsize=1)
def _cached_client(url: str, key: str) -> Client:
    return create_client(url, key)


def get_supabase() -> Client:
    """Return a cached Supabase client configured with the secret key."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_secret_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) must be set."
        )
    return _cached_client(settings.supabase_url, settings.supabase_secret_key)
