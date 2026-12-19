import httpx
import pytest

import app.main as main
from app.database import database
from app.services import learning

from test_api_v4 import api, project


def test_homepage_fallback(api, monkeypatch, tmp_path):
    client, _ = api

    monkeypatch.setattr(
        main,
        "TEMPLATE_DIR",
        tmp_path / "missing_templates",
    )

    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["application"] == "CogniVault"


def test_negative_outcome_database(api):
    with pytest.raises(ValueError):
        database.save_outcome(
            "invalid-decision",
            "APPROVED",
            -100,
            100,
            "Invalid financial amounts",
        )


def test_risk_distribution(api, monkeypatch):
    client, _ = api

    records = [
        {"id": "1", "risk_level": "LOW"},
        {"id": "2", "risk_level": "MEDIUM"},
        {"id": "3", "risk_level": "HIGH"},
        {"id": "4", "risk_level": "CRITICAL"},
        {"id": "5", "risk_level": "HIGH"},
    ]

    monkeypatch.setattr(
        main,
        "get_all_decisions",
        lambda: records,
    )

    response = client.get("/api/risks")

    assert response.status_code == 200

    data = response.json()

    assert data["total_decisions"] == 5
    assert data["distribution"]["LOW"] == 1
    assert data["distribution"]["MEDIUM"] == 1
    assert data["distribution"]["HIGH"] == 2
    assert data["distribution"]["CRITICAL"] == 1
    assert len(data["high_risk_projects"]) == 3


@pytest.fixture
def completed_decision(api):
    client, _ = api

    response = client.post(
        "/api/analyze",
        json=project,
    )

    assert response.status_code == 200

    key = response.json()["decision_id"]

    response = client.post(
        f"/api/decisions/{key}/outcome",
        json={
            "management_decision": "RENEGOTIATED",
            "actual_revenue": 700000,
            "actual_cost": 520000,
            "lessons_learned": "Always revise pricing",
        },
    )

    assert response.status_code == 200

    return client, key


def test_sync_connection_failure(completed_decision, monkeypatch):
    client, key = completed_decision

    async def failure(*args, **kwargs):
        raise httpx.ConnectError("Simulated failure")

    monkeypatch.setattr(
        learning,
        "retain_memory",
        failure,
    )

    response = client.post(f"/api/learning/sync/{key}")

    assert response.status_code == 502

    decision = client.get(f"/api/decisions/{key}").json()

    assert decision["memory_synced"] == 0


def test_rejected_memory(completed_decision, monkeypatch):
    client, key = completed_decision

    async def rejection(*args, **kwargs):
        return {"success": False}

    monkeypatch.setattr(
        learning,
        "retain_memory",
        rejection,
    )

    response = client.post(f"/api/learning/sync/{key}")

    assert response.status_code in (400, 502)

    decision = client.get(f"/api/decisions/{key}").json()

    assert decision["memory_synced"] == 0


def test_invalid_memory_response(completed_decision, monkeypatch):
    client, key = completed_decision

    async def invalid(*args, **kwargs):
        return ["unexpected", "response"]

    monkeypatch.setattr(
        learning,
        "retain_memory",
        invalid,
    )

    response = client.post(f"/api/learning/sync/{key}")

    assert response.status_code in (400, 502)

    decision = client.get(f"/api/decisions/{key}").json()

    assert decision["memory_synced"] == 0


def test_memory_retry_after_failure(completed_decision, monkeypatch):
    client, key = completed_decision

    attempts = []

    async def retry(*args, **kwargs):
        attempts.append(1)

        if len(attempts) == 1:
            raise httpx.ConnectError("Temporary network failure")

        return {"success": True}

    monkeypatch.setattr(
        learning,
        "retain_memory",
        retry,
    )

    url = f"/api/learning/sync/{key}"

    first = client.post(url)

    assert first.status_code == 502

    second = client.post(url)

    assert second.status_code == 200
    assert second.json()["success"] is True

    decision = client.get(f"/api/decisions/{key}").json()

    assert decision["memory_synced"] == 1

    third = client.post(url)

    assert third.status_code == 200
    assert len(attempts) == 2
