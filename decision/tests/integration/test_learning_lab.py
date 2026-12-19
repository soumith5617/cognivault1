from test_api_v4 import api, project
from test_edge_cases_v4 import completed_decision
from app import access
from app.services import hindsight
from app.learning_lab import compare, summarize, guidance
import pytest

def row(key,actual=30):
    return dict(id=key,client="Demo",description="Scope change",status="COMPLETED",
        revenue=200,base_cost=100,additional_cost=70,additional_fee=0,
        original_profit=100,revised_profit=30,actual_profit=actual,management_decision="APPROVED",
        created_at="2026-01-01",updated_at="2026-02-01",lessons_learned="Get approval",memory_synced=1)

def test_repeat():
    summary=summarize([row("a"),row("b")])
    assert summary["patterns"][0]["repeated_shortfall"]
    assert summary["strategies"][0]["met"]==0
    assert len(summary["timeline"])==4

def test_pending_is_not_loss():
    p=dict(row("b"),status="PENDING",actual_profit=None)
    pattern=summarize([row("a"),p])["patterns"][0]
    assert not pattern["repeated_shortfall"] and pattern["exposed"]==70

def test_mixed():
    r=guidance({"uncovered_cost":70,"revised_profit":30},[dict(row("a"),label="E1"),dict(row("b",100),label="E2")])
    assert r["strength"]=="Mixed outcomes" and r["met"]==1

def test_no_source_no_change():
    r=compare(row("a"),[{"text":"Demo scope"}],{})
    assert r["result"]["advice"]==r["result"]["base"]
    assert r["result"]["strength"]=="Insufficient"

def test_self_and_repeats():
    raw=[dict(document_id="cognivault-decision-"+k,text="Scope "+str(i)) for i,k in enumerate("abb")]
    r=compare(row("a"),raw,{"cognivault-decision-"+k:row(k) for k in "ab"})
    assert len(r["cases"])==1 and len(r["progress"])==2

def test_categories():
    r=compare(row("a"),[dict(document_id="cognivault-decision-b",text="Demo scope")],
             {"cognivault-decision-b":dict(row("b"),additional_fee=70)})
    assert not r["cases"] and len(r["context"])==1

def test_review(completed_decision):
    c,k=completed_decision
    url="/api/learning-lab/review/"+k
    assert c.post(url,json={"alignment":"Followed","comment":"  "}).status_code==422
    for flag in ["Followed","Unclear"]:
        assert c.post(url,json={"alignment":flag,"comment":"Test"}).status_code==200
    r=c.get("/api/learning-lab/overview").json()
    assert len(r["rows"])==1 and r["rows"][0]["alignment"]=="Unclear"

def test_pending(api):
    c,_=api
    k=c.post("/api/analyze",json=project).json()["decision_id"]
    assert c.post("/api/learning-lab/review/"+k,json={"alignment":"Followed","comment":"Test"}).status_code==409

def test_recall_link(completed_decision,monkeypatch):
    c,k=completed_decision
    target=c.post("/api/analyze",json=project).json()["decision_id"]
    async def read(q):
        return {"results":[dict(text="Demo case",document_id="cognivault-decision-"+k)]}
    monkeypatch.setattr(hindsight,"recall_memory",read)
    res=c.post("/api/learning-lab/compare/"+target,json={}).json()
    assert res["cases"][0]["id"]==k and res["result"]["met"]==1
    assert len(c.get("/api/decisions").json())==2

@pytest.mark.parametrize("role",["analyst","manager"])
def test_permissions(role):
    assert access.allowed(role,"/api/learning-lab/overview","GET")
    for action in ("review","compare"):
        assert bool(access.allowed(role,"/api/learning-lab/"+action+"/x","POST"))==(role=="manager")


def test_reflection_has_evidence_bounds(api,monkeypatch):
    c,_=api
    from app.services import decision_engine
    prompts=[]
    async def capture(prompt):
        prompts.append(prompt)
        return {"text":"Review"}
    monkeypatch.setattr(decision_engine,"reflect_memory",capture)
    res=c.post("/api/analyze",json=project)
    assert res.status_code==200
    assert '"outcome_evidence": "Insufficient"' in prompts[0]


def test_missing_record(api):
    c,_=api
    assert c.post("/api/learning-lab/compare/unknown",json={}).status_code==404


def test_protected_negotiation():
    result=guidance({"uncovered_cost":70,"revised_profit":30},
                    [dict(row("a",100),management_decision="RENEGOTIATED",label="E1")])
    assert "1 of 1 renegotiated" in result["advice"]


def test_review_not_sent_to_model(completed_decision):
    from app.learning_lab import evidence_brief
    c,k=completed_decision
    c.post("/api/learning-lab/review/"+k,json={"alignment":"Followed","comment":"PRIVATE REVIEW"})
    result=evidence_brief(dict(project,additional_fee=0),[dict(text="Demo scope",document_id="cognivault-decision-"+k)])
    assert "PRIVATE REVIEW" not in str(result)
    assert result["met_original_target"]==1
