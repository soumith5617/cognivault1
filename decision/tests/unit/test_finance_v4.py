import pytest

from app.services.finance import calculate_financial_impact


def test_xyz_solutions():
    result = calculate_financial_impact(
        600000, 420000, 100000, 0
    )

    assert result["original_profit"] == 180000
    assert result["revised_profit"] == 80000
    assert result["profit_reduction_percentage"] == 55.56
    assert result["risk_level"] == "HIGH"


def test_novatech():
    result = calculate_financial_impact(
        1000000, 700000, 200000, 0
    )

    assert result["original_profit"] == 300000
    assert result["revised_profit"] == 100000
    assert result["profit_reduction_percentage"] == 66.67


def test_profit_preservation():
    result = calculate_financial_impact(
        600000, 420000, 100000, 100000
    )

    assert result["revised_profit"] == 180000
    assert result["uncovered_cost"] == 0
    assert result["risk_level"] == "MEDIUM"


def test_margin_preservation():
    result = calculate_financial_impact(
        600000, 420000, 100000, 142858
    )

    assert result["fee_to_preserve_margin"] == 142858
    assert result["revised_margin"] >= 30
    assert result["risk_level"] == "LOW"


def test_critical_risk():
    result = calculate_financial_impact(
        500000, 450000, 100000, 0
    )

    assert result["revised_profit"] == -50000
    assert result["risk_level"] == "CRITICAL"


def test_break_even():
    result = calculate_financial_impact(
        500000, 400000, 100000, 0
    )

    assert result["revised_profit"] == 0
    assert result["risk_level"] == "HIGH"


def test_profitable_expansion():
    result = calculate_financial_impact(
        1000000, 700000, 100000, 200000
    )

    assert result["revised_profit"] == 400000
    assert result["risk_level"] == "LOW"


def test_zero_revenue():
    with pytest.raises(ValueError):
        calculate_financial_impact(0, 1000, 100, 0)


def test_negative_cost():
    with pytest.raises(ValueError):
        calculate_financial_impact(
            100000, -5000, 1000, 0
        )


def test_negative_additional_fee():
    with pytest.raises(ValueError):
        calculate_financial_impact(
            100000, 50000, 1000, -100
        )


def test_zero_base_cost():
    result = calculate_financial_impact(
        100000, 0, 10000, 0
    )

    assert result["fee_to_preserve_margin"] is None


def test_no_additional_requirements():
    result = calculate_financial_impact(
        500000, 350000, 0, 0
    )

    assert result["revised_profit"] == 150000
    assert result["risk_level"] == "LOW"


def test_exact_fifty_percent_reduction():
    result = calculate_financial_impact(
        500000, 300000, 100000, 0
    )

    assert result["profit_reduction_percentage"] == 50
    assert result["risk_level"] == "HIGH"


def test_original_project_loss():
    result = calculate_financial_impact(
        500000, 550000, 20000, 0
    )

    assert result["profit_reduction_percentage"] is None
    assert result["risk_level"] == "CRITICAL"


def test_brightmart():
    result = calculate_financial_impact(
        1500000, 1050000, 300000, 0
    )

    assert result["original_profit"] == 450000
    assert result["revised_profit"] == 150000
    assert result["fee_to_preserve_margin"] == 428572
    assert result["risk_level"] == "HIGH"
