import httpx
import pytest

from fastapi.testclient import TestClient

from app.database import database
from app.services import hindsight
from app.main import app


PROJECT = {
    "client": "Reliability Test",
    "description": "Additional project requirements",
    "revenue": 600000,
    "base_cost": 420000,
    "additional_cost": 100000,
    "additional_fee": 0,
}


@pytest.fixture
def client(tmp_path, monkeypatch, signed_in):

    monkeypatch.setattr(
        database,
        "DB_PATH",
        tmp_path / "reliability.db",
    )

    monkeypatch.setattr(
        hindsight,
        "API_KEY",
        "offline-test-key",
    )

    async def block_network(self, *args, **kwargs):
        raise AssertionError("Unexpected external request")

    monkeypatch.setattr(
        httpx.AsyncClient,
        "post",
        block_network,
    )

    with TestClient(app) as test_client:
        signed_in(test_client)
        yield test_client


def test_homepage(client):
    response = client.get("/")
    assert response.status_code == 200


def test_unknown_decision(client):
    response = client.get("/api/decisions/unknown-id")
    assert response.status_code == 404


def test_unknown_learning_decision(client):
    response = client.post("/api/learning/sync/unknown-id")
    assert response.status_code == 400


def test_unknown_outcome(client):
    response = client.post(
        "/api/decisions/unknown-id/outcome",
        json={
            "management_decision": "APPROVED",
            "actual_revenue": 600000,
            "actual_cost": 420000,
            "lessons_learned": "Review pricing first",
        },
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("revenue", 0),
        ("revenue", -100),
        ("base_cost", -10),
        ("additional_cost", -500),
        ("additional_fee", -100),
        ("client", ""),
        ("description", ""),
        ("revenue", "600000"),
        ("revenue", True),
        ("revenue", 10**13),
    ],
)
def test_invalid_financial_input(client, field, value):
    payload = PROJECT.copy()
    payload[field] = value

    response = client.post(
        "/api/financial-analysis",
        json=payload,
    )

    assert response.status_code == 422


def test_empty_memory_query(client):
    response = client.post(
        "/api/memory/search",
        json={"query": ""},
    )
    assert response.status_code == 422


def test_missing_api_key(client, monkeypatch):
    monkeypatch.setattr(hindsight, "API_KEY", "")

    response = client.post(
        "/api/memory/search",
        json={"query": "Pricing policy"},
    )

    assert response.status_code == 502


def test_hindsight_timeout(client, monkeypatch):

    async def timeout(self, *args, **kwargs):
        raise httpx.ReadTimeout("Simulated timeout")

    monkeypatch.setattr(httpx.AsyncClient, "post", timeout)

    response = client.post(
        "/api/analyze",
        json=PROJECT,
    )

    assert response.status_code == 504


def test_hindsight_server_error(client, monkeypatch):

    async def server_error(self, url, **kwargs):
        return httpx.Response(
            503,
            request=httpx.Request("POST", url),
            json={"error": "Service unavailable"},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", server_error)

    response = client.post(
        "/api/analyze",
        json=PROJECT,
    )

    assert response.status_code == 502


def test_memory_connection_failure(client, monkeypatch):

    async def failure(self, *args, **kwargs):
        raise httpx.ConnectError("Connection failed")

    monkeypatch.setattr(httpx.AsyncClient, "post", failure)

    response = client.post(
        "/api/memory/search",
        json={"query": "Previous decisions"},
    )

    assert response.status_code == 502


def test_invalid_hindsight_json(client, monkeypatch):

    async def invalid_json(self, url, **kwargs):
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            content=b"invalid-json",
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", invalid_json)

    response = client.post(
        "/api/memory/search",
        json={"query": "Decision history"},
    )

    assert response.status_code == 502


def test_empty_ai_recommendation(client, monkeypatch):

    async def empty_response(self, url, **kwargs):
        data = {"results": []} if url.endswith("memories/recall") else {"text": ""}

        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json=data,
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", empty_response)

    response = client.post(
        "/api/analyze",
        json=PROJECT,
    )

    assert response.status_code == 502


def test_hindsight_request_success(client, monkeypatch):

    async def success(self, url, **kwargs):

        assert url.endswith("/memories/recall")

        assert kwargs["headers"]["Authorization"] == ("Bearer offline-test-key")

        assert kwargs["json"]["query"] == "Pricing"

        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"results": [{"text": "Previous pricing policy"}]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", success)

    response = client.post(
        "/api/memory/search",
        json={"query": "Pricing"},
    )

    assert response.status_code == 200
    assert response.json()["count"] == 1
