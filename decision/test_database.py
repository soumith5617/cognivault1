import asyncio
import json

from app.services.decision_engine import analyze_decision

from app.database.database import (
    initialize_database,
    save_decision,
    get_all_decisions,
    get_dashboard_stats,
    get_decision
)


async def main():

    initialize_database()

    print("=" * 60)
    print("COGNIVAULT - DATABASE INTEGRATION TEST")
    print("=" * 60)

    existing = get_all_decisions()

    for item in existing:
        if item["client"] == "XYZ Solutions":
            print("Existing XYZ Solutions decision found.")
            print("Decision ID:", item["id"])
            print(json.dumps(get_dashboard_stats(), indent=4))
            return

    print("\nRunning AI decision analysis...")

    result = await analyze_decision(
        client="XYZ Solutions",
        description=(
            "Client requests payment integration, "
            "inventory management and reporting "
            "without additional payment."
        ),
        revenue=600000,
        base_cost=420000,
        additional_cost=100000,
        additional_fee=0
    )

    if not result.get("ai_recommendation"):
        raise RuntimeError("AI recommendation is empty")

    decision_id = save_decision(result)

    print("\nDecision saved successfully")
    print("Decision ID:", decision_id)

    saved = get_decision(decision_id)

    assert saved is not None
    assert saved["client"] == "XYZ Solutions"
    assert saved["original_profit"] == 180000
    assert saved["revised_profit"] == 80000
    assert saved["risk_level"] == "HIGH"

    print("\nDATABASE VERIFICATION PASSED")

    print("\nDASHBOARD STATISTICS")

    print(json.dumps(
        get_dashboard_stats(),
        indent=4
    ))

    print("\nDECISION HISTORY")

    print(json.dumps(
        get_all_decisions(),
        indent=4
    ))

    print("\nALL CHECKS PASSED")


if __name__ == "__main__":
    asyncio.run(main())
