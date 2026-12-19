from decimal import ROUND_CEILING, Decimal


def calculate_financial_impact(revenue, base_cost, additional_cost, additional_fee=0):
    if revenue <= 0:
        raise ValueError("Invalid revenue")

    if min(base_cost, additional_cost, additional_fee) < 0:
        raise ValueError("Negative values are not allowed")

    original_profit = revenue - base_cost
    revised_revenue = revenue + additional_fee
    revised_profit = revised_revenue - base_cost - additional_cost

    original_margin = round(original_profit / revenue * 100, 2)
    revised_margin = round(revised_profit / revised_revenue * 100, 2)

    reduction = (
        round((original_profit - revised_profit) / original_profit * 100, 2)
        if original_profit > 0
        else None
    )

    required_fee = (
        int(
            (
                Decimal(additional_cost) * Decimal(revenue) / Decimal(base_cost)
            ).to_integral_value(rounding=ROUND_CEILING)
        )
        if base_cost > 0
        else (0 if additional_cost == 0 else None)
    )

    if revised_profit < 0:
        risk = "CRITICAL"
    elif revised_profit == 0 or (reduction is not None and reduction >= 50):
        risk = "HIGH"
    elif revised_profit < original_profit or revised_margin < original_margin:
        risk = "MEDIUM"
    else:
        risk = "LOW"

    return {
        "original_revenue": revenue,
        "revised_revenue": revised_revenue,
        "original_profit": original_profit,
        "revised_profit": revised_profit,
        "original_margin": original_margin,
        "revised_margin": revised_margin,
        "profit_reduction_percentage": reduction,
        "additional_cost": additional_cost,
        "uncovered_cost": max(additional_cost - additional_fee, 0),
        "fee_to_preserve_profit": additional_cost,
        "fee_to_preserve_margin": required_fee,
        "risk_level": risk,
    }
