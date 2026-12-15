"""Tests for every trading rule: correctness on hand-made series, no lookahead, validation."""

import numpy as np
import pandas as pd
import pytest

from macross import BacktestConfig, CostModel, ExecutionMode, Rule, RULE_KINDS, crossover_signal, rule_signal, run_backtest
from macross.rules import ema, rsi



def perturb_from(prices, cut, seed):
    """Replace every price from ``cut`` onward with a different random path."""
    rng = np.random.default_rng(seed)
    out = prices.copy()
    n = len(out) - cut
    shock = np.exp(np.cumsum(rng.normal(0, 0.03, n)))
    out.iloc[cut:, out.columns.get_loc("close")] *= shock
    out.iloc[cut:, out.columns.get_loc("open")] *= shock * np.exp(rng.normal(0, 0.01, n))
    return out

RULES = [
    Rule("sma_cross", 20, 100),
    Rule("ema_cross", 12, 26),
    Rule("price_sma", 1, 100),
    Rule("momentum", 1, 126),
    Rule("breakout", 20, 55),
    Rule("rsi", 14, 1, 30, 70),
]


def series(values):
    return pd.Series(np.asarray(values, dtype=float), index=pd.bdate_range("2020-01-01", periods=len(values)))


def test_every_kind_is_tested():
    assert {r.kind for r in RULES} == set(RULE_KINDS)


@pytest.mark.parametrize("rule", RULES, ids=lambda r: r.kind)
@pytest.mark.parametrize("cut", [300, 700, 1100])
def test_no_rule_looks_ahead(prices, rule, cut):
    base = rule_signal(prices["close"], rule)
    for seed in range(4):
        alt = rule_signal(perturb_from(prices, cut, seed)["close"], rule)
        assert base.iloc[:cut].equals(alt.iloc[:cut]), rule.kind


@pytest.mark.parametrize("rule", RULES, ids=lambda r: r.kind)
def test_signal_is_zero_during_warmup_and_binary(prices, rule):
    sig = rule_signal(prices["close"], rule)
    assert set(np.unique(sig)) <= {0, 1}
    assert (sig.iloc[: rule.warmup - 1] == 0).all()


@pytest.mark.parametrize("rule", RULES, ids=lambda r: r.kind)
def test_every_rule_runs_a_full_backtest(prices, rule):
    cfg = BacktestConfig(rule.short, rule.long, ExecutionMode.NEXT_OPEN, CostModel(0, 5), rule_kind=rule.kind, rsi_low=rule.low, rsi_high=rule.high)
    run = run_backtest(prices, cfg)
    assert run.start_pos == rule.warmup - 1
    assert np.isfinite(run.strategy.value).all() and run.strategy.value[-1] > 0
    assert len(run.lines) <= 2


def test_sma_rule_matches_the_original_crossover(prices):
    assert rule_signal(prices["close"], Rule("sma_cross", 20, 100)).equals(crossover_signal(prices["close"], 20, 100))


def test_price_above_average():
    close = series([10, 10, 10, 13, 7, 9])  # 3-day SMA: -, -, 10, 11, 10, 9.67
    assert rule_signal(close, Rule("price_sma", 1, 3)).tolist() == [0, 0, 0, 1, 0, 0]


def test_momentum_compares_with_the_close_n_days_ago():
    close = series([10, 11, 12, 9, 13, 10])  # vs 2 days ago: -, -, 12>10, 9<11, 13>12, 10>9
    assert rule_signal(close, Rule("momentum", 1, 2)).tolist() == [0, 0, 1, 0, 1, 1]


def test_breakout_holds_until_the_exit_low():
    # entry: close above the max of the previous 3 closes; exit: below the min of the previous 2
    close = series([10, 10, 10, 11, 10.8, 10.9, 10.85, 11.2, 10.9, 9])
    sig = rule_signal(close, Rule("breakout", 2, 3)).tolist()
    assert sig[:3] == [0, 0, 0]
    assert sig[3] == 1  # 11 > max(10, 10, 10)
    assert sig[4:9] == [1, 1, 1, 1, 1]  # no close falls below the low of the previous 2
    assert sig[9] == 0  # 9 < min(11.2, 10.9)


def test_rsi_values_and_dip_buying():
    up = series(np.arange(1, 40))
    assert rsi(up, 14).iloc[-1] == 100
    zigzag = series([10, 11] * 30)
    assert abs(rsi(zigzag, 14).iloc[-1] - 50) < 5
    # steady fall then a sharp rally: buy when oversold, sell once overbought
    close = series(list(np.linspace(100, 70, 30)) + list(np.linspace(71, 110, 25)))
    sig = rule_signal(close, Rule("rsi", 14, 1, 30, 70))
    r = rsi(close, 14)
    first_in = int(np.argmax(sig.to_numpy()))
    assert r.iloc[first_in] < 30
    assert sig.iloc[-1] == 0 and (r > 70).any()


def test_ema_matches_pandas():
    close = series(np.linspace(1, 50, 60))
    e = ema(close, 10)
    assert e.iloc[:9].isna().all()
    assert np.isclose(e.iloc[-1], close.ewm(span=10, adjust=False).mean().iloc[-1])


@pytest.mark.parametrize(
    "rule",
    [Rule("sma_cross", 200, 50), Rule("breakout", 55, 20), Rule("rsi", 1, 1), Rule("rsi", 14, 1, 70, 30), Rule("momentum", 1, 1), Rule("nope", 1, 2)],
)
def test_invalid_parameters_are_rejected(rule):
    with pytest.raises(ValueError):
        rule.validate()


def test_unused_parameters_are_ignored():
    # price-vs-average only uses the long window, so short >= long is fine
    Rule("price_sma", 300, 200).validate()
    BacktestConfig(300, 200, rule_kind="momentum")
