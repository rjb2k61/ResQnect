"""Pydantic request schemas for ResQnect API endpoints."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class RequirementUpdate(BaseModel):
    """Payload to update village requirements and optional village status fields."""

    resource_id: str = Field(min_length=1)
    required_qty: int = Field(ge=0)
    available_qty: int = Field(ge=0)
    affected_population: int | None = Field(default=None, ge=0)
    severity: float | None = Field(default=None, ge=0, le=1)
    vulnerability: float | None = Field(default=None, ge=0, le=1)
    accessible: bool | None = None


class InventoryUpdate(BaseModel):
    """Payload for an NGO to update its available stock for a resource."""

    resource_id: str = Field(min_length=1)
    available_qty: int = Field(ge=0)


class ShipmentCreate(BaseModel):
    """Payload to atomically reserve a shipment to a village."""

    village_id: str = Field(min_length=1)
    resource_id: str = Field(min_length=1)
    quantity: int = Field(gt=0)
    eta: datetime | None = None
    ngo_id: str | None = None


class TransferCreate(BaseModel):
    """Payload for government approval of a surplus village-to-village transfer."""

    source_village_id: str = Field(min_length=1)
    destination_village_id: str = Field(min_length=1)
    resource_id: str = Field(min_length=1)
    quantity: int = Field(gt=0)
    reason: str | None = None

    @model_validator(mode="after")
    def _reject_self_transfer(self) -> "TransferCreate":
        if self.source_village_id == self.destination_village_id:
            raise ValueError("source_village_id and destination_village_id must differ")
        return self


class OptimizeRequest(BaseModel):
    """Payload to compute allocation or redistribution recommendations."""

    resource_id: str = Field(min_length=1)


class LatLonPoint(BaseModel):
    """Geographic coordinate pair."""

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class RouteRequest(BaseModel):
    """Payload to compute a relief route between two coordinates."""

    origin: LatLonPoint
    destination: LatLonPoint
    profile: Literal["driving-car", "driving-hgv"] = "driving-car"


class MlPredictRequest(BaseModel):
    """Payload to run ML blackout flood impact and demand predictions."""

    village_id: str | None = None
    override_rain_7d_mm: float | None = Field(default=None, ge=0, le=1000)


class MlApplyEstimateRequest(BaseModel):
    """Payload for government control to apply an approved ML baseline estimate."""

    village_id: str = Field(min_length=1)
    resource_id: str = Field(min_length=1)
    required_qty: int = Field(ge=0)
    available_qty: int = Field(ge=0)
    affected_population: int | None = Field(default=None, ge=0)
    severity: float | None = Field(default=None, ge=0, le=1)
    accessible: bool | None = None
