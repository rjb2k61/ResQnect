"""Equity-first relief allocation and surplus redistribution solver."""
from app.optimization.allocation import SCALE, allocate, distance_costs, format_reason, km

__all__ = ["SCALE", "allocate", "distance_costs", "format_reason", "km"]
