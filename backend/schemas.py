"""Pydantic request schemas for ResQnect API endpoints."""
from datetime import datetime

from pydantic import BaseModel, Field


class RequirementUpdate(BaseModel):
    """Payload to update village requirements and optional village status fields."""

    resource_id: str
    required_qty: int = Field(ge=0)
    available_qty: int = Field(ge=0)
    affected_population: int | None = Field(default=None, ge=0)
    severity: float | None = Field(default=None, ge=0, le=1)
    vulnerability: float | None = Field(default=None, ge=0, le=1)
    accessible: bool | None = None


class InventoryUpdate(BaseModel):
    """Payload for an NGO to update its available stock for a resource."""

    resource_id: str
    available_qty: int = Field(ge=0)


class ShipmentCreate(BaseModel):
    """Payload to atomically reserve a shipment to a village."""

    village_id: str
    resource_id: str
    quantity: int = Field(gt=0)
    eta: datetime | None = None
    ngo_id: str | None = None


class TransferCreate(BaseModel):
    """Payload for government approval of a surplus village-to-village transfer."""

    source_village_id: str
    destination_village_id: str
    resource_id: str
    quantity: int = Field(gt=0)
    reason: str | None = None


class OptimizeRequest(BaseModel):
    """Payload to compute allocation or redistribution recommendations."""

    resource_id: str
