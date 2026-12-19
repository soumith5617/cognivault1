import asyncio
import json
from app.services.decision_engine import analyze_decision


async def main():

    print("=" * 60)
    print("COGNIVAULT - AI DECISION INTELLIGENCE")
    print("=" * 60)

    print("\nAnalyzing business decision...")
    print("Retrieving historical memories...")
    print("Calculating financial impact...")
    print("Generating AI recommendations...\n")

    result = await analyze_decision(
        client="XYZ Solutions",
        description=(
            "The client is requesting additional payment "
            "integration, inventory management and reporting "
            "features without increasing the contract value."
        ),
        revenue=600000,
        base_cost=420000,
        additional_cost=100000,
        additional_fee=0
    )

    print("\nFINANCIAL ANALYSIS")
    print("-" * 60)

    print(json.dumps(
        result["financial_analysis"],
        indent=4
    ))

    print("\nRISK LEVEL:", result["risk_level"])

    print("\nMEMORIES RETRIEVED:", result["memory_count"])

    print("\nUNIQUE EVIDENCE:", result["unique_evidence_count"])

    print("\nAI RECOMMENDATION")
    print("-" * 60)

    print(result["ai_recommendation"])

    print("\n" + "=" * 60)
    print("ANALYSIS COMPLETED")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
