"""Monthly contributions: identical cash flows for both arms, IRR vs TWR."""

import numpy as np
import pandas as pd
import pytest

from macross import BacktestConfig, CostModel, compute_metrics, run_backtest
from macross.backtest import contribution_days


def test_contribution_schedule_first_trading_day_of_month():
    idx = pd.bdate_range("2021-01-04", "2021-04-30")
    mask = contribution_days(idx, 0)
    assert [str(d.date()) for d in idx[mask]] == ["2021-02-01", "2021-03-01", "2021-04-01"]


def test_both_arms_get_identical_flows(prices):
    cfg = BacktestConfig(short_window=20, long_window=100, monthly_contribution=250, costs=CostModel(0, 5))
    r = run_backtest(prices, cfg)
    assert np.array_equal(r.strategy.contributions, r.benchmark.contributions)
    months = len(set(zip(r.strategy.dates.year, r.strategy.dates.month))) - 1
    assert r.strategy.total_contributed == pytest.approx(10_000 + 250 * months)


def test_flat_prices_zero_costs_value_equals_deposits():
    idx = pd.bdate_range("2020-01-01", periods=400)
    px = pd.DataFrame({"open": 50.0, "close": 50.0, "open_valid": True}, index=idx)
    r = run_backtest(px, BacktestConfig(short_window=5, long_window=20, monthly_contribution=100), None)
    assert r.benchmark.value[-1] == pytest.approx(r.benchmark.total_contributed)


def test_irr_equals_cagr_for_constant_growth():
    """If the asset grows at a constant rate, money- and time-weighted returns agree."""
    idx = pd.bdate_range("2015-01-01", periods=1500)
    years = (idx - idx[0]).days / 365.25
    close = 100 * 1.08 ** years.to_numpy()
    px = pd.DataFrame({"open": close, "close": close, "open_valid": False}, index=idx)
    r = run_backtest(px, BacktestConfig(short_window=5, long_window=20, monthly_contribution=500, earn_risk_free=False))
    m = compute_metrics(r.benchmark, r.rf_returns)
    assert m.irr == pytest.approx(m.cagr, abs=2e-3)
    assert m.cagr == pytest.approx(0.08, abs=1e-3)


def test_twr_unaffected_by_contributions(prices):
    base = run_backtest(prices, BacktestConfig(short_window=20, long_window=100))
    flows = run_backtest(prices, BacktestConfig(short_window=20, long_window=100, monthly_contribution=1000))
    assert np.allclose(base.strategy.returns, flows.strategy.returns)


def test_contribution_into_long_position_pays_buy_cost():
    idx = pd.bdate_range("2020-01-27", periods=10)  # month turns on 2020-02-03
    px = pd.DataFrame({"open": 10.0, "close": 10.0, "open_valid": True}, index=idx)
    cfg = BacktestConfig(short_window=1, long_window=2, monthly_contribution=1000, costs=CostModel(0, 100))
    r = run_backtest(px, cfg, min_days=5)
    # buy-and-hold: initial buy costs 1%, the contribution also costs 1% when invested
    assert r.benchmark.value[-1] == pytest.approx(10_000 * 0.99 + 1000 * 0.99)
