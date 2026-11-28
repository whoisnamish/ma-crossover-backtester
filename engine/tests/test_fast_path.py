import numpy as np
import pytest

from macross import ExecutionMode, crossover_signal, fast_returns, prepare_frame, simulate, window_positions


@pytest.mark.parametrize("mode", list(ExecutionMode))
@pytest.mark.parametrize("cost", [0.0, 0.0007, 0.005])
def test_fast_returns_match_simulator(prices, mode, cost):
    rf = prices["close"] * 0 + 3.0  # 3% p.a.
    f = prepare_frame(prices, rf)
    f.loc[f.index[::37], "open_valid"] = False  # some unusable opens
    f["open_eff"] = np.where(f["open_valid"], f["open"], f["close"])
    sig = crossover_signal(f["close"], 15, 60).to_numpy()
    a, b = window_positions(sig, mode, 59)
    fast = fast_returns(f, a, b, 59, cost)
    slow = simulate(f, a, b, 59, cost, 1.0).returns
    assert np.allclose(fast, slow, atol=1e-14)
