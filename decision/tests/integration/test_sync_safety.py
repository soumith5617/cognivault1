import asyncio
import sqlite3
from contextlib import closing
import httpx
import pytest
from test_api_v4 import api
from test_edge_cases_v4 import completed_decision
from app.services import learning, hindsight
from app.database import database


@pytest.mark.parametrize(
    "reply", [{}, {"success": 1}, {"success": "true"}, {"success": None}]
)
def test_unconfirmed(completed_decision, monkeypatch, reply):
    client, key = completed_decision

    async def fake(**kwargs):
        return reply

    monkeypatch.setattr(learning, "retain_memory", fake)
    assert client.post(f"/api/learning/sync/{key}").status_code == 502
    assert not database.get_decision(key)["memory_synced"]


def test_overlap(completed_decision, monkeypatch):
    client, key = completed_decision
    calls = []

    async def submit(**kwargs):
        calls.append(kwargs["document_id"])
        with pytest.raises(learning.SyncBusy):
            await learning.sync_decision_memory(key)
        return {"success": True}

    monkeypatch.setattr(learning, "retain_memory", submit)
    assert client.post(f"/api/learning/sync/{key}").status_code == 200
    assert calls == [f"cognivault-decision-{key}"]


def test_claim_recovery(completed_decision):
    client, key = completed_decision
    url = f"/api/learning/sync/{key}"
    with closing(database.get_connection()) as c, c:
        c.execute("INSERT INTO sync_claims VALUES (?, 'old', 9999999999)", (key,))
    assert client.post(url).status_code == 409
    with closing(database.get_connection()) as c, c:
        c.execute("UPDATE sync_claims SET expires=0")
    assert client.post(url).status_code == 200


@pytest.mark.parametrize(
    "endpoint,data",
    [
        ("reflect", {"text": " "}),
        ("memories/recall", {}),
        ("memories/recall", {"results": [None]}),
        ("reflect", []),
        ("reflect", {"success": False}),
    ],
)
def test_bad_payload(endpoint, data):
    with pytest.raises(hindsight.InvalidResponse):
        hindsight.validate(endpoint, data)


@pytest.mark.parametrize(
    "endpoint,status,count",
    [
        ("memories", 503, 1),
        ("reflect", 503, 1),
        ("memories/recall", 503, 2),
        ("memories/recall", 401, 1),
    ],
)
def test_retries(monkeypatch, endpoint, status, count):
    calls = []

    async def post(self, url, **kwargs):
        calls.append(url)
        return httpx.Response(
            status if len(calls) == 1 else 200,
            request=httpx.Request("POST", url),
            json={"results": []},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    monkeypatch.setattr(hindsight, "API_KEY", "offline")
    request = hindsight.hindsight_request(endpoint, {})
    if count == 1:
        with pytest.raises(httpx.HTTPStatusError):
            asyncio.run(request)
    else:
        assert asyncio.run(request) == {"results": []}
    assert len(calls) == count


def test_storage_down(api, monkeypatch):
    def fail():
        raise sqlite3.OperationalError("private database path")

    monkeypatch.setattr(database, "get_connection", fail)
    response = api[0].get("/api/decisions")
    assert response.status_code == 503
    assert "private" not in response.text


def test_timeout_recovery(completed_decision, monkeypatch):
    client, key = completed_decision

    async def fail(**kwargs):
        raise TimeoutError

    with monkeypatch.context() as patch:
        patch.setattr(learning, "retain_memory", fail)
        assert client.post(f"/api/learning/sync/{key}").status_code == 504
    assert client.post(f"/api/learning/sync/{key}").status_code == 200


@pytest.mark.parametrize("mode", ["empty", "invalid", "search"])
def test_api_fallback(api, monkeypatch, mode):
    from app import main
    from test_api_v4 import project

    async def invalid(*args, **kwargs):
        if mode == "empty":
            return {"ai_recommendation": ""}
        raise ValueError("private detail")

    search = mode == "search"
    monkeypatch.setattr(
        main, "recall_memory" if search else "analyze_decision", invalid
    )
    response = api[0].post(
        "/api/memory/search" if search else "/api/analyze",
        json={"query": "demo"} if search else project,
    )
    assert response.status_code == 502
    assert "private" not in response.text
    assert database.get_all_decisions() == []


def test_outdated_owner(completed_decision, monkeypatch):
    client, key = completed_decision

    async def replaced(**kwargs):
        with closing(database.get_connection()) as c, c:
            c.execute("UPDATE sync_claims SET owner='new' WHERE decision_id=?", (key,))
        return {"success": True}

    monkeypatch.setattr(learning, "retain_memory", replaced)
    assert client.post(f"/api/learning/sync/{key}").status_code == 409
    assert not database.get_decision(key)["memory_synced"]
    with closing(database.get_connection()) as c:
        assert c.execute("SELECT owner FROM sync_claims").fetchone()[0] == "new"
