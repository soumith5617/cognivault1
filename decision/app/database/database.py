import json
import sqlite3
import uuid
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DB_PATH = BASE_DIR / "data" / "cognivault.db"

DB_PATH.parent.mkdir(parents=True, exist_ok=True)


def get_connection():
    connection = sqlite3.connect(DB_PATH, timeout=15)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    with closing(get_connection()) as conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("""CREATE TABLE IF NOT EXISTS sync_claims (
            decision_id TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL
        )""")

        conn.execute("""
        CREATE TABLE IF NOT EXISTS decisions (
            id TEXT PRIMARY KEY,
            client TEXT NOT NULL,
            description TEXT NOT NULL,
            revenue INTEGER NOT NULL,
            base_cost INTEGER NOT NULL,
            additional_cost INTEGER NOT NULL,
            additional_fee INTEGER NOT NULL,
            original_profit INTEGER NOT NULL,
            revised_profit INTEGER NOT NULL,
            risk_level TEXT NOT NULL,
            financial_analysis TEXT NOT NULL,
            ai_recommendation TEXT NOT NULL,
            historical_evidence TEXT NOT NULL,
            memory_count INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING',
            management_decision TEXT,
            actual_revenue INTEGER,
            actual_cost INTEGER,
            actual_profit INTEGER,
            lessons_learned TEXT,
            memory_synced INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """)

        conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_decision_client
        ON decisions(client)
        """)

        conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_decision_risk
        ON decisions(risk_level)
        """)

        conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_decision_created
        ON decisions(created_at)
        """)

        conn.commit()


def save_decision(result):

    decision_id = str(uuid.uuid4())
    now = datetime.now(UTC).isoformat()

    project = result["project"]
    financial = result["financial_analysis"]

    with closing(get_connection()) as conn:
        conn.execute(
            """
        INSERT INTO decisions (
            id, client, description, revenue,
            base_cost, additional_cost, additional_fee,
            original_profit, revised_profit, risk_level,
            financial_analysis, ai_recommendation,
            historical_evidence, memory_count,
            created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
            (
                decision_id,
                project["client"],
                project["description"],
                project["revenue"],
                project["base_cost"],
                project["additional_cost"],
                project["additional_fee"],
                financial["original_profit"],
                financial["revised_profit"],
                result["risk_level"],
                json.dumps(financial),
                result["ai_recommendation"],
                json.dumps(result["historical_evidence"]),
                result["memory_count"],
                now,
                now,
            ),
        )

        conn.commit()

    return decision_id


def get_all_decisions():

    with closing(get_connection()) as conn:
        rows = conn.execute("""
        SELECT id, client, description, revenue,
        original_profit, revised_profit,
        risk_level, status, memory_count,
        actual_profit, created_at, updated_at
        FROM decisions
        ORDER BY created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


def get_decision(decision_id):

    with closing(get_connection()) as conn:
        row = conn.execute(
            "SELECT * FROM decisions WHERE id = ?", (decision_id,)
        ).fetchone()

    if row is None:
        return None

    result = dict(row)

    result["financial_analysis"] = json.loads(result["financial_analysis"])

    result["historical_evidence"] = json.loads(result["historical_evidence"])

    return result


def save_outcome(
    decision_id, management_decision, actual_revenue, actual_cost, lessons_learned
):

    if actual_revenue < 0 or actual_cost < 0:
        raise ValueError("Invalid financial amounts")

    actual_profit = actual_revenue - actual_cost
    now = datetime.now(UTC).isoformat()

    with closing(get_connection()) as conn:
        cursor = conn.execute(
            """
        UPDATE decisions
        SET status = 'COMPLETED',
            management_decision = ?,
            actual_revenue = ?,
            actual_cost = ?,
            actual_profit = ?,
            lessons_learned = ?,
            updated_at = ?
        WHERE id = ? AND status = 'PENDING'
        """,
            (
                management_decision,
                actual_revenue,
                actual_cost,
                actual_profit,
                lessons_learned,
                now,
                decision_id,
            ),
        )

        conn.commit()

        return cursor.rowcount == 1


def get_dashboard_stats():

    with closing(get_connection()) as conn:
        conn.execute("BEGIN")
        row = conn.execute("""
        SELECT
            COUNT(*) AS total_decisions,

            COUNT(CASE WHEN status = 'PENDING'
                THEN 1 END) AS pending_decisions,

            COUNT(CASE WHEN status = 'COMPLETED'
                THEN 1 END) AS completed_decisions,

            COUNT(CASE WHEN risk_level IN ('HIGH','CRITICAL')
                THEN 1 END) AS high_risk_decisions,

            COALESCE(SUM(
                CASE WHEN status = 'COMPLETED'
                THEN actual_profit ELSE 0 END
            ),0) AS total_actual_profit,

            COALESCE(SUM(
                CASE WHEN status = 'PENDING'
                AND original_profit > revised_profit
                THEN original_profit - revised_profit
                ELSE 0 END
            ),0) AS potential_profit_erosion,

            COALESCE(SUM(original_profit),0) AS original_total,
            COALESCE(SUM(revised_profit),0) AS revised_total,

            COUNT(CASE WHEN risk_level='LOW'
                THEN 1 END) AS risk_LOW,

            COUNT(CASE WHEN risk_level='MEDIUM'
                THEN 1 END) AS risk_MEDIUM,

            COUNT(CASE WHEN risk_level='HIGH'
                THEN 1 END) AS risk_HIGH,

            COUNT(CASE WHEN risk_level='CRITICAL'
                THEN 1 END) AS risk_CRITICAL,

            COUNT(DISTINCT client) AS total_clients

        FROM decisions
        """).fetchone()

        result = dict(row)

        result["recent"] = [
            dict(r)
            for r in conn.execute("""
                SELECT id, client, description, revenue,
                       original_profit, revised_profit,
                       risk_level, status, memory_count,
                       actual_profit, created_at, updated_at
                FROM decisions
                ORDER BY created_at DESC
                LIMIT 5
            """)
        ]

        levels = ("LOW", "MEDIUM", "HIGH", "CRITICAL")

        result["distribution"] = {k: result.pop("risk_" + k) for k in levels}

        return result
