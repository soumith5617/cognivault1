import asyncio
import pytest
from app.services.runtime import Recall, select_evidence
from test_api_v4 import api, project
from test_edge_cases_v4 import completed_decision


@pytest.mark.asyncio
async def test_parallel_search():
    service = Recall()
    calls = []
    async def load():
        calls.append(1)
        await asyncio.sleep(0.01)
        return {"results":[{"text":"test"}]}
    rows = await asyncio.gather(*(service.get("abc",load) for _ in range(12)))
    assert len(calls)==1 and sum(x[1]=="hit" for x in rows)==11
    rows[0][0]["results"].clear()
    assert (await service.get("abc",load))[0]["results"]


@pytest.mark.asyncio
async def test_stale_inflight():
    service=Recall()
    async def load():
        service.clear()
        return {"results":[1]}
    await service.get("a",load)
    assert not service.cache


@pytest.mark.asyncio
async def test_failures_not_cached():
    service=Recall()
    async def load():
        raise ValueError("no results")
    with pytest.raises(ValueError):
        await service.get("q",load)
    assert not service.cache


@pytest.mark.asyncio
async def test_expiry():
    service=Recall(ttl=0)
    async def load():
        return {"results":[1]}
    await service.get("q",load)
    assert (await service.get("q",load))[1]=="miss"


@pytest.mark.asyncio
async def test_limit():
    service=Recall(capacity=2)
    async def load():
        return {"results":[1]}
    for key in ["a","b","c"]:
        await service.get(key,load)
    assert list(service.cache)==["b","c"]


def test_cache_timing_and_refresh(api):
    client,_=api
    for refresh,expected in [(False,"miss"),(False,"hit"),(True,"miss")]:
        r=client.post("/api/memory/search",json={"query":"demo","refresh":refresh})
        assert r.headers["X-CV-Cache"]==expected
        assert "app;dur=" in r.headers["Server-Timing"]


def test_clear_after_submission(completed_decision):
    client,key=completed_decision
    search=lambda:client.post("/api/memory/search",json={"query":"demo"}).headers["X-CV-Cache"]
    assert search()=="miss" and search()=="hit"
    assert client.post("/api/learning/sync/"+key).status_code==200
    assert search()=="miss"


def test_analysis_bypasses_search_cache(api,monkeypatch):
    from app.services import hindsight
    client,_=api
    calls=[]
    async def fake(endpoint,payload):
        calls.append(endpoint)
        return {"results":[{"text":"Pricing"}]} if endpoint=="memories/recall" else {"text":"Review"}
    monkeypatch.setattr(hindsight,"hindsight_request",fake)
    for _ in range(2):
        assert client.post("/api/analyze",json=project).status_code==200
    assert calls==["memories/recall","reflect"]*2


def test_evidence_diversity():
    rows=[{"source":"a"} for _ in range(9)]+[{"source":"b"}]
    assert select_evidence(rows,4)[-1]["source"]=="b"
    assert not select_evidence([{"match_reason":"Hindsight recall"}])


def test_pool_reuse(api,monkeypatch):
    import httpx
    from app.services import hindsight
    from app.services.runtime import active
    client,_=api
    seen=[]
    async def fake(endpoint,payload):
        seen.append(active.get())
        return {"results":[{"text":"test"}]}
    monkeypatch.setattr(hindsight,"hindsight_request",fake)
    for q in ["a","b"]:
        client.post("/api/memory/search",json={"query":q})
    assert isinstance(seen[0],httpx.AsyncClient) and seen[0] is seen[1]
