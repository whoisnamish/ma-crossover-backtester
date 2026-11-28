"""Cost math: every buy and sell pays (commission + slippage) bp of notional."""

import numpy as np
import pandas as pd
import pytest

from macross import CostModel, ExecutionMode, prepare_frame, simulate
from macross.costs import COST_PRESETS, preset


def flat_frame(n=10):
    idx = pd.bdate_range("2020-01-01", periods=n)
    return prepare_frame(pd.DataFrame({"open": 100.0, "close": 100.0, "open_valid": True}, index=idx))


def test_rate_conversion():
    m = CostModel(commission_bps=3, slippage_bps=7)
    assert m.per_side_bps == 10
    assert m.rate == pytest.approx(0.001)


def test_negative_costs_rejected():
    with pytest.raises(ValueError):
        CostModel(-1, 0)


def test_round_trip_on_flat_prices_costs_two_sides():
    f = flat_frame()
    pos = np.array([0, 1, 1, 1, 0, 0, 0, 0, 0, 0], dtype=np.int8)
    sim = simulate(f, pos, pos, start_pos=0, cost_rate=0.0025, initial_capital=1000, earn_risk_free=False)
    assert sim.value[-1] == pytest.approx(1000 * (1 - 0.0025) ** 2)
    assert sim.costs_paid == pytest.approx(1000 * 0.0025 + 1000 * 0.9975 * 0.0025)
    assert sim.traded_notional == pytest.approx(1000 + 997.5)


def test_three_round_trips():
    f = flat_frame(12)
    pos = np.array([0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0], dtype=np.int8)
    sim = simulate(f, pos, pos, 0, 0.001, 1000, earn_risk_free=False)
    assert sim.value[-1] == pytest.approx(1000 * 0.999**6)
    assert len(sim.trades) == 3


def test_open_trade_cost_charged_at_open():
    """Intraday entry (a=0, b=1) charges the buy at the open price, not the close."""
    idx = pd.bdate_range("2020-01-01", periods=3)
    f = prepare_frame(pd.DataFrame({"open": [100, 110, 120], "close": [100, 100, 100], "open_valid": True}, index=idx))
    a = np.array([0, 0, 1], dtype=np.int8)
    b = np.array([0, 1, 1], dtype=np.int8)
    sim = simulate(f, a, b, 0, 0.01, 1000, earn_risk_free=False)
    # day1: buy at open 110 (cost 10), fall to 100; day2: overnight 100->120, intraday 120->100
    assert sim.value[1] == pytest.approx(1000 * 0.99 * 100 / 110)
    assert sim.value[2] == pytest.approx(sim.value[1])
    assert sim.costs_paid == pytest.approx(10.0)


def test_presets_exist_and_are_reasonable():
    for key in ("us_retail", "jp_retail", "institutional", "zero"):
        assert key in COST_PRESETS
    assert preset("us_retail").per_side_bps < preset("institutional").per_side_bps
    assert preset("zero").rate == 0


def test_cost_drag_reported(prices):
    from macross import BacktestConfig, compute_metrics, run_backtest

    r = run_backtest(prices, BacktestConfig(short_window=10, long_window=50, costs=CostModel(0, 20)))
    m = compute_metrics(r.strategy, r.rf_returns, r.strategy_gross)
    assert m.costs_paid > 0
    assert m.cost_drag_cagr > 0
    assert m.cost_drag_pct_of_invested == pytest.approx(m.costs_paid / 10_000)
