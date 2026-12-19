import logging
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from app.services import runtime
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from app import access, learning_lab
from app.database.database import (
    get_all_decisions,
    get_dashboard_stats,
    get_decision,
    initialize_database,
    save_decision,
    save_outcome,
)
from app.services.decision_engine import analyze_decision
from app.services.finance import calculate_financial_impact
from app.services.hindsight import BANK_ID, recall_memory

BASE_DIR = Path(__file__).resolve().parents[1]

STATIC_DIR = BASE_DIR / "static"
TEMPLATE_DIR = BASE_DIR / "templates"

STATIC_DIR.mkdir(exist_ok=True)
TEMPLATE_DIR.mkdir(exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    access.initialize()
    learning_lab.initialize()
    app.state.search = runtime.Recall()
    async with httpx.AsyncClient(timeout=httpx.Timeout(90,connect=10),
            limits=httpx.Limits(max_connections=16,max_keepalive_connections=8)) as pool:
        app.state.pool = pool
        yield


app = FastAPI(
    title="CogniVault",
    description="AI Business Decision Intelligence Platform",
    version="4.0.0",
    lifespan=lifespan,
)

app.include_router(learning_lab.router)
access.install(app)
app.middleware("http")(runtime.timing)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class ProjectRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    client: str = Field(min_length=1, max_length=150)
    description: str = Field(min_length=1, max_length=2000)
    revenue: int = Field(gt=0, le=10**12, strict=True)
    base_cost: int = Field(ge=0, le=10**12, strict=True)
    additional_cost: int = Field(ge=0, le=10**12, strict=True)
    additional_fee: int = Field(default=0, ge=0, le=10**12, strict=True)


class MemoryRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    query: str = Field(min_length=1, max_length=1000)
    refresh: bool = False


class OutcomeRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    management_decision: Literal["APPROVED", "REJECTED", "RENEGOTIATED", "DEFERRED"]

    actual_revenue: int = Field(ge=0, le=10**12, strict=True)

    actual_cost: int = Field(ge=0, le=10**12, strict=True)

    lessons_learned: str = Field(min_length=3, max_length=3000)


@app.get("/")
def homepage():
    page = TEMPLATE_DIR / "index.html"

    if page.exists():
        return FileResponse(page)

    return {
        "application": "CogniVault",
        "version": "4.0.0",
        "status": "Backend running",
        "documentation": "/docs",
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "application": "CogniVault",
        "version": "4.0.0",
        "memory_bank": BANK_ID,
        "database": "SQLite",
    }


@app.get("/api/dashboard")
def dashboard():
    return get_dashboard_stats()


@app.get("/api/decisions")
def decisions():
    return get_all_decisions()


@app.get("/api/decisions/{decision_id}")
def decision_details(decision_id: str):
    result = get_decision(decision_id)

    if result is None:
        raise HTTPException(status_code=404, detail="Decision not found")

    return result


@app.post("/api/financial-analysis")
def financial_analysis(data: ProjectRequest):

    return calculate_financial_impact(
        data.revenue, data.base_cost, data.additional_cost, data.additional_fee
    )


@app.post("/api/analyze")
async def analyze(data: ProjectRequest):

    try:
        result = await analyze_decision(
            client=data.client,
            description=data.description,
            revenue=data.revenue,
            base_cost=data.base_cost,
            additional_cost=data.additional_cost,
            additional_fee=data.additional_fee,
        )

        if not result.get("ai_recommendation"):
            raise HTTPException(status_code=502, detail="Empty AI recommendation")

        decision_id = save_decision(result)

        result["decision_id"] = decision_id

        return result

    except ValueError:
        raise HTTPException(status_code=502, detail="Hindsight analysis failed")


@app.post("/api/memory/search")
async def search_memory(data: MemoryRequest, request: Request, response: Response):

    try:
        key = (request.state.user["name"], BANK_ID, data.query)
        result, state = await request.app.state.search.get(
            key, lambda: recall_memory(data.query), data.refresh)
        response.headers["X-CV-Cache"] = state

        from app.services.ranking import rank
        raw = result.get("results", [])
        memories = rank(raw, data.query)

        return {"query": data.query, "count": len(memories), "cache":state, "retrieved": len(raw), "memories": memories}

    except ValueError:
        raise HTTPException(status_code=502, detail="Memory retrieval failed")


@app.get("/api/risks")
def risk_analysis():

    records = get_all_decisions()

    levels = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}

    for record in records:
        level = record["risk_level"]

        if level in levels:
            levels[level] += 1

    return {
        "distribution": levels,
        "total_decisions": len(records),
        "high_risk_projects": [
            record for record in records if record["risk_level"] in ["HIGH", "CRITICAL"]
        ],
    }


@app.post("/api/decisions/{decision_id}/outcome")
def record_outcome(decision_id: str, data: OutcomeRequest):

    saved = save_outcome(
        decision_id,
        data.management_decision,
        data.actual_revenue,
        data.actual_cost,
        data.lessons_learned,
    )

    if not saved:
        raise HTTPException(
            status_code=409, detail="Decision unavailable or already completed"
        )

    return {
        "success": True,
        "message": "Outcome recorded successfully",
        "actual_profit": (data.actual_revenue - data.actual_cost),
        "memory_synced": False,
    }


# CogniVault continuous learning

from app.services.learning import SyncBusy, learning_statistics, sync_decision_memory


@app.get("/api/learning/stats")
def get_learning_statistics():
    return learning_statistics()


@app.post("/api/learning/sync/{decision_id}")
async def synchronize_memory(decision_id: str):

    try:
        result = await sync_decision_memory(decision_id)
        app.state.search.clear()
        return result

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except SyncBusy as exc:
        raise HTTPException(
            status_code=409, detail="Synchronization already in progress"
        ) from exc


@app.exception_handler(httpx.HTTPError)
async def upstream_error(request, exc):
    timeout = isinstance(exc, httpx.TimeoutException)
    logging.getLogger(__name__).warning(
        "upstream_failure reason=%s", type(exc).__name__
    )
    return JSONResponse(
        status_code=504 if timeout else 502,
        content={
            "detail": "Hindsight request timed out"
            if timeout
            else "Hindsight request failed"
        },
    )


@app.exception_handler(sqlite3.OperationalError)
async def storage_error(request, exc):
    logging.getLogger(__name__).error(
        "storage_failure code=%s", getattr(exc, "sqlite_errorname", "unknown")
    )
    return JSONResponse(
        status_code=503, content={"detail": "Decision storage unavailable"}
    )
