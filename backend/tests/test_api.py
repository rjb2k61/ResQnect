"""FastAPI endpoint tests with an in-memory Supabase stub."""
from copy import deepcopy
from pathlib import Path
import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
import httpx
from postgrest.exceptions import APIError
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import _normalize_origins, get_settings
from app.core.db import get_supabase
from main import app


class FakeResponse:
    def __init__(self, data):
        self.data = data


class FakeQuery:
    def __init__(self, db, table_name: str):
        self.db = db
        self.table_name = table_name
        self._op = "select"
        self._filters = []
        self._order = None
        self._limit = None

    def select(self, _cols: str = "*"):
        self._op = "select"
        return self

    def eq(self, col: str, val):
        self._filters.append(("eq", col, val))
        return self

    def gt(self, col: str, val):
        self._filters.append(("gt", col, val))
        return self

    def neq(self, col: str, val):
        self._filters.append(("neq", col, val))
        return self

    def order(self, col: str, desc: bool = False):
        self._order = (col, desc)
        return self

    def limit(self, count: int):
        self._limit = count
        return self

    def _matches(self, row: dict) -> bool:
        for op, col, val in self._filters:
            cur = row.get(col)
            if op == "eq" and cur != val:
                return False
            if op == "gt" and not (cur is not None and cur > val):
                return False
            if op == "neq" and cur == val:
                return False
        return True

    def execute(self) -> FakeResponse:
        rows = self.db.tables.setdefault(self.table_name, [])
        if self._op == "select":
            matched = [deepcopy(r) for r in rows if self._matches(r)]
            if self._order:
                col, desc = self._order
                matched.sort(key=lambda r: r.get(col, 0), reverse=desc)
            if self._limit is not None:
                matched = matched[: self._limit]
            return FakeResponse(matched)
        raise AssertionError(f"Unsupported op: {self._op}")


class FakeRpcCall:
    def __init__(self, result):
        self._result = result

    def execute(self) -> FakeResponse:
        if isinstance(self._result, Exception):
            raise self._result
        return FakeResponse(deepcopy(self._result))


class FakeAuth:
    def __init__(self, tokens: dict[str, str]):
        self._tokens = tokens

    def get_user(self, token: str):
        uid = self._tokens.get(token)
        if not uid:
            raise ValueError("invalid token")
        return SimpleNamespace(user=SimpleNamespace(id=uid))


class FakeSupabase:
    def __init__(self):
        self.tokens = {
            "tok-gov": "uid-gov",
            "tok-alpha": "uid-alpha",
            "tok-beta": "uid-beta",
            "tok-repd": "uid-repd",
            "tok-unverified": "uid-unverified",
        }
        self.auth = FakeAuth(self.tokens)
        self.rpc_calls: list[tuple[str, dict]] = []
        self.rpc_handlers: dict[str, callable] = {}
        self.tables = {
            "profiles": [
                {"id": "uid-gov", "full_name": "Gov", "role": "government", "ngo_id": None, "village_id": None, "verified": True},
                {"id": "uid-alpha", "full_name": "Alpha", "role": "ngo", "ngo_id": "ngo-alpha", "village_id": None, "verified": True},
                {"id": "uid-beta", "full_name": "Beta", "role": "ngo", "ngo_id": "ngo-beta", "village_id": None, "verified": True},
                {"id": "uid-repd", "full_name": "Rep D", "role": "village_rep", "ngo_id": None, "village_id": "village-d", "verified": True},
                {"id": "uid-unverified", "full_name": "New", "role": "ngo", "ngo_id": "ngo-alpha", "village_id": None, "verified": False},
            ],
            "resources": [
                {"id": "food", "name": "Food packets", "unit": "packets"},
                {"id": "water", "name": "Drinking water", "unit": "litres"},
            ],
            "ngos": [
                {"id": "ngo-alpha", "name": "Alpha Relief Trust", "latitude": 26.14, "longitude": 92.36},
                {"id": "ngo-beta", "name": "Beta Humanitarian Aid", "latitude": 26.22, "longitude": 92.50},
                {"id": "ngo-gamma", "name": "Gamma Community Relief", "latitude": 26.26, "longitude": 92.25},
            ],
            "villages": [
                {"id": "village-a", "name": "Village A", "population": 2000, "affected_population": 1000, "accessible": True, "latitude": 26.18, "longitude": 92.42},
                {"id": "village-b", "name": "Village B", "population": 1800, "affected_population": 800, "accessible": True, "latitude": 26.27, "longitude": 92.28},
                {"id": "village-c", "name": "Village C", "population": 2500, "affected_population": 1500, "accessible": True, "latitude": 26.24, "longitude": 92.31},
                {"id": "village-d", "name": "Village D", "population": 1200, "affected_population": 1000, "accessible": True, "latitude": 26.15, "longitude": 92.38},
                {"id": "village-e", "name": "Village E", "population": 900, "affected_population": 700, "accessible": True, "latitude": 26.20, "longitude": 92.47},
                {"id": "village-f", "name": "Village F (Cut Off)", "population": 500, "affected_population": 500, "accessible": False, "latitude": 26.30, "longitude": 92.55},
            ],
            "inventory": [
                {"ngo_id": "ngo-alpha", "resource_id": "food", "available_qty": 300},
                {"ngo_id": "ngo-beta", "resource_id": "food", "available_qty": 200},
                {"ngo_id": "ngo-gamma", "resource_id": "food", "available_qty": 400},
            ],
            "village_resource_status": [
                {"village_id": "village-a", "village_name": "Village A", "resource_id": "food", "required_qty": 500, "available_qty": 1000, "incoming_qty": 0, "shortage_qty": 0, "surplus_qty": 500, "uncommitted_qty": 0},
                {"village_id": "village-b", "village_name": "Village B", "resource_id": "food", "required_qty": 400, "available_qty": 800, "incoming_qty": 0, "shortage_qty": 0, "surplus_qty": 400, "uncommitted_qty": 0},
                {"village_id": "village-c", "village_name": "Village C", "resource_id": "food", "required_qty": 600, "available_qty": 200, "incoming_qty": 0, "shortage_qty": 400, "surplus_qty": 0, "uncommitted_qty": 400},
                {"village_id": "village-d", "village_name": "Village D", "resource_id": "food", "required_qty": 300, "available_qty": 0, "incoming_qty": 0, "shortage_qty": 300, "surplus_qty": 0, "uncommitted_qty": 300},
                {"village_id": "village-e", "village_name": "Village E", "resource_id": "food", "required_qty": 200, "available_qty": 0, "incoming_qty": 0, "shortage_qty": 200, "surplus_qty": 0, "uncommitted_qty": 200},
                {"village_id": "village-f", "village_name": "Village F (Cut Off)", "resource_id": "food", "required_qty": 500, "available_qty": 0, "incoming_qty": 0, "shortage_qty": 500, "surplus_qty": 0, "uncommitted_qty": 500},
            ],
            "village_priority": [
                {"village_id": "village-a", "village_name": "Village A", "resource_id": "food", "accessible": True, "uncommitted_qty": 0, "score": 0.0, "band": "sufficient"},
                {"village_id": "village-b", "village_name": "Village B", "resource_id": "food", "accessible": True, "uncommitted_qty": 0, "score": 0.0, "band": "sufficient"},
                {"village_id": "village-c", "village_name": "Village C", "resource_id": "food", "accessible": True, "uncommitted_qty": 400, "score": 69.2, "band": "high"},
                {"village_id": "village-d", "village_name": "Village D", "resource_id": "food", "accessible": True, "uncommitted_qty": 300, "score": 91.5, "band": "critical"},
                {"village_id": "village-e", "village_name": "Village E", "resource_id": "food", "accessible": True, "uncommitted_qty": 200, "score": 87.0, "band": "critical"},
                {"village_id": "village-f", "village_name": "Village F (Cut Off)", "resource_id": "food", "accessible": False, "uncommitted_qty": 500, "score": 95.0, "band": "critical"},
            ],
        }

    def table(self, name: str) -> FakeQuery:
        return FakeQuery(self, name)

    def rpc(self, fn_name: str, params: dict) -> FakeRpcCall:
        self.rpc_calls.append((fn_name, deepcopy(params)))
        handler = self.rpc_handlers.get(fn_name)
        if handler is None:
            return FakeRpcCall({"ok": True})
        return FakeRpcCall(handler(params))


@pytest.fixture()
def fake_sb():
    sb = FakeSupabase()
    app.dependency_overrides[get_supabase] = lambda: sb
    yield sb
    app.dependency_overrides.clear()


@pytest.fixture()
def client(fake_sb):
    return TestClient(app)


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_origin_normalization_and_health_check(client):
    assert _normalize_origins("https://app.vercel.app/, http://localhost:5173/ , ") == (
        "https://app.vercel.app",
        "http://localhost:5173",
    )

    res = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert res.status_code == 200
    assert res.json() == {"ok": True, "status": "healthy"}
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"

    db_res = client.get("/health?check_db=true")
    assert db_res.status_code == 200
    assert db_res.json() == {"ok": True, "status": "healthy", "db": "connected"}


def test_auth_and_role_guards(client):
    assert client.put("/inventory", json={"resource_id": "food", "available_qty": 10}).status_code == 401
    assert (
        client.put(
            "/inventory",
            headers=auth_header("bad-token"),
            json={"resource_id": "food", "available_qty": 10},
        ).status_code
        == 401
    )
    assert (
        client.put(
            "/inventory",
            headers=auth_header("tok-unverified"),
            json={"resource_id": "food", "available_qty": 10},
        ).status_code
        == 403
    )
    assert (
        client.put(
            "/inventory",
            headers=auth_header("tok-repd"),
            json={"resource_id": "food", "available_qty": 10},
        ).status_code
        == 403
    )


def test_requirements_update_via_rpc_and_validation(client, fake_sb):
    # Rep D cannot update Village C
    res = client.put(
        "/villages/village-c/requirements",
        headers=auth_header("tok-repd"),
        json={"resource_id": "food", "required_qty": 650, "available_qty": 200},
    )
    assert res.status_code == 403

    # RPC rejects affected_population > population
    fake_sb.rpc_handlers["update_village_requirements"] = lambda _p: {
        "ok": False,
        "reason": "INVALID_AFFECTED_POPULATION",
        "population": 1200,
    }
    res = client.put(
        "/villages/village-d/requirements",
        headers=auth_header("tok-repd"),
        json={
            "resource_id": "food",
            "required_qty": 300,
            "available_qty": 0,
            "affected_population": 1300,
        },
    )
    assert res.status_code == 400
    assert res.json()["detail"]["reason"] == "INVALID_AFFECTED_POPULATION"

    # Valid update delegates atomically to RPC
    fake_sb.rpc_handlers["update_village_requirements"] = lambda p: {
        "ok": True,
        "village_id": p["p_village_id"],
        "resource_id": p["p_resource_id"],
        "requirement": {
            "village_id": p["p_village_id"],
            "resource_id": p["p_resource_id"],
            "required_qty": p["p_required_qty"],
            "available_qty": p["p_available_qty"],
            "incoming_qty": 0,
        },
    }
    res = client.put(
        "/villages/village-d/requirements",
        headers=auth_header("tok-repd"),
        json={
            "resource_id": "food",
            "required_qty": 350,
            "available_qty": 50,
            "affected_population": 950,
        },
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True
    fn, params = fake_sb.rpc_calls[-1]
    assert fn == "update_village_requirements"
    assert params["p_required_qty"] == 350
    assert "incoming_qty" not in params


def test_inventory_update_via_rpc(client, fake_sb):
    fake_sb.rpc_handlers["update_ngo_inventory"] = lambda p: {
        "ok": True,
        "ngo_id": p["p_ngo_id"],
        "resource_id": p["p_resource_id"],
        "available_qty": p["p_available_qty"],
    }
    res = client.put(
        "/inventory",
        headers=auth_header("tok-alpha"),
        json={"resource_id": "food", "available_qty": 450},
    )
    assert res.status_code == 200
    assert res.json()["ngo_id"] == "ngo-alpha"
    assert res.json()["available_qty"] == 450
    assert fake_sb.rpc_calls[-1][0] == "update_ngo_inventory"


def test_shipments_reserve_block_with_accessible_alternatives_and_lifecycle(client, fake_sb):
    # Spoofing another ngo_id is blocked
    res = client.post(
        "/shipments",
        headers=auth_header("tok-beta"),
        json={"ngo_id": "ngo-alpha", "village_id": "village-d", "resource_id": "food", "quantity": 100},
    )
    assert res.status_code == 403

    # Happy path reservation
    fake_sb.rpc_handlers["reserve_shipment"] = lambda _p: {"ok": True, "shipment_id": 1}
    res = client.post(
        "/shipments",
        headers=auth_header("tok-alpha"),
        json={"village_id": "village-d", "resource_id": "food", "quantity": 300},
    )
    assert res.status_code == 200
    assert res.json() == {"ok": True, "shipment_id": 1}

    # Duplicate attempt blocked -> 409 with top-3 accessible alternatives sorted by priority
    fake_sb.rpc_handlers["reserve_shipment"] = lambda _p: {
        "ok": False,
        "reason": "EXCEEDS_UNCOMMITTED_DEMAND",
        "uncommitted": 0,
    }
    res = client.post(
        "/shipments",
        headers=auth_header("tok-beta"),
        json={"village_id": "village-d", "resource_id": "food", "quantity": 200},
    )
    assert res.status_code == 409
    detail = res.json()["detail"]
    assert detail["reason"] == "EXCEEDS_UNCOMMITTED_DEMAND"
    alt_ids = [a["village_id"] for a in detail["alternatives"]]
    assert "village-d" not in alt_ids
    assert "village-f" not in alt_ids  # Inaccessible village must never be suggested
    assert alt_ids == ["village-e", "village-c"]
    assert [a["score"] for a in detail["alternatives"]] == sorted(
        [a["score"] for a in detail["alternatives"]], reverse=True
    )

    # Dispatch, cancel, and confirm (including idempotency & 409)
    fake_sb.rpc_handlers["dispatch_shipment"] = lambda _p: {"ok": True, "already_dispatched": False}
    assert client.patch("/shipments/1/dispatch", headers=auth_header("tok-alpha")).status_code == 200

    fake_sb.rpc_handlers["cancel_shipment"] = lambda _p: {"ok": True, "already_cancelled": False}
    assert client.patch("/shipments/1/cancel", headers=auth_header("tok-gov")).status_code == 200

    fake_sb.rpc_handlers["confirm_delivery"] = lambda _p: {"ok": False, "reason": "NOT_DISPATCHED", "status": "reserved"}
    assert client.patch("/shipments/1/confirm", headers=auth_header("tok-repd")).status_code == 409

    fake_sb.rpc_handlers["confirm_delivery"] = lambda _p: {"ok": True, "already_verified": True}
    res = client.patch("/shipments/1/confirm", headers=auth_header("tok-repd"))
    assert res.status_code == 200
    assert res.json()["already_verified"] is True


def test_allocate_and_redistribute_endpoints(client):
    res = client.post(
        "/allocate",
        headers=auth_header("tok-alpha"),
        json={"resource_id": "food"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["min_coverage_pct"] == 100.0
    triples = {(r["ngo_id"], r["village_id"]): r["qty"] for r in body["recommendations"]}
    assert triples == {
        ("ngo-alpha", "village-d"): 300,
        ("ngo-beta", "village-e"): 200,
        ("ngo-gamma", "village-c"): 400,
    }
    assert all(r["village_id"] != "village-f" for r in body["recommendations"])
    assert all("coverage" in r["reason"] and "km" in r["reason"] for r in body["recommendations"])

    # NGO cannot call /redistribute
    assert (
        client.post("/redistribute", headers=auth_header("tok-alpha"), json={"resource_id": "food"}).status_code
        == 403
    )

    res = client.post(
        "/redistribute",
        headers=auth_header("tok-gov"),
        json={"resource_id": "food"},
    )
    assert res.status_code == 200
    rbody = res.json()
    assert rbody["min_coverage_pct"] == 100.0
    transfers = {
        (r["source_village_id"], r["destination_village_id"]): r["qty"]
        for r in rbody["recommendations"]
    }
    assert transfers == {
        ("village-a", "village-d"): 300,
        ("village-a", "village-e"): 200,
        ("village-b", "village-c"): 400,
    }


def test_transfers_self_loop_rejected_and_demo_reset(client, fake_sb, monkeypatch):
    # Self-loop transfer rejected by Pydantic validator
    res = client.post(
        "/transfers",
        headers=auth_header("tok-gov"),
        json={
            "source_village_id": "village-a",
            "destination_village_id": "village-a",
            "resource_id": "food",
            "quantity": 100,
        },
    )
    assert res.status_code == 422

    fake_sb.rpc_handlers["approve_transfer"] = lambda _p: {"ok": True, "transfer_id": 7}
    res = client.post(
        "/transfers",
        headers=auth_header("tok-gov"),
        json={
            "source_village_id": "village-a",
            "destination_village_id": "village-d",
            "resource_id": "food",
            "quantity": 300,
            "reason": "Surplus redistribution",
        },
    )
    assert res.status_code == 200
    assert res.json() == {"ok": True, "transfer_id": 7}

    fake_sb.rpc_handlers["confirm_transfer"] = lambda _p: {"ok": True, "already_confirmed": False}
    res = client.patch("/transfers/7/confirm", headers=auth_header("tok-repd"))
    assert res.status_code == 200
    assert res.json()["ok"] is True

    # Demo reset blocked when DEMO_MODE=false
    monkeypatch.setenv("DEMO_MODE", "false")
    get_settings.cache_clear()
    res = client.post("/demo/reset", headers=auth_header("tok-gov"))
    assert res.status_code == 403
    assert res.json()["detail"]["reason"] == "DEMO_MODE_DISABLED"

    # Demo reset succeeds when DEMO_MODE=true
    monkeypatch.setenv("DEMO_MODE", "true")
    get_settings.cache_clear()
    fake_sb.rpc_handlers["reset_demo"] = lambda _p: {"ok": True}
    res = client.post("/demo/reset", headers=auth_header("tok-gov"))
    assert res.status_code == 200
    assert res.json() == {"ok": True}
    get_settings.cache_clear()


def test_structured_exception_handlers(client, fake_sb):
    fake_sb.rpc_handlers["reserve_shipment"] = lambda _p: (_ for _ in ()).throw(
        APIError({"message": "relation missing", "code": "42P01"})
    )
    res = client.post(
        "/shipments",
        headers=auth_header("tok-alpha"),
        json={"village_id": "village-d", "resource_id": "food", "quantity": 50},
    )
    assert res.status_code == 502
    assert res.json()["detail"]["reason"] == "DATABASE_ERROR"

    fake_sb.rpc_handlers["reserve_shipment"] = lambda _p: (_ for _ in ()).throw(
        httpx.ConnectError("upstream timeout")
    )
    res = client.post(
        "/shipments",
        headers=auth_header("tok-alpha"),
        json={"village_id": "village-d", "resource_id": "food", "quantity": 50},
    )
    assert res.status_code == 503
    assert res.json()["detail"]["reason"] == "UPSTREAM_UNAVAILABLE"

    # Case-insensitive Bearer scheme & empty/None RPC payload do not crash
    fake_sb.rpc_handlers["reserve_shipment"] = lambda _p: None
    res = client.post(
        "/shipments",
        headers={"Authorization": "bearer tok-alpha"},
        json={"village_id": "village-d", "resource_id": "food", "quantity": 50},
    )
    assert res.status_code == 400
    assert res.json()["detail"]["reason"] == "REQUEST_FAILED"
