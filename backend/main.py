"""FastAPI application entrypoint for ResQnect."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from routes.demo import router as demo_router
from routes.inventory import router as inventory_router
from routes.optimization import router as optimization_router
from routes.requirements import router as requirements_router
from routes.shipments import router as shipments_router
from routes.transfers import router as transfers_router

app = FastAPI(title="ResQnect API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(get_settings().allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["system"])
def health() -> dict[str, object]:
    """Public wake-up and deployment health probe."""
    return {"ok": True, "status": "healthy"}


app.include_router(requirements_router)
app.include_router(inventory_router)
app.include_router(shipments_router)
app.include_router(transfers_router)
app.include_router(optimization_router)
app.include_router(demo_router)
