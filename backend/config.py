"""Application configuration loaded from environment variables."""
from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path

from dotenv import load_dotenv

_BASE_DIR = Path(__file__).resolve().parent
load_dotenv(_BASE_DIR / ".env")
load_dotenv(_BASE_DIR.parent / ".env")


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the ResQnect API."""

    supabase_url: str
    supabase_secret_key: str
    allowed_origins: tuple[str, ...]
    demo_mode: bool


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Read and cache environment settings without failing at import time."""
    raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    origins = tuple(o.strip() for o in raw_origins.split(",") if o.strip()) or ("http://localhost:5173",)
    secret_key = (
        os.getenv("SUPABASE_SECRET_KEY")
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    ).strip()
    demo_mode = os.getenv("DEMO_MODE", "false").strip().lower() in ("1", "true", "yes", "on")
    return Settings(
        supabase_url=os.getenv("SUPABASE_URL", "").strip(),
        supabase_secret_key=secret_key,
        allowed_origins=origins,
        demo_mode=demo_mode,
    )
