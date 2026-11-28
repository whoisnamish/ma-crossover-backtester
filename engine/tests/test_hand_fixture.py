"""The backtest validated by hand in fixtures/HAND_CALCULATION.md."""

import numpy as np
import pytest

from macross import BacktestConfig, CostModel, ExecutionMode, crossover_signal, run_backtest

COST = CostModel(commission_bps=4, slippage_bps=6)  # 10 bp per side


def run(prices, mode):
    cfg = BacktestConfig(short_window=2, long_window=3, execution=mode, costs=COST, earn_risk_free=False)
    return run_backtest(prices, cfg, min_days=5)


def test_signal_matches_hand_table(hand_prices):
    sig = crossover_signal(hand_prices["close"], 2, 3).tolist()
    assert sig == [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1]


def test_next_open(hand_prices):
    r = run(hand_prices, ExecutionMode.NEXT_OPEN)
    assert r.strategy.dates[0].day == 4  # opens in cash at the d2 close
    assert r.strategy.value[-1] == pytest.approx(10_000 * 0.999 * 9.8 / 10.4 * 0.999, rel=1e-12)
    assert r.strategy.costs_paid == pytest.approx(10 + 0.001 * 9990 * 9.8 / 10.4, rel=1e-12)
    buys = [m for m in r.strategy.exec_markers if m["side"] == "buy"]
    sells = [m for m in r.strategy.exec_markers if m["side"] == "sell"]
    assert [(str(m["date"].date()), m["price"]) for m in buys] == [("2024-01-09", 10.4)]
    assert [(str(m["date"].date()), m["price"]) for m in sells] == [("2024-01-16", 9.8)]
    assert len(r.strategy.trades) == 1
    assert r.strategy.trades[0].return_pct == pytest.approx(0.999**2 * 9.8 / 10.4 - 1, rel=1e-12)


def test_next_close(hand_prices):
    r = run(hand_prices, ExecutionMode.NEXT_CLOSE)
    assert r.strategy.value[-1] == pytest.approx(10_000 * 0.999**2 * 9 / 11, rel=1e-12)


def test_lookahead_is_inflated(hand_prices):
    r = run(hand_prices, ExecutionMode.LOOKAHEAD)
    assert r.strategy.value[-1] == pytest.approx(10_000 * 0.999**3 * (11 / 9) * 1.1, rel=1e-12)
    honest = run(hand_prices, ExecutionMode.NEXT_CLOSE)
    assert r.strategy.value[-1] > honest.strategy.value[-1]


def test_buy_and_hold(hand_prices):
    r = run(hand_prices, ExecutionMode.NEXT_OPEN)
    assert r.benchmark.value[-1] == pytest.approx(10_000 * 0.999 * 11 / 8, rel=1e-12)
    assert np.all(r.benchmark.position[1:] == 1)
