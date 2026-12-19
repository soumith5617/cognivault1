import asyncio
import json

from app.services.decision_engine import analyze_decision

async def main():

    print("=" * 65)
    print("COGNIVAULT - ADAPTIVE INTELLIGENCE TEST")
    print("=" * 65)

    result = await analyze_decision(
        client="NovaTech Industries",
        description=(
            "The client has requested an AI chatbot, "
            "advanced analytics dashboard and mobile "
            "application integration after signing "
            "the original fixed-price agreement. "
            "The client is refusing additional payment. "
            "Management wants to maintain the relationship "
            "without sacrificing profitability. "
            "Evaluate previous successful and unsuccessful "
            "business decisions and provide an evidence-based "
            "negotiation strategy."
        ),
        revenue=1000000,
        base_cost=700000,
        additional_cost=200000,
        additional_fee=0
    )

    print("\nFINANCIAL ANALYSIS\n")

    print(json.dumps(
        result["financial_analysis"],
        indent=4
    ))

    print("\nMEMORIES RETRIEVED:",
          result["memory_count"])

    print("\nRISK LEVEL:",
          result["risk_level"])

    recommendation = result["ai_recommendation"]

    print("\nAI RECOMMENDATION\n")
    print(recommendation)

    print("\n" + "=" * 65)
    print("HISTORICAL REFERENCE CHECK")
    print("=" * 65)

    print(
        "ABC Retail mentioned:",
        "abc retail" in recommendation.lower()
    )

    print(
        "XYZ Solutions mentioned:",
        "xyz solutions" in recommendation.lower()
    )

    print("\nTEST COMPLETED")

asyncio.run(main())
