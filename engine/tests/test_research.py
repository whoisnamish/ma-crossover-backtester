"""Research-layer invariants."""

import numpy as np
import pandas as pd
import pytest

from macross import ExecutionMode, prepare_frame
from macross.research import (
    Window,
    _interleave,
    _runs,
    buy_hold_returns,
    cost_sensitivity,
    deflated_sharpe,
    efficiency_ratio,
    lookahead_study,
    parameter_sweep,
    random_entry_monte_carlo,
    regime_analysis,
    strategy_returns,
    sweep_stability,
    train_test_split,
    walk_forward,
)

from .conftest import synthetic_prices


@pytest.fixture
def win():
    f = prepare_frame(synthetic_prices(n=3500, seed=3), None)
    return Window(f, 299, len(f) - 1)


def test_efficiency_ratio_bounds():
    assert efficiency_ratio(np.arange(10.0)) == pytest.approx(1.0)
    assert efficiency_ratio(np.array([1.0, 2, 1, 2, 1])) == pytest.approx(0.0)


def test_runs_roundtrip():
    x = np.array([0, 0, 1, 1, 1, 0, 1], dtype=np.int8)
    runs = _runs(x)
    assert runs == [(0, 2), (1, 3), (0, 1), (1, 1)]
    rebuilt = _interleave([3, 1], [2, 1], 0, len(x))
    assert rebuilt.tolist() == x.tolist()


def test_monte_carlo_preserves_exposure(win):
    r = strategy_returns(win, 20, 100, ExecutionMode.NEXT_CLOSE, 0.0)
    from macross import crossover_signal
    from macross.signals import segment_positions

    _, b = segment_positions(crossover_signal(win.frame["close"], 20, 100).to_numpy(), ExecutionMode.NEXT_CLOSE)
    pos = b[win.start : win.end + 1].copy()
    pos[0] = 0
    mc = random_entry_monte_carlo(win, pos, n_sims=50)
    assert mc["time_in_market"] == pytest.approx(pos[1:].mean())
    assert 0 < mc["p_value_sharpe"] <= 1
    assert mc["random_sharpe"] == sorted(mc["random_sharpe"])


def test_lookahead_beats_honest_on_fast_windows(win):
    rows = {r["mode"]: r for r in lookahead_study(win, 5, 20, 0.0)}
    assert rows["lookahead"]["growth"] > rows["next_close"]["growth"]


def test_cost_sensitivity_monotone_and_breakeven(win):
    cs = cost_sensitivity(win, 10, 50, ExecutionMode.NEXT_CLOSE, bps_grid=(0, 10, 20, 40))
    cagrs = [r["strategy_cagr"] for r in cs["rows"]]
    assert cagrs == sorted(cagrs, reverse=True)
    be = cs["breakeven_bps_cagr"]
    assert be is None or be == float("inf") or be >= 0


def test_sweep_shape_and_stability(win):
    sw = parameter_sweep(win, ExecutionMode.NEXT_CLOSE, 0.0005, shorts=(10, 50, 100), longs=(50, 200, 250))
    assert np.isnan(sw["sharpe"][1, 0]) and np.isnan(sw["sharpe"][2, 0])  # short >= long skipped
    st = sweep_stability(sw, 50, 200)
    assert 0 <= st["percentile"] <= 1
    assert st["n_trials"] == int((~np.isnan(sw["sharpe"])).sum())


def test_train_test_and_walk_forward(win):
    split = win.frame.index[win.start + 1500]
    tt = train_test_split(win, ExecutionMode.NEXT_CLOSE, 0.0005, split)
    assert -1 <= tt["rank_correlation"] <= 1
    wf = walk_forward(win, ExecutionMode.NEXT_CLOSE, 0.0005, train_years=4, test_years=1)
    assert len(wf["folds"]) >= 3
    for f in wf["folds"]:
        assert f["train"][1] <= f["test"][0]  # never trains on test data
    assert set(wf["summary"]) == {"walk_forward", "fixed_50_200", "buy_hold"}


def test_regimes_cover_window(win):
    s = strategy_returns(win, 20, 100, ExecutionMode.NEXT_CLOSE, 0.0)
    b = buy_hold_returns(win, 0.0)
    reg = regime_analysis(win, s, b, block=126, threshold=0.15)
    assert len(reg["blocks"]) == (win.end - win.start) // 126 - (1 if (win.end - win.start) % 126 == 0 else 0)
    assert {"trending", "choppy"} & set(reg["summary"])


def test_deflated_sharpe_penalises_many_trials(win):
    r = strategy_returns(win, 20, 100, ExecutionMode.NEXT_CLOSE, 0.0)
    few = deflated_sharpe(r, win.rf, np.array([0.1, 0.2]), 252)
    many = deflated_sharpe(r, win.rf, np.random.default_rng(0).normal(0.2, 0.3, 500), 252)
    assert many["deflated_sharpe"] < few["deflated_sharpe"] or many["expected_max_sharpe_annual"] > few["expected_max_sharpe_annual"]


def test_claim_checks_pass_on_published_data_and_catch_a_flip():
    """The Research page's written claims hold for the shipped data, and a flipped number is caught."""
    import copy
    import json
    import sys
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(root / "engine" / "scripts"))
    from check_claims import claims

    data = json.loads((root / "web" / "public" / "data" / "research.json").read_text())
    assert all(check() for _, check in claims(data))
    flipped = copy.deepcopy(data)
    now = flipped["markets"]["US"]["subperiods"][2]
    now["strategy"]["cagr"] = now["buy_hold"]["cagr"] + 0.01  # crossover now leads after 2013
    failed = [text for text, check in claims(flipped) if not check()]
    assert any("after 2013" in t for t in failed)
