import pytest
from fastapi.testclient import TestClient

from app.database import database
from app.services import hindsight
from app.main import app


@pytest.fixture
def api(tmp_path, monkeypatch, signed_in):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "test.db")

    writes = []

    async def fake(endpoint, payload):
        if endpoint == "memories/recall":
            return {"results": [{"text": "Review pricing"}]}

        if endpoint == "reflect":
            return {"text": "Renegotiate"}

        assert endpoint == "memories"
        writes.append(payload)

        return {"success": True}

    monkeypatch.setattr(hindsight, "hindsight_request", fake)

    with TestClient(app) as client:
        signed_in(client)
        yield client, writes


project = {
    "client": "Demo",
    "description": "Extra scope",
    "revenue": 600000,
    "base_cost": 420000,
    "additional_cost": 100000,
}


@pytest.mark.parametrize(
    "path",
    [
        "health",
        "dashboard",
        "decisions",
        "risks",
        "learning/stats",
    ],
)
def test_read(api, path):
    response = api[0].get("/api/" + path)
    assert response.status_code == 200


def test_finance(api):
    post = api[0].post
    url = "/api/financial-analysis"

    result = post(url, json=project)

    assert result.json()["revised_profit"] == 80000

    invalid = dict(project, revenue=0)

    assert post(url, json=invalid).status_code == 422


def test_workflow(api):
    client, writes = api
    post = client.post

    search = post(
        "/api/memory/search",
        json={"query": "pricing"},
    )

    assert search.json()["count"] == 1

    analysis = post("/api/analyze", json=project)

    key = analysis.json()["decision_id"]

    url = f"/api/decisions/{key}"
    sync = f"/api/learning/sync/{key}"

    assert post(sync).status_code == 400
    assert not writes

    outcome = {
        "management_decision": "RENEGOTIATED",
        "actual_revenue": 700000,
        "actual_cost": 520000,
        "lessons_learned": "Revise pricing first",
    }

    result = post(url + "/outcome", json=outcome)

    assert result.json()["actual_profit"] == 180000

    duplicate = post(url + "/outcome", json=outcome)

    assert duplicate.status_code == 409

    for _ in range(2):
        assert post(sync).json()["success"] is True

    assert len(writes) == 1

    decision = client.get(url).json()

    assert decision["memory_synced"] == 1
