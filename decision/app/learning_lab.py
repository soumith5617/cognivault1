"""Auditable comparisons for the shared CogniVault workspace."""
from contextlib import closing
from collections import defaultdict
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Literal
from app.database.database import get_connection, get_decision
from app.services import hindsight
from app.services.finance import calculate_financial_impact
from app.services.ranking import rank

router = APIRouter(prefix="/api/learning-lab")


def initialize():
    with closing(get_connection()) as c, c:
        c.execute("""CREATE TABLE IF NOT EXISTS cv_advice_reviews(
            id INTEGER PRIMARY KEY, decision_id TEXT NOT NULL, actor TEXT NOT NULL,
            alignment TEXT NOT NULL, comment TEXT NOT NULL, created TEXT NOT NULL)""")
        c.execute("CREATE INDEX IF NOT EXISTS cv_review_latest ON cv_advice_reviews(decision_id,id)")


class Review(BaseModel):
    alignment: Literal["Followed","Partly followed","Not followed","Unclear"]
    comment: str = Field(min_length=1, max_length=500)


def completed(row):
    return row["status"]=="COMPLETED" and row["actual_profit"] is not None


def gap(row):
    return max(0,row["additional_cost"]-row["additional_fee"])


def category(row):
    if gap(row):
        return "Uncovered scope cost"
    if row["additional_cost"]:
        return "Funded scope change"
    return "Other decisions"


def summarize(rows):
    groups=defaultdict(list)
    results=defaultdict(list)
    profiles=defaultdict(list)
    timeline=[]
    for r in rows:
        groups[category(r)].append(r)
        timeline.append(dict(at=r["created_at"],kind="Projection",client=r["client"],
                             amount=r["revised_profit"],note=r["description"],id=r["id"]))
        if not completed(r):
            continue
        results[r["management_decision"] or "Unspecified"].append(r)
        profiles[r["client"].casefold().strip()].append(r)
        timeline.append(dict(at=r["updated_at"],kind="Outcome",client=r["client"],
                             amount=r["actual_profit"],note=r["lessons_learned"],id=r["id"],
                             submitted=bool(r["memory_synced"])))
    def metrics(items):
        done=[r for r in items if completed(r)]
        return dict(total=len(items),completed=len(done),
                    met=sum(r["actual_profit"]>=r["original_profit"] for r in done),
                    below=sum(r["actual_profit"]<r["original_profit"] for r in done),
                    variance=sum(r["actual_profit"]-r["revised_profit"] for r in done))
    patterns=[]
    for label,items in groups.items():
        if label=="Other decisions" or len(items)<2:
            continue
        m=metrics(items)
        patterns.append(dict(label=label,**m,ids=[r["id"] for r in items],
            clients=sorted({r["client"] for r in items}),
            repeated_shortfall=m["below"]>=2,
            exposed=sum(gap(r) for r in items if not completed(r))))
    return dict(patterns=patterns,strategies=[dict(action=k,**metrics(v)) for k,v in results.items()],
                profiles=[dict(client=v[0]["client"],**metrics(v)) for v in profiles.values()],
                timeline=sorted(timeline,key=lambda e:e["at"],reverse=True))


@router.get("/overview")
def overview():
    with closing(get_connection()) as c:
        rows=[dict(r) for r in c.execute("""
            SELECT d.id,d.client,d.description,d.status,d.additional_cost,d.additional_fee,
            d.original_profit,d.revised_profit,d.actual_profit,d.management_decision,
            d.created_at,d.updated_at,d.lessons_learned,d.memory_synced,
            a.alignment,a.comment,a.actor,a.created AS reviewed
            FROM decisions d LEFT JOIN cv_advice_reviews a ON a.id=(
              SELECT max(id) FROM cv_advice_reviews WHERE decision_id=d.id)
            ORDER BY d.created_at DESC""")]
    return dict(rows=rows,**summarize(rows))


@router.post("/review/{key}")
def review(key:str, body:Review, request:Request):
    row=get_decision(key)
    if not row:
        raise HTTPException(404,"Decision not found")
    if not completed(row):
        raise HTTPException(409,"Record the outcome first")
    if not body.comment.strip():
        raise HTTPException(422,"Explain your assessment")
    with closing(get_connection()) as c,c:
        c.execute("""INSERT INTO cv_advice_reviews(decision_id,actor,alignment,comment,created)
                     VALUES(?,?,?,?,?)""",(key,request.state.user["name"],body.alignment,
                     body.comment.strip(),datetime.now(timezone.utc).isoformat()))
    return {"saved":True}


def guidance(fin, cases):
    amount=fin["uncovered_cost"]
    if fin["revised_profit"]<=0:
        baseline="Escalate for review. The proposed terms do not produce a positive profit."
    elif amount:
        baseline=f"Renegotiate the scope or request INR {amount:,} more to protect original profit."
    else:
        baseline="The proposed fee covers added cost. Check margin and delivery capacity before approval."
    met=[c for c in cases if c["actual_profit"]>=c["original_profit"]]
    missed=[c for c in cases if c["actual_profit"]<c["original_profit"]]
    strength="Insufficient"
    advice=baseline
    if cases:
        strength="Limited" if len(cases)<3 else "Consistent sample"
        if met and missed:
            strength="Mixed outcomes"
            advice+=" Cases disagree on whether the profit target was met. Compare their terms with a manager before selecting a strategy."
        elif missed:
            advice+=" Earlier comparable cases missed their targets. Require a cost breakdown and written approval before committing."
        else:
            advice+=" Check whether the recorded approach fits this client before reusing it."
        negotiated=[r for r in cases if r["management_decision"]=="RENEGOTIATED"]
        protected=sum(r["actual_profit"]>=r["original_profit"] for r in negotiated)
        if amount and protected:
            advice+=f" Consider an itemised change order: {protected} of {len(negotiated)} renegotiated cases met target. Verify terms and obtain written approval."
        elif amount and negotiated:
            advice+=" No linked renegotiation met target. Check the cost estimate and consider phasing the work before quoting."
        for c in (met[:1]+missed[:1]):
            advice+=f" [{c['label']}] {c['client']} recorded {c['management_decision']} and "+(
                "met" if c in met else "missed")+" its original profit target."
    return dict(base=baseline,advice=advice,strength=strength,met=len(met),missed=len(missed))


def compare(row, raw, local):
    f=calculate_financial_impact(row["revenue"],row["base_cost"],row["additional_cost"],row["additional_fee"])
    items=rank(raw,row["client"]+" "+row["description"],row["client"])
    sources=set()
    cases=[]
    context=[]
    for item in items:
        source=item.get("document_id")
        if not source or source in sources or source=="cognivault-decision-"+row["id"]:
            continue
        sources.add(source)
        other=local.get(source)
        if other and other["id"]!=row["id"] and completed(other) and category(other)==category(row) and category(row)!="Other decisions":
            cases.append(dict(other,source=source,label="E"+str(len(cases)+1),quote=item["text"]))
        elif item.get("match_reason")!="Hindsight recall" and len(context)<5:
            context.append(dict(source=source,text=item["text"],reason=item.get("match_reason")))
    cases.sort(key=lambda c:c["updated_at"])
    steps=list(range(len(cases)+1)) if len(cases)<=30 else sorted(set([0,1,2,3,len(cases)//2,len(cases)]))
    return dict(finance=f,cases=cases,context=context,retrieved=len(raw),category=category(row),
                result=guidance(f,cases),progress=[dict(guidance(f,cases[:i]),included=i) for i in steps])


@router.post("/compare/{key}")
async def comparison(key:str):
    row=get_decision(key)
    if not row:
        raise HTTPException(404,"Decision not found")
    raw=await hindsight.recall_memory(row["client"]+" "+row["description"]+
                                      " similar scope changes, actual profit and management lessons")
    local=completed_sources()
    return compare(row,raw["results"],local)


def evidence_brief(project, raw):
    """Supply verified outcome aggregates, never private reviewer comments."""
    local=completed_sources()
    result=compare(dict(project,id=""),raw,local)
    return dict(group=result["category"],outcome_evidence=result["result"]["strength"],
                met_original_target=result["result"]["met"],
                missed_original_target=result["result"]["missed"],
                sources=[r["source"] for r in result["cases"][:12]])


def completed_sources():
    with closing(get_connection()) as c:
        local={"cognivault-decision-"+r["id"]:dict(r) for r in c.execute("""
          SELECT id,client,description,status,additional_cost,additional_fee,actual_profit,
          revised_profit,original_profit,management_decision,updated_at,lessons_learned
          FROM decisions WHERE status='COMPLETED' AND actual_profit IS NOT NULL""")}
    return local
