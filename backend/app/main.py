"""FastAPI application factory and entrypoint for ResQnect."""
from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
from postgrest.exceptions import APIError

from app.core.config import get_settings
from app.core.db import get_supabase
from app.routers.compat import router as compat_router
from app.routers.demo import router as demo_router
from app.routers.intelligence import router as intelligence_router
from app.routers.inventory import router as inventory_router
from app.routers.optimization import router as optimization_router
from app.routers.predictions import router as predictions_router
from app.routers.requirements import router as requirements_router
from app.routers.shipments import router as shipments_router
from app.routers.transfers import router as transfers_router

settings = get_settings()

app = FastAPI(title="ResQnect API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials="*" not in settings.allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(APIError)
def handle_postgrest_error(_request: Request, exc: APIError) -> JSONResponse:
    """Return structured 502 error when Supabase PostgREST rejects a query or RPC."""
    return JSONResponse(
        status_code=502,
        content={
            "detail": {
                "reason": "DATABASE_ERROR",
                "message": getattr(exc, "message", str(exc)),
                "code": getattr(exc, "code", None),
            }
        },
    )


@app.exception_handler(httpx.HTTPError)
def handle_httpx_error(_request: Request, exc: httpx.HTTPError) -> JSONResponse:
    """Return structured 503 error when upstream Supabase HTTP transport fails."""
    return JSONResponse(
        status_code=503,
        content={
            "detail": {
                "reason": "UPSTREAM_UNAVAILABLE",
                "message": str(exc) or "Upstream Supabase service unavailable.",
            }
        },
    )


@app.exception_handler(RuntimeError)
def handle_runtime_error(_request: Request, exc: RuntimeError) -> JSONResponse:
    """Return structured 503 error for missing runtime configuration."""
    return JSONResponse(
        status_code=503,
        content={
            "detail": {
                "reason": "SERVICE_MISCONFIGURED",
                "message": str(exc),
            }
        },
    )


@app.get("/health", tags=["system"])
def health(check_db: bool = Query(default=False)) -> JSONResponse:
    """Public wake-up and deployment health probe (optionally checks Supabase)."""
    if not check_db:
        return JSONResponse(status_code=200, content={"ok": True, "status": "healthy"})

    try:
        sb_factory = app.dependency_overrides.get(get_supabase, get_supabase)
        sb = sb_factory()
        sb.table("resources").select("id").limit(1).execute()
        return JSONResponse(
            status_code=200,
            content={"ok": True, "status": "healthy", "db": "connected"},
        )
    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={"ok": False, "status": "degraded", "db": "error", "message": str(exc)},
        )


app.include_router(requirements_router)
app.include_router(inventory_router)
app.include_router(shipments_router)
app.include_router(transfers_router)
app.include_router(optimization_router)
app.include_router(demo_router)
app.include_router(intelligence_router)
app.include_router(compat_router)
app.include_router(predictions_router)
