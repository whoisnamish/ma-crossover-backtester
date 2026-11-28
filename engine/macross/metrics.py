"""Performance metrics.

All return-based metrics use *time-weighted* daily returns, so monthly
contributions do not distort them. The money-weighted return (IRR) is computed
separately from the actual cash flows.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Optional, Sequence

import numpy as np
import pandas as pd

from .backtest import SimResult


@dataclass
class Metrics:
    """Summary statistics for one arm of a backtest."""

    cumulative_return: float
    cagr: float
    volatility: float
    sharpe: float
    sortino: float
    max_drawdown: float
    max_drawdown_days: int
    """Longest peak-to-recovery spell, calendar days (open spells run to the end)."""
    max_drawdown_peak: Optional[str]
    max_drawdown_trough: Optional[str]
    calmar: float
    time_in_market: float
    trades: int
    win_rate: Optional[float]
    avg_holding_days: Optional[float]
    turnover: float
    """Traded notional divided by average equity, per year."""
    costs_paid: float
    cost_drag_pct_of_invested: float
    cost_drag_cagr: float
    """CAGR lost to costs, in percentage points (gross CAGR - net CAGR)."""
    final_value: float
    total_contributed: float
    irr: Optional[float]
    years: float

    def to_dict(self) -> dict:
        return asdict(self)


def periods_per_year(dates: pd.DatetimeIndex) -> float:
    """Observed trading days per year (≈252 in the US, ≈245 in Japan)."""
    years = (dates[-1] - dates[0]).days / 365.25
    return (len(dates) - 1) / years if years > 0 else 252.0


def cagr(returns: np.ndarray, dates: pd.DatetimeIndex) -> float:
    """Compound annual growth rate from daily returns (``returns[0]`` is the start)."""
    years = (dates[-1] - dates[0]).days / 365.25
    growth = float(np.prod(1.0 + returns))
    if years <= 0 or growth <= 0:
        return -1.0 if growth <= 0 else 0.0
    return growth ** (1.0 / years) - 1.0


def sharpe_ratio(returns: np.ndarray, rf: np.ndarray, ppy: float) -> float:
    """Annualised Sharpe ratio of daily excess returns (sample std, ddof=1)."""
    ex = (returns - rf)[1:]
    sd = ex.std(ddof=1)
    return float(ex.mean() / sd * np.sqrt(ppy)) if sd > 0 else 0.0


def sortino_ratio(returns: np.ndarray, rf: np.ndarray, ppy: float) -> float:
    """Annualised Sortino ratio: mean excess return over downside deviation (target = rf)."""
    ex = (returns - rf)[1:]
    downside = np.sqrt(np.mean(np.minimum(ex, 0.0) ** 2))
    return float(ex.mean() / downside * np.sqrt(ppy)) if downside > 0 else 0.0


def drawdown_series(returns: np.ndarray) -> np.ndarray:
    """Drawdown from the running peak of the TWR index (0 = at a high, -0.3 = 30% below)."""
    idx = np.cumprod(1.0 + returns)
    peak = np.maximum.accumulate(idx)
    return idx / peak - 1.0


def max_drawdown_info(returns: np.ndarray, dates: pd.DatetimeIndex) -> tuple[float, int, Optional[str], Optional[str]]:
    """Return (max drawdown, longest underwater spell in calendar days, peak date, trough date)."""
    dd = drawdown_series(returns)
    trough = int(np.argmin(dd))
    mdd = float(dd[trough])
    peak = int(np.argmax(np.cumprod(1.0 + returns)[: trough + 1])) if trough > 0 else 0
    longest = 0
    spell_start: Optional[int] = None
    for i, d in enumerate(dd):
        if d < 0 and spell_start is None:
            spell_start = i - 1 if i > 0 else 0
        elif d >= 0 and spell_start is not None:
            longest = max(longest, (dates[i] - dates[spell_start]).days)
            spell_start = None
    if spell_start is not None:
        longest = max(longest, (dates[-1] - dates[spell_start]).days)
    if mdd >= 0:
        return 0.0, 0, None, None
    return mdd, longest, str(dates[peak].date()), str(dates[trough].date())


def xirr(amounts: Sequence[float], dates: Sequence[pd.Timestamp]) -> Optional[float]:
    """Money-weighted annual return (IRR) for dated cash flows.

    Sign convention: deposits negative, final value positive. Solved by bisection
    on the annual rate, which is robust where Newton's method can diverge.
    """
    amt = np.asarray(amounts, dtype=float)
    t = np.array([(pd.Timestamp(d) - pd.Timestamp(dates[0])).days / 365.0 for d in dates])
    if not (np.any(amt < 0) and np.any(amt > 0)):
        return None

    def npv(r: float) -> float:
        return float(np.sum(amt / np.power(1.0 + r, t)))

    lo, hi = -0.9999, 10.0
    f_lo, f_hi = npv(lo), npv(hi)
    if f_lo * f_hi > 0:
        return None
    for _ in range(200):
        mid = (lo + hi) / 2
        f_mid = npv(mid)
        if abs(f_mid) < 1e-9:
            break
        if f_lo * f_mid < 0:
            hi, f_hi = mid, f_mid
        else:
            lo, f_lo = mid, f_mid
    return (lo + hi) / 2


def compute_metrics(sim: SimResult, rf: np.ndarray, gross: Optional[SimResult] = None) -> Metrics:
    """Compute :class:`Metrics` for one simulated arm.

    Args:
        sim: the simulated arm.
        rf: per-day cash return aligned with ``sim.returns`` (``rf[0]`` ignored).
        gross: the same strategy run with zero costs, for cost-drag figures.
    """
    r, dates = sim.returns, sim.dates
    ppy = periods_per_year(dates)
    years = (dates[-1] - dates[0]).days / 365.25
    growth = float(np.prod(1.0 + r))
    c = cagr(r, dates)
    vol = float(r[1:].std(ddof=1) * np.sqrt(ppy))
    mdd, mdd_days, peak, trough = max_drawdown_info(r, dates)
    closed = [t for t in sim.trades if not t.open]
    wins = [t for t in closed if t.return_pct > 0]
    holding = [t.holding_days for t in sim.trades]
    avg_equity = float(np.mean(sim.value))
    turnover = sim.traded_notional / avg_equity / years if years > 0 and avg_equity > 0 else 0.0
    invested = sim.total_contributed
    gross_cagr = cagr(gross.returns, gross.dates) if gross is not None else c
    flows = list(-sim.contributions[sim.contributions > 0])
    flow_dates = list(dates[sim.contributions > 0])
    flows.append(float(sim.value[-1]))
    flow_dates.append(dates[-1])
    return Metrics(
        cumulative_return=growth - 1.0,
        cagr=c,
        volatility=vol,
        sharpe=sharpe_ratio(r, rf, ppy),
        sortino=sortino_ratio(r, rf, ppy),
        max_drawdown=mdd,
        max_drawdown_days=mdd_days,
        max_drawdown_peak=peak,
        max_drawdown_trough=trough,
        calmar=c / abs(mdd) if mdd < 0 else 0.0,
        time_in_market=float(sim.time_in_market[1:].mean()),
        trades=len(sim.trades),
        win_rate=len(wins) / len(closed) if closed else None,
        avg_holding_days=float(np.mean(holding)) if holding else None,
        turnover=turnover,
        costs_paid=sim.costs_paid,
        cost_drag_pct_of_invested=sim.costs_paid / invested if invested > 0 else 0.0,
        cost_drag_cagr=gross_cagr - c,
        final_value=float(sim.value[-1]),
        total_contributed=invested,
        irr=xirr(flows, flow_dates),
        years=years,
    )
