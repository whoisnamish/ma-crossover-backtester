"""No-lookahead guarantees.

Rule: the position that earns day t's return may only use information available
before day t's segment starts. We perturb every price from a cut-off date onward
and check that nothing at or before the cut-off changes.
"""

import numpy as np
import pytest

from macross import BacktestConfig, CostModel, ExecutionMode, crossover_signal, run_backtest, segment_positions

HONEST = [ExecutionMode.NEXT_OPEN, ExecutionMode.NEXT_CLOSE, ExecutionMode.SIGNAL_CLOSE]


def perturb_from(prices, cut, seed):
    rng = np.random.default_rng(seed)
    out = prices.copy()
    n = len(out) - cut
    shock = np.exp(np.cumsum(rng.normal(0, 0.03, n)))
    out.iloc[cut:, out.columns.get_loc("close")] *= shock
    out.iloc[cut:, out.columns.get_loc("open")] *= shock * np.exp(rng.normal(0, 0.01, n))
    return out


@pytest.mark.parametrize("cut", [300, 700, 1100])
def test_future_prices_do_not_change_past_signals(prices, cut):
    base = crossover_signal(prices["close"], 20, 100)
    for seed in range(5):
        alt = crossover_signal(perturb_from(prices, cut, seed)["close"], 20, 100)
        assert base.iloc[:cut].equals(alt.iloc[:cut])


@pytest.mark.parametrize("mode", HONEST)
@pytest.mark.parametrize("cut", [300, 700, 1100])
def test_positions_through_cut_use_only_past_data(prices, mode, cut):
    """Positions for every day up to and including the cut-off day are unchanged.

    The cut-off day's own price moves; an honest position for that day must
    already be fixed before it happens.
    """
    a0, b0 = segment_positions(crossover_signal(prices["close"], 20, 100).to_numpy(), mode)
    for seed in range(5):
        alt = perturb_from(prices, cut, seed)
        a1, b1 = segment_positions(crossover_signal(alt["close"], 20, 100).to_numpy(), mode)
        assert np.array_equal(a0[: cut + 1], a1[: cut + 1])
        assert np.array_equal(b0[: cut + 1], b1[: cut + 1])


@pytest.mark.parametrize("mode", HONEST)
def test_equity_before_cut_is_unchanged(prices, mode):
    cut = 900
    cfg = BacktestConfig(short_window=20, long_window=100, execution=mode, costs=CostModel(0, 5))
    base = run_backtest(prices, cfg)
    alt = run_backtest(perturb_from(prices, cut, 1), cfg)
    k = cut - base.start_pos  # sim index of the last unperturbed close
    assert np.allclose(base.strategy.value[:k], alt.strategy.value[:k])


def test_the_test_catches_lookahead(prices):
    """Sanity check: the deliberately wrong mode fails the same test.

    Crash the price 60% two days after a fresh cross above (when the SMAs are
    still close together). In lookahead mode the position for that very day
    flips to cash (it "saw" the crash); honest modes are still long on it.
    """
    sig = crossover_signal(prices["close"], 20, 100).to_numpy()
    entries = np.flatnonzero((sig[1:] == 1) & (sig[:-1] == 0)) + 1
    cut = int(entries[entries > 400][0]) + 2
    assert sig[cut] == 1
    crashed = prices.copy()
    crashed.iloc[cut:, crashed.columns.get_loc("close")] *= 0.4
    crashed.iloc[cut + 1 :, crashed.columns.get_loc("open")] *= 0.4
    sig2 = crossover_signal(crashed["close"], 20, 100).to_numpy()
    _, b0 = segment_positions(sig, ExecutionMode.LOOKAHEAD)
    _, b1 = segment_positions(sig2, ExecutionMode.LOOKAHEAD)
    assert b0[cut] == 1 and b1[cut] == 0  # lookahead dodged the crash
    for mode in HONEST:
        _, h0 = segment_positions(sig, mode)
        _, h1 = segment_positions(sig2, mode)
        assert h0[cut] == h1[cut] == 1  # honest modes ride it
