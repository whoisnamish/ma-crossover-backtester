"""Research studies built on the fast return path.

Every function takes a *prepared* frame (see :func:`macross.prepare_frame`) and
integer start/end positions, so all studies share exactly the same data, cash
rate and execution conventions as the interactive backtester.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import NormalDist
from typing import Callable, Iterable, Optional, Sequence

import numpy as np
import pandas as pd

from .backtest import fast_returns, window_positions
from .metrics import cagr, drawdown_series, periods_per_year, sharpe_ratio
from .signals import ExecutionMode, crossover_signal, segment_positions

DEFAULT_SHORTS: tuple[int, ...] = (5, 10, 15, 20, 30, 40, 50, 60, 75, 100)
DEFAULT_LONGS: tuple[int, ...] = (50, 75, 100, 125, 150, 175, 200, 250, 300)


@dataclass(frozen=True)
class Window:
    """A slice of a prepared frame: account opens in cash at ``start``'s close."""

    frame: pd.DataFrame
    start: int
    end: int

    @property
    def dates(self) -> pd.DatetimeIndex:
        return self.frame.index[self.start : self.end + 1]

    @property
    def rf(self) -> np.ndarray:
        rf = self.frame["rf_day"].to_numpy()[self.start : self.end + 1].copy()
        rf[0] = 0.0
        return rf


def summarize(returns: np.ndarray, win: Window, rf: Optional[np.ndarray] = None) -> dict[str, float]:
    """Headline stats for a return series over ``win``."""
    dates = win.dates
    rf = win.rf if rf is None else rf
    ppy = periods_per_year(dates)
    dd = drawdown_series(returns)
    return {
        "cagr": cagr(returns, dates),
        "sharpe": sharpe_ratio(returns, rf, ppy),
        "vol": float(returns[1:].std(ddof=1) * math.sqrt(ppy)),
        "max_drawdown": float(dd.min()),
        "growth": float(np.prod(1.0 + returns)),
    }


def strategy_returns(
    win: Window,
    short: int,
    long: int,
    mode: ExecutionMode,
    cost_rate: float,
    signal: Optional[np.ndarray] = None,
    earn_risk_free: bool = True,
) -> np.ndarray:
    """Daily returns of the crossover strategy over ``win``."""
    sig = crossover_signal(win.frame["close"], short, long).to_numpy() if signal is None else signal
    a, b = window_positions(sig, mode, win.start)
    return fast_returns(win.frame, a, b, win.start, cost_rate, earn_risk_free, win.end)


def buy_hold_returns(win: Window, cost_rate: float) -> np.ndarray:
    """Buy at the start close (one cost), hold to the end."""
    ones = np.ones(len(win.frame), dtype=np.int8)
    return fast_returns(win.frame, ones, ones, win.start, cost_rate, True, win.end)


# ---------------------------------------------------------------------------
# 1. Lookahead impact
# ---------------------------------------------------------------------------

LOOKAHEAD_ROWS = [
    (ExecutionMode.LOOKAHEAD, "Same-day (lookahead) — WRONG", 0),
    (ExecutionMode.SIGNAL_CLOSE, "At the signal close", 1),
    (ExecutionMode.NEXT_OPEN, "Next open (default)", 1),
    (ExecutionMode.NEXT_CLOSE, "Next close", 2),
]


def lookahead_study(win: Window, short: int, long: int, cost_rate: float) -> list[dict]:
    """Strategy stats under each execution assumption, same data and costs."""
    sig = crossover_signal(win.frame["close"], short, long).to_numpy()
    rows = []
    for mode, label, delay in LOOKAHEAD_ROWS:
        r = strategy_returns(win, short, long, mode, cost_rate, signal=sig)
        rows.append({"mode": mode.value, "label": label, "delay_days": delay, **summarize(r, win)})
    return rows


# ---------------------------------------------------------------------------
# 2. Cost sensitivity and breakeven
# ---------------------------------------------------------------------------


def cost_sensitivity(
    win: Window,
    short: int,
    long: int,
    mode: ExecutionMode,
    bps_grid: Sequence[float] = tuple(np.arange(0, 50.01, 2.5)),
    signal: Optional[np.ndarray] = None,
) -> dict:
    """Strategy vs buy-and-hold as per-side costs rise; breakeven cost.

    The breakeven is the per-side cost (bp) at which strategy CAGR equals
    buy-and-hold CAGR (buy-and-hold pays the same rate on its single purchase).
    ``None`` means the strategy trails buy-and-hold even at zero cost.
    """
    sig = crossover_signal(win.frame["close"], short, long).to_numpy() if signal is None else signal
    rows = []
    for bps in bps_grid:
        c = bps / 10_000
        s = summarize(strategy_returns(win, short, long, mode, c, signal=sig), win)
        b = summarize(buy_hold_returns(win, c), win)
        rows.append({"bps": float(bps), "strategy_cagr": s["cagr"], "strategy_sharpe": s["sharpe"], "bh_cagr": b["cagr"], "bh_sharpe": b["sharpe"]})

    def gap(bps: float, key: str) -> float:
        c = bps / 10_000
        s = summarize(strategy_returns(win, short, long, mode, c, signal=sig), win)
        b = summarize(buy_hold_returns(win, c), win)
        return s[key] - b[key]

    return {
        "rows": rows,
        "breakeven_bps_cagr": _breakeven(lambda x: gap(x, "cagr")),
        "breakeven_bps_sharpe": _breakeven(lambda x: gap(x, "sharpe")),
    }


def _breakeven(f, hi: float = 1000.0) -> Optional[float]:
    if f(0.0) <= 0:
        return None
    if f(hi) > 0:
        return float("inf")
    lo = 0.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if f(mid) > 0:
            lo = mid
        else:
            hi = mid
    return round((lo + hi) / 2, 2)


# ---------------------------------------------------------------------------
# 3. Parameter sweep
# ---------------------------------------------------------------------------


def parameter_sweep(
    win: Window,
    mode: ExecutionMode,
    cost_rate: float,
    shorts: Iterable[int] = DEFAULT_SHORTS,
    longs: Iterable[int] = DEFAULT_LONGS,
    keep_returns: bool = False,
    signal_fn: Optional[Callable[[int, int], np.ndarray]] = None,
    valid_fn: Optional[Callable[[int, int], bool]] = None,
) -> dict:
    """Sharpe and CAGR for every (short, long) pair with short < long.

    ``signal_fn(row, col)`` and ``valid_fn(row, col)`` generalise the grid to
    other rules (e.g. RSI period x buy threshold); by default it is the SMA
    crossover with ``short < long``.
    """
    shorts, longs = list(shorts), list(longs)
    valid_fn = valid_fn or (lambda a, b: a < b)
    sharpe = np.full((len(shorts), len(longs)), np.nan)
    growth = np.full_like(sharpe, np.nan)
    returns: dict[tuple[int, int], np.ndarray] = {}
    for i, s in enumerate(shorts):
        for j, l in enumerate(longs):
            if not valid_fn(s, l):
                continue
            r = strategy_returns(win, s, l, mode, cost_rate, signal=None if signal_fn is None else signal_fn(s, l))
            st = summarize(r, win)
            sharpe[i, j] = st["sharpe"]
            growth[i, j] = st["cagr"]
            if keep_returns:
                returns[(s, l)] = r
    out = {"shorts": shorts, "longs": longs, "sharpe": sharpe, "cagr": growth}
    if keep_returns:
        out["returns"] = returns
    return out


def sweep_stability(sweep: dict, short: int = 50, long: int = 200) -> dict:
    """Where (short, long) sits in the sweep: percentile, neighbours, best cell."""
    sh = sweep["sharpe"]
    shorts, longs = sweep["shorts"], sweep["longs"]
    valid = sh[~np.isnan(sh)]
    i, j = shorts.index(short), longs.index(long)
    val = sh[i, j]
    neigh = sh[max(i - 1, 0) : i + 2, max(j - 1, 0) : j + 2]
    neigh_vals = neigh[~np.isnan(neigh)]
    bi, bj = np.unravel_index(np.nanargmax(sh), sh.shape)
    return {
        "value": float(val),
        "percentile": float((valid < val).mean()),
        "neighbour_mean": float(neigh_vals.mean()),
        "neighbour_min": float(neigh_vals.min()),
        "grid_median": float(np.median(valid)),
        "best": {"short": shorts[bi], "long": longs[bj], "sharpe": float(sh[bi, bj])},
        "n_trials": int(valid.size),
    }


# ---------------------------------------------------------------------------
# 4. Out-of-sample: train/test split and walk-forward
# ---------------------------------------------------------------------------


def _spearman(x: np.ndarray, y: np.ndarray) -> float:
    rx = pd.Series(x).rank().to_numpy()
    ry = pd.Series(y).rank().to_numpy()
    return float(np.corrcoef(rx, ry)[0, 1])


def train_test_split(win: Window, mode: ExecutionMode, cost_rate: float, split_date: pd.Timestamp, default: tuple[int, int] = (50, 200)) -> dict:
    """Pick the best Sharpe parameters in-sample, then evaluate them out-of-sample.

    Signals are always computed on the full history (moving averages only look
    backwards), so the test period's first signals are valid without re-warming.
    Also reports the rank correlation between in-sample and out-of-sample Sharpe
    across the whole grid: near zero means in-sample ranking has little
    predictive value (overfitting risk).
    """
    split = int(win.frame.index.searchsorted(split_date))
    train = Window(win.frame, win.start, split)
    test = Window(win.frame, split, win.end)
    ins = parameter_sweep(train, mode, cost_rate)
    oos = parameter_sweep(test, mode, cost_rate)
    bi, bj = np.unravel_index(np.nanargmax(ins["sharpe"]), ins["sharpe"].shape)
    best = (ins["shorts"][bi], ins["longs"][bj])
    mask = ~np.isnan(ins["sharpe"])

    def stats(w: Window, params: tuple[int, int]) -> dict:
        return summarize(strategy_returns(w, params[0], params[1], mode, cost_rate), w)

    return {
        "split_date": str(win.frame.index[split].date()),
        "train": {"start": str(train.dates[0].date()), "end": str(train.dates[-1].date())},
        "test": {"start": str(test.dates[0].date()), "end": str(test.dates[-1].date())},
        "best_in_sample": {"short": best[0], "long": best[1]},
        "in_sample": {"best": stats(train, best), "default": stats(train, default), "buy_hold": summarize(buy_hold_returns(train, cost_rate), train)},
        "out_of_sample": {"best": stats(test, best), "default": stats(test, default), "buy_hold": summarize(buy_hold_returns(test, cost_rate), test)},
        "rank_correlation": _spearman(ins["sharpe"][mask], oos["sharpe"][mask]),
        "best_in_sample_oos_percentile": float((oos["sharpe"][mask] < oos["sharpe"][bi, bj]).mean()),
    }


def walk_forward(
    win: Window,
    mode: ExecutionMode,
    cost_rate: float,
    train_years: int = 10,
    test_years: int = 2,
    default: tuple[int, int] = (50, 200),
) -> dict:
    """Rolling walk-forward: optimise on ``train_years``, trade the next ``test_years``.

    Each fold re-selects the best in-sample Sharpe parameters. The out-of-sample
    returns of every fold are stitched into one track record and compared with
    a fixed 50/200 and buy-and-hold over exactly the same days.
    """
    idx = win.frame.index
    first = idx[win.start]
    folds = []
    stitched_parts: list[np.ndarray] = []
    default_parts: list[np.ndarray] = []
    bh_parts: list[np.ndarray] = []
    oos_dates: list[pd.Timestamp] = []
    held_best = held_def = held_bh = 0  # every track starts in cash at the first OOS close
    t = first + pd.DateOffset(years=train_years)
    while True:
        test_end_date = t + pd.DateOffset(years=test_years)
        tr_start = int(idx.searchsorted(t - pd.DateOffset(years=train_years)))
        tr_end = int(idx.searchsorted(t)) - 1
        te_end = min(int(idx.searchsorted(test_end_date)) - 1, win.end)
        if tr_end >= win.end or te_end - tr_end < 20:
            break
        train = Window(win.frame, max(tr_start, win.start), tr_end)
        test = Window(win.frame, tr_end, te_end)
        sw = parameter_sweep(train, mode, cost_rate)
        bi, bj = np.unravel_index(np.nanargmax(sw["sharpe"]), sw["sharpe"].shape)
        params = (sw["shorts"][bi], sw["longs"][bj])
        r_best, held_best = _rule_returns(test, params, mode, cost_rate, held_best)
        r_def, held_def = _rule_returns(test, default, mode, cost_rate, held_def)
        r_bh, held_bh = _rule_returns(test, None, mode, cost_rate, held_bh)
        folds.append(
            {
                "train": [str(train.dates[0].date()), str(train.dates[-1].date())],
                "test": [str(test.dates[0].date()), str(test.dates[-1].date())],
                "chosen": {"short": params[0], "long": params[1]},
                "in_sample_sharpe": float(sw["sharpe"][bi, bj]),
                "oos": summarize(r_best, test),
                "oos_default": summarize(r_def, test),
                "oos_buy_hold": summarize(r_bh, test),
            }
        )
        stitched_parts.append(r_best[1:])
        default_parts.append(r_def[1:])
        bh_parts.append(r_bh[1:])
        oos_dates.extend(test.dates[1:])
        t = test_end_date
        if te_end >= win.end:
            break
    if not folds:
        return {"folds": [], "summary": None}
    first_oos = int(idx.searchsorted(oos_dates[0])) - 1
    span = Window(win.frame, first_oos, int(idx.searchsorted(oos_dates[-1])))
    series = {k: np.r_[0.0, np.concatenate(v)] for k, v in (("walk_forward", stitched_parts), ("fixed_50_200", default_parts), ("buy_hold", bh_parts))}
    return {
        "train_years": train_years,
        "test_years": test_years,
        "folds": folds,
        "summary": {k: summarize(v, span) for k, v in series.items()},
        "series": _monthly_series(span.dates, {k: np.cumprod(1 + v) for k, v in series.items()}),
    }


def _monthly_series(dates: pd.DatetimeIndex, series: dict[str, np.ndarray]) -> dict:
    """Keep the last observation of each month (charts do not need daily points)."""
    months = dates.year * 12 + dates.month
    keep = np.r_[months[1:] != months[:-1], True]
    keep[0] = True
    return {"dates": [str(d.date()) for d in dates[keep]], **{k: v[keep].tolist() for k, v in series.items()}}


def _rule_returns(test: Window, params: Optional[tuple[int, int]], mode: ExecutionMode, cost_rate: float, held: int) -> tuple[np.ndarray, int]:
    """Returns over ``test`` for a rule (``None`` = buy-and-hold) entering it holding ``held``.

    A trade is charged on the first day only if the rule's position differs from
    what the account already holds, so parameter switches between folds cost
    exactly one trade and unchanged positions cost nothing.
    """
    if params is None:
        a = b = np.ones(len(test.frame), dtype=np.int8)
    else:
        sig = crossover_signal(test.frame["close"], params[0], params[1]).to_numpy()
        a, b = segment_positions(sig, mode)
        if mode is ExecutionMode.NEXT_OPEN:
            a = a.copy()
            a[test.start + 1] = held
    r = fast_returns(test.frame, a, b, test.start, cost_rate, True, test.end, initial_position=held)
    return r, int(b[test.end])


# ---------------------------------------------------------------------------
# 5. Regimes (Kaufman efficiency ratio)
# ---------------------------------------------------------------------------


def efficiency_ratio(close: np.ndarray) -> float:
    """Kaufman efficiency ratio: |net move| / sum of |daily moves|, in [0, 1].

    1 = a straight line (pure trend); near 0 = lots of back-and-forth (chop).
    """
    moves = np.abs(np.diff(close)).sum()
    return float(abs(close[-1] - close[0]) / moves) if moves > 0 else 0.0


def regime_analysis(
    win: Window,
    strat: np.ndarray,
    bench: np.ndarray,
    block: int = 126,
    threshold: float = 0.20,
) -> dict:
    """Split the window into consecutive ``block``-day periods, label each by its ER.

    Trending: ER >= ``threshold``; choppy otherwise. For each label we report the
    average annualised return of strategy and buy-and-hold and how often the
    strategy beat buy-and-hold. Labels are assigned *after the fact*; this is a
    diagnostic of when the strategy works, not a tradable signal.
    """
    close = win.frame["close"].to_numpy()[win.start : win.end + 1]
    dates = win.dates
    blocks = []
    for k in range(0, len(close) - block, block):
        seg = slice(k, k + block + 1)
        er = efficiency_ratio(close[seg])
        s = float(np.prod(1 + strat[k + 1 : k + block + 1]) - 1)
        b = float(np.prod(1 + bench[k + 1 : k + block + 1]) - 1)
        direction = "up" if close[k + block] >= close[k] else "down"
        blocks.append({"start": str(dates[k].date()), "end": str(dates[k + block].date()), "er": er, "regime": "trending" if er >= threshold else "choppy", "direction": direction, "strategy": s, "buy_hold": b})
    df = pd.DataFrame(blocks)
    years = block / periods_per_year(dates)
    summary = {}
    for (label, direction), g in df.groupby(["regime", "direction"]):
        summary[f"{label}_{direction}"] = _regime_row(g, years)
    for label, g in df.groupby("regime"):
        summary[label] = _regime_row(g, years)
    return {"block_days": block, "threshold": threshold, "blocks": blocks, "summary": summary, "er_median": float(df["er"].median())}


def _regime_row(g: pd.DataFrame, years: float) -> dict:
    ann = lambda x: float((1 + x).prod() ** (1 / (len(x) * years)) - 1)  # noqa: E731
    return {
        "periods": int(len(g)),
        "strategy_ann": ann(g["strategy"]),
        "buy_hold_ann": ann(g["buy_hold"]),
        "strategy_beats_pct": float((g["strategy"] > g["buy_hold"]).mean()),
    }


# ---------------------------------------------------------------------------
# 6. Skill vs luck
# ---------------------------------------------------------------------------


def random_entry_monte_carlo(win: Window, position: np.ndarray, n_sims: int = 1000, cost_rate: float = 0.0, seed: int = 42) -> dict:
    """Compare a strategy with random strategies holding the same exposure.

    ``position`` is the strategy's held position at each close in the window
    (length ``end-start+1``). Its long and cash spells are shuffled
    independently and re-interleaved, so every random strategy has the *same*
    number of trades, the same time in market and the same spell lengths; only
    the timing is random. Positions apply from the next close (close-to-close).
    """
    rng = np.random.default_rng(seed)
    pos = np.asarray(position, dtype=np.int8)
    runs = _runs(pos[1:])
    longs = [l for v, l in runs if v == 1]
    cashes = [l for v, l in runs if v == 0]
    first = runs[0][0] if runs else 0
    frame = win.frame
    n = win.end - win.start + 1

    def evaluate(p: np.ndarray) -> tuple[float, float]:
        full = np.zeros(len(frame), dtype=np.int8)
        full[win.start + 1 : win.end + 1] = p
        r = fast_returns(frame, full, full, win.start, cost_rate, True, win.end)
        s = summarize(r, win)
        return s["sharpe"], s["cagr"]

    actual_sharpe, actual_cagr = evaluate(pos[1:])
    sharpes = np.empty(n_sims)
    cagrs = np.empty(n_sims)
    for k in range(n_sims):
        L = rng.permutation(longs) if longs else []
        C = rng.permutation(cashes) if cashes else []
        start_val = first if rng.random() < 0.5 or not (longs and cashes) else 1 - first
        p = _interleave(L, C, start_val, n - 1)
        sharpes[k], cagrs[k] = evaluate(p)
    return {
        "n_sims": n_sims,
        "actual": {"sharpe": actual_sharpe, "cagr": actual_cagr},
        "random_sharpe": np.percentile(sharpes, [5, 25, 50, 75, 95]).tolist(),
        "random_cagr": np.percentile(cagrs, [5, 25, 50, 75, 95]).tolist(),
        "p_value_sharpe": float((np.sum(sharpes >= actual_sharpe) + 1) / (n_sims + 1)),
        "p_value_cagr": float((np.sum(cagrs >= actual_cagr) + 1) / (n_sims + 1)),
        "sharpe_hist": _hist(sharpes),
        "time_in_market": float(pos[1:].mean()),
        "spells": len(longs),
    }


def _runs(x: np.ndarray) -> list[tuple[int, int]]:
    if len(x) == 0:
        return []
    change = np.flatnonzero(np.diff(x)) + 1
    starts = np.r_[0, change]
    ends = np.r_[change, len(x)]
    return [(int(x[s]), int(e - s)) for s, e in zip(starts, ends)]


def _interleave(longs: Sequence[int], cashes: Sequence[int], first: int, n: int) -> np.ndarray:
    out = np.zeros(n, dtype=np.int8)
    li, ci, k, cur = 0, 0, 0, first
    while k < n and (li < len(longs) or ci < len(cashes)):
        if cur == 1 and li < len(longs):
            out[k : k + longs[li]] = 1
            k += longs[li]
            li += 1
        elif cur == 0 and ci < len(cashes):
            k += cashes[ci]
            ci += 1
        cur = 1 - cur
    return out


def _hist(x: np.ndarray, bins: int = 30) -> dict:
    counts, edges = np.histogram(x, bins=bins)
    return {"counts": counts.tolist(), "edges": edges.tolist()}


def deflated_sharpe(returns: np.ndarray, rf: np.ndarray, trial_sharpes: np.ndarray, ppy: float) -> dict:
    """Deflated Sharpe ratio (Bailey & López de Prado, 2014).

    The probability that the true Sharpe exceeds the best Sharpe we would expect
    from ``N`` unskilled trials with the observed dispersion of trial Sharpes,
    adjusted for skew and fat tails. Values below 0.95 mean the result is not
    significant once the number of parameter combinations tried is accounted for.
    """
    nd = NormalDist()
    ex = (returns - rf)[1:]
    T = len(ex)
    sr = ex.mean() / ex.std(ddof=1)  # per-period
    trials = np.asarray(trial_sharpes, dtype=float) / math.sqrt(ppy)
    trials = trials[~np.isnan(trials)]
    N = len(trials)
    var_sr = float(np.var(trials, ddof=1)) if N > 1 else 0.0
    gamma = 0.5772156649
    if N > 1 and var_sr > 0:
        sr0 = math.sqrt(var_sr) * ((1 - gamma) * nd.inv_cdf(1 - 1 / N) + gamma * nd.inv_cdf(1 - 1 / (N * math.e)))
    else:
        sr0 = 0.0
    skew = float(pd.Series(ex).skew())
    kurt = float(pd.Series(ex).kurt()) + 3.0
    denom = math.sqrt(max(1 - skew * sr + (kurt - 1) / 4 * sr**2, 1e-12))
    z = (sr - sr0) * math.sqrt(T - 1) / denom
    psr0 = (sr - 0) * math.sqrt(T - 1) / denom
    return {
        "n_trials": N,
        "sharpe_annual": float(sr * math.sqrt(ppy)),
        "expected_max_sharpe_annual": float(sr0 * math.sqrt(ppy)),
        "deflated_sharpe": float(nd.cdf(z)),
        "probabilistic_sharpe_vs_zero": float(nd.cdf(psr0)),
        "skew": skew,
        "kurtosis": kurt,
    }
