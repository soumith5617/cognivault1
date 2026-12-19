import asyncio
import time
import uuid
from contextlib import closing

import httpx

from app.database.database import get_connection, get_decision
from app.services.hindsight import retain_memory


class HindsightResponseError(httpx.HTTPError):
    """Hindsight returned an invalid response."""


class SyncBusy(Exception):
    """Another worker owns the active submission."""


async def sync_decision_memory(decision_id):
    owner = uuid.uuid4().hex
    now = int(time.time())
    with closing(get_connection()) as conn, conn:
        claim = conn.execute(
            """
            INSERT INTO sync_claims VALUES (?, ?, ?)
            ON CONFLICT(decision_id) DO UPDATE SET
                owner=excluded.owner, expires=excluded.expires
            WHERE sync_claims.expires <= ?
        """,
            (decision_id, owner, now + 150, now),
        )
        if not claim.rowcount:
            raise SyncBusy
    try:
        return await _submit(decision_id, owner)
    finally:
        with closing(get_connection()) as conn, conn:
            conn.execute(
                "DELETE FROM sync_claims WHERE decision_id=? AND owner=?",
                (decision_id, owner),
            )


async def _submit(decision_id, owner):

    decision = get_decision(decision_id)

    if not decision:
        raise ValueError("Decision not found")

    if decision["status"] != "COMPLETED":
        raise ValueError("Record the actual outcome first")

    if decision["memory_synced"]:
        return {"success": True, "message": "Already synchronized"}

    expected = decision["original_profit"]
    projected = decision["revised_profit"]
    actual = decision["actual_profit"]

    difference = actual - projected

    content = f"""
    CONFIRMED BUSINESS DECISION OUTCOME

    Decision ID: {decision_id}

    Client: {decision["client"]}

    Project description:
    {decision["description"]}

    Original contract value:
    INR {decision["revenue"]}

    Original expected profit:
    INR {expected}

    Projected profit before management action:
    INR {projected}

    Original risk classification:
    {decision["risk_level"]}

    Management decision:
    {decision["management_decision"]}

    Actual revenue:
    INR {decision["actual_revenue"]}

    Actual cost:
    INR {decision["actual_cost"]}

    Actual profit:
    INR {actual}

    Difference between actual and projected profit:
    INR {difference}

    Confirmed organisational lesson:
    {decision["lessons_learned"]}

    Outcome recorded:
    {decision["updated_at"]}

    This record represents a management-reported
    business outcome for future reference.
    """

    document_id = f"cognivault-decision-{decision_id}"

    try:
        async with asyncio.timeout(100):
            response = await retain_memory(content=content, document_id=document_id)
    except TimeoutError as exc:
        raise httpx.ReadTimeout("Submission timed out") from exc

    if not isinstance(response, dict):
        raise HindsightResponseError("Unexpected Hindsight response")

    if response.get("success") is not True:
        raise HindsightResponseError("Unconfirmed memory write")

    with closing(get_connection()) as conn:
        updated = conn.execute(
            """
        UPDATE decisions
        SET memory_synced = 1
        WHERE id = ? AND EXISTS (SELECT 1 FROM sync_claims WHERE decision_id=? AND owner=?)
        """,
            (decision_id, decision_id, owner),
        )

        if not updated.rowcount:
            raise SyncBusy
        conn.commit()

    return {
        "success": True,
        "decision_id": decision_id,
        "document_id": document_id,
        "message": "Outcome submitted to Hindsight",
        "projected_profit": projected,
        "actual_profit": actual,
        "profit_difference": difference,
    }


def learning_statistics():

    with closing(get_connection()) as conn:
        row = conn.execute("""
        SELECT
            COUNT(*) AS total_decisions,

            COUNT(CASE WHEN status = 'COMPLETED'
                THEN 1 END) AS completed_decisions,

            COUNT(CASE WHEN memory_synced = 1
                THEN 1 END) AS submitted_memories,

            COUNT(CASE WHEN status = 'COMPLETED'
                AND memory_synced = 0
                THEN 1 END) AS pending_sync,

            COALESCE(SUM(
                CASE WHEN status = 'COMPLETED'
                THEN actual_profit - revised_profit
                ELSE 0 END
            ),0) AS total_profit_variance

        FROM decisions
        """).fetchone()

    return dict(row)
