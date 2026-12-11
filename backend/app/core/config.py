"""Application configuration loaded from environment variables."""
from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path

from dotenv import load_dotenv

_BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(_BACKEND_DIR / ".env")
load_dotenv(_BACKEND_DIR.parent / ".env")


def _normalize_origins(*raw_values: str) -> tuple[str, ...]:
    cleaned: list[str] = []
    for raw in raw_values:
        for item in raw.split(","):
            origin = item.strip().rstrip("/")
            if origin and origin not in cleaned:
                cleaned.append(origin)
    return tuple(cleaned) or ("http://localhost:5173",)


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the ResQnect API."""

    supabase_url: str
    supabase_secret_key: str
    allowed_origins: tuple[str, ...]
    demo_mode: bool
    openrouteservice_api_key: str
    nasa_firms_map_key: str


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Read and cache environment settings without failing at import time."""
    origins = _normalize_origins(
        os.getenv("ALLOWED_ORIGINS", "http://localhost:5173"),
        os.getenv("FRONTEND_ORIGIN", ""),
    )
    secret_key = (
        os.getenv("SUPABASE_SECRET_KEY")
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    ).strip()
    demo_mode = os.getenv("DEMO_MODE", "false").strip().lower() in ("1", "true", "yes", "on")
    return Settings(
        supabase_url=os.getenv("SUPABASE_URL", "").strip().rstrip("/"),
        supabase_secret_key=secret_key,
        allowed_origins=origins,
        demo_mode=demo_mode,
        openrouteservice_api_key=os.getenv("OPENROUTESERVICE_API_KEY", "").strip(),
        nasa_firms_map_key=os.getenv("NASA_FIRMS_MAP_KEY", "").strip(),
    )
