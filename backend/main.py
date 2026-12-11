"""Uvicorn entrypoint shim preserving `uvicorn main:app`."""
from app.main import app

__all__ = ["app"]
