"""Core backtest simulator.

The simulator walks the trading days of a prepared market frame (see
:func:`prepare_frame`) and applies, for each day ``t``:

1. an optional trade at the prior close (start of the overnight segment),
2. the overnight move (asset ``O[t]/C[t-1]``, or cash earning the risk-free rate),
3. an optional trade at the open (start of the intraday segment),
4. the intraday move (asset ``C[t]/O[t]``, or cash),
5. a monthly contribution, if any, deposited after the close.

Each trade multiplies the portfolio by ``(1 - c)`` where ``c`` is the per-side cost
rate, so costs are deducted on *every* buy and sell. Prices are adjusted
(split- and dividend-adjusted), so being long earns total return when the data
source provides dividends.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Optional

import numpy as np
import pandas as pd

from .costs import CostModel
from .rules import Rule, rule_lines, rule_signal
from .signals import ExecutionMode, segment_positions

TRADING_DAYS_FALLBACK = 252


@dataclass(frozen=True)
class BacktestConfig:
    """User-facing settings for one backtest."""

    short_window: int = 50
    long_window: int = 200
    execution: ExecutionMode = ExecutionMode.NEXT_OPEN
    costs: CostModel = field(default_factory=CostModel)
    initial_capital: float = 10_000.0
    monthly_contribution: float = 0.0
    earn_risk_free: bool = True
    start: Optional[date] = None
    end: Optional[date] = None
    rule_kind: str = "sma_cross"
    """Which rule to run (see :mod:`macross.rules`); ``short_window``/``long_window`` are its parameters."""
    rsi_low: float = 30.0
    rsi_high: float = 70.0

    @property
    def rule(self) -> Rule:
        return Rule(self.rule_kind, self.short_window, self.long_window, self.rsi_low, self.rsi_high)

    def __post_init__(self) -> None:
        self.rule.validate()
        if self.initial_capital <= 0:
            raise ValueError("Initial capital must be positive.")
        if self.monthly_contribution < 0:
            raise ValueError("Monthly contribution cannot be negative.")


@dataclass
class Trade:
    """One completed (or still open) round trip."""

    entry_date: pd.Timestamp
    entry_price: float
    exit_date: Optional[pd.Timestamp]
    exit_price: Optional[float]
    return_pct: float
    holding_days: int
    open: bool


@dataclass
class SimResult:
    """Output of :func:`simulate` for one arm (strategy or buy-and-hold)."""

    dates: pd.DatetimeIndex
    value: np.ndarray
    """Account value at each close, including contributions."""
    returns: np.ndarray
    """Time-weighted daily returns (flows excluded); ``returns[0] == 0`` at the start date."""
    position: np.ndarray
    """Position held at each close (1 = long, 0 = cash)."""
    time_in_market: np.ndarray
    """Fraction of each day spent long (0, 0.5 or 1 for split days)."""
    costs_paid: float
    traded_notional: float
    contributions: np.ndarray
    """Cash deposited at each close (index 0 = initial capital)."""
    trades: list[Trade]
    exec_markers: list[dict]
    """Buy/sell markers: date, price, side."""

    @property
    def twr_index(self) -> np.ndarray:
        """Growth of 1 unit, ignoring contributions."""
        return np.cumprod(1.0 + self.returns)

    @property
    def total_contributed(self) -> float:
        return float(self.contributions.sum())


def prepare_frame(prices: pd.DataFrame, rf_annual_pct: Optional[pd.Series] = None) -> pd.DataFrame:
    """Align prices with a risk-free series and compute per-day cash accrual.

    Args:
        prices: DataFrame indexed by date with ``open``, ``close`` (adjusted) and
            optionally ``open_valid``.
        rf_annual_pct: annualised risk-free rate in percent, any frequency; it is
            forward-filled onto trading days. ``None`` means 0%.

    Returns:
        Copy of ``prices`` with ``open_eff`` (open, or the close when the open is
        unusable) and ``rf_day`` (cash return earned over each close-to-close
        period, using the actual calendar-day gap).
    """
    df = prices.copy()
    if "open_valid" not in df:
        df["open_valid"] = df["open"].notna() & (df["open"] > 0)
    df["open_eff"] = np.where(df["open_valid"], df["open"], df["close"])
    if rf_annual_pct is None or len(rf_annual_pct) == 0:
        rate = pd.Series(0.0, index=df.index)
    else:
        rf = rf_annual_pct.sort_index()
        rf = rf[~rf.index.duplicated(keep="last")]
        rate = rf.reindex(rf.index.union(df.index)).ffill().reindex(df.index)
        rate = rate.bfill().fillna(0.0)
    gap_days = df.index.to_series().diff().dt.days.fillna(1).clip(lower=1).to_numpy()
    df["rf_annual_pct"] = rate.to_numpy()
    df["rf_day"] = np.power(1.0 + np.maximum(rate.to_numpy(), -99.0) / 100.0, gap_days / 365.0) - 1.0
    return df


def contribution_days(index: pd.DatetimeIndex, start_pos: int) -> np.ndarray:
    """Boolean mask: first trading day of each month after the start month."""
    mask = np.zeros(len(index), dtype=bool)
    months = index.year * 12 + index.month
    first_of_month = np.r_[True, months[1:] != months[:-1]]
    mask[start_pos + 1 :] = first_of_month[start_pos + 1 :]
    return mask


def simulate(
    frame: pd.DataFrame,
    overnight: np.ndarray,
    intraday: np.ndarray,
    start_pos: int,
    cost_rate: float,
    initial_capital: float,
    monthly_contribution: float = 0.0,
    earn_risk_free: bool = True,
    end_pos: Optional[int] = None,
) -> SimResult:
    """Run the day-by-day account simulation between ``start_pos`` and ``end_pos``.

    The account starts in cash at the close of ``frame.index[start_pos]``.

    Args:
        frame: output of :func:`prepare_frame`.
        overnight: position array ``a`` (full length of ``frame``).
        intraday: position array ``b`` (full length of ``frame``).
        start_pos: integer position of the start date.
        cost_rate: cost per side as a fraction.
        initial_capital: cash at the start.
        monthly_contribution: cash added after the close on the first trading day
            of each month; it buys into the position held at that point.
        earn_risk_free: whether cash earns ``rf_day``.
        end_pos: last integer position to include (default: last row).
    """
    end_pos = len(frame) - 1 if end_pos is None else end_pos
    idx = frame.index[start_pos : end_pos + 1]
    n = len(idx)
    close = frame["close"].to_numpy(dtype=float)
    open_eff = frame["open_eff"].to_numpy(dtype=float)
    rf = frame["rf_day"].to_numpy(dtype=float) if earn_risk_free else np.zeros(len(frame))
    contrib_mask = contribution_days(frame.index, start_pos)
    c = cost_rate

    value = np.empty(n)
    returns = np.zeros(n)
    held = np.zeros(n, dtype=np.int8)
    tim = np.zeros(n)
    contributions = np.zeros(n)
    value[0] = initial_capital
    contributions[0] = initial_capital
    costs_paid = 0.0
    notional = 0.0
    pending_cash = 0.0  # deposited at the previous close, still in cash
    twr = 1.0
    prev_b = 0
    trades: list[Trade] = []
    markers: list[dict] = []
    entry: Optional[dict] = None

    for k in range(1, n):
        t = start_pos + k
        a_t = int(overnight[t])
        b_t = int(intraday[t])
        v = value[k - 1]
        twr_start = twr

        # (1) trade at the previous close, before the overnight segment
        if a_t != prev_b:
            traded = v if a_t == 1 else v - pending_cash  # a sell leaves new cash untouched
            cost = c * traded
            costs_paid += cost
            notional += traded
            v -= cost
            twr *= 1 - c
            date_prev, px = frame.index[t - 1], float(close[t - 1])
            if a_t == 1:
                markers.append({"date": date_prev, "price": px, "side": "buy"})
                entry = {"date": date_prev, "price": px, "twr": twr_start, "k": k - 1}
            else:
                markers.append({"date": date_prev, "price": px, "side": "sell"})
                trades.append(_close_trade(entry, date_prev, px, twr, k - 1))
                entry = None
        elif a_t == 1 and pending_cash > 0:
            # contribution joins an existing long position: it has to be bought
            cost = c * pending_cash
            costs_paid += cost
            notional += pending_cash
            v -= cost
        pending_cash = 0.0

        # (2) overnight segment: close[t-1] -> open[t]
        g_o = open_eff[t] / close[t - 1] if a_t else 1.0 + rf[t]
        v *= g_o
        twr *= g_o

        # (3) trade at the open, before the intraday segment
        if b_t != a_t:
            cost = c * v
            costs_paid += cost
            notional += v
            date_t, px = frame.index[t], float(open_eff[t])
            if b_t == 1:
                markers.append({"date": date_t, "price": px, "side": "buy"})
                entry = {"date": date_t, "price": px, "twr": twr, "k": k}
            v -= cost
            twr *= 1 - c
            if b_t == 0:
                markers.append({"date": date_t, "price": px, "side": "sell"})
                trades.append(_close_trade(entry, date_t, px, twr, k))
                entry = None

        # (4) intraday segment: open[t] -> close[t]
        g_i = close[t] / open_eff[t] if b_t else 1.0
        v *= g_i
        twr *= g_i

        returns[k] = twr / twr_start - 1.0
        tim[k] = 0.5 * a_t + 0.5 * b_t

        # (5) contribution after the close
        if monthly_contribution > 0 and contrib_mask[t]:
            v += monthly_contribution
            contributions[k] = monthly_contribution
            pending_cash = monthly_contribution
        value[k] = v
        held[k] = b_t
        prev_b = b_t

    if entry is not None:
        trades.append(
            Trade(
                entry_date=entry["date"],
                entry_price=entry["price"],
                exit_date=None,
                exit_price=None,
                return_pct=twr / entry["twr"] - 1.0,
                holding_days=(n - 1) - entry["k"],
                open=True,
            )
        )

    return SimResult(
        dates=idx,
        value=value,
        returns=returns,
        position=held,
        time_in_market=tim,
        costs_paid=costs_paid,
        traded_notional=notional,
        contributions=contributions,
        trades=trades,
        exec_markers=markers,
    )


def _close_trade(entry: Optional[dict], exit_date: pd.Timestamp, exit_price: float, twr_after_exit: float, k_exit: int) -> Trade:
    if entry is None:  # selling a position that pre-dated the window (should not happen)
        return Trade(exit_date, exit_price, exit_date, exit_price, 0.0, 0, False)
    return Trade(
        entry_date=entry["date"],
        entry_price=entry["price"],
        exit_date=exit_date,
        exit_price=exit_price,
        return_pct=twr_after_exit / entry["twr"] - 1.0,
        holding_days=k_exit - entry["k"],
        open=False,
    )
# ---------------------------------------------------------------------------
# High-level API
# ---------------------------------------------------------------------------


@dataclass
class BacktestRun:
    """Everything produced by :func:`run_backtest`."""

    config: BacktestConfig
    frame: pd.DataFrame
    signal: pd.Series
    lines: list[tuple[str, pd.Series]]
    """Indicator lines for the price chart (label, series), 0 to 2 of them."""
    start_pos: int
    end_pos: int
    strategy: SimResult
    benchmark: SimResult
    strategy_gross: SimResult
    """Strategy with zero costs, for the cost-drag figure."""
    rf_returns: np.ndarray
    warnings: list[str]


MIN_TRADING_DAYS = 60


def resolve_window(
    frame: pd.DataFrame,
    long_window: int,
    start: Optional[date],
    end: Optional[date],
    min_days: int = MIN_TRADING_DAYS,
) -> tuple[int, int, list[str]]:
    """Find integer start/end positions so the rule's signal is valid on the start date.

    ``long_window`` is the number of days of warm-up the rule needs. History
    before ``start`` is used as warm-up. If there is not enough history, the
    start moves forward to the first day the signal exists and a warning is
    returned. Raises ``ValueError`` when fewer than ``min_days``
    trading days remain after warm-up.
    """
    warnings: list[str] = []
    first_valid = long_window - 1
    idx = frame.index
    start_pos = 0 if start is None else int(idx.searchsorted(pd.Timestamp(start)))
    end_pos = len(idx) - 1 if end is None else int(idx.searchsorted(pd.Timestamp(end), side="right")) - 1
    if start_pos < first_valid:
        if start is not None:
            warnings.append(
                f"Not enough history before {pd.Timestamp(start).date()} for the rule's {long_window}-day warm-up; "
                f"the backtest starts on {idx[first_valid].date()} instead."
            )
        start_pos = first_valid
    if end_pos - start_pos < min_days:
        raise ValueError(
            f"Too little data: need the {long_window}-day warm-up plus at least {min_days} trading days. "
            "Pick an earlier start date, a later end date, or shorter windows."
        )
    return start_pos, end_pos, warnings


def window_positions(signal: np.ndarray, mode: ExecutionMode, start_pos: int) -> tuple[np.ndarray, np.ndarray]:
    """Segment positions for an account that is in cash at the close of ``start_pos``.

    For ``next_open`` the overnight position on the first day must equal the
    starting (cash) position, since no order could have been filled at an open
    before the account existed.
    """
    a, b = segment_positions(signal, mode)
    if ExecutionMode(mode) is ExecutionMode.NEXT_OPEN and start_pos + 1 < len(a):
        a = a.copy()
        a[start_pos + 1] = 0
    return a, b


def run_backtest(
    prices: pd.DataFrame,
    config: BacktestConfig,
    rf_annual_pct: Optional[pd.Series] = None,
    min_days: int = MIN_TRADING_DAYS,
    signal_close: Optional[pd.Series] = None,
) -> BacktestRun:
    """Run the strategy and a buy-and-hold benchmark on the same data and cash flows.

    Args:
        prices: DataFrame with ``open``, ``close`` (adjusted) and optional ``open_valid``.
        config: strategy settings.
        rf_annual_pct: risk-free rate (annual %) for cash; ignored if
            ``config.earn_risk_free`` is False.
        min_days: minimum trading days required after warm-up.
        signal_close: optional series to compute signals from (e.g. yen prices
            when ``prices`` are converted to dollars); defaults to ``prices``.
    """
    frame = prepare_frame(prices, rf_annual_pct)
    rule = config.rule
    start_pos, end_pos, warnings = resolve_window(frame, rule.warmup, config.start, config.end, min_days)
    src = frame["close"] if signal_close is None else signal_close.reindex(frame.index).ffill()
    signal = rule_signal(src, rule)
    a, b = window_positions(signal.to_numpy(), config.execution, start_pos)
    if ExecutionMode(config.execution) is ExecutionMode.NEXT_OPEN:
        invalid = int((~frame["open_valid"].iloc[start_pos : end_pos + 1]).sum())
        if invalid:
            warnings.append(
                f"{invalid} day(s) have no usable opening price; trades on those days fill at the close instead."
            )
    ones = np.ones(len(frame), dtype=np.int8)
    kw = dict(
        start_pos=start_pos,
        end_pos=end_pos,
        initial_capital=config.initial_capital,
        monthly_contribution=config.monthly_contribution,
        earn_risk_free=config.earn_risk_free,
    )
    strat = simulate(frame, a, b, cost_rate=config.costs.rate, **kw)
    gross = simulate(frame, a, b, cost_rate=0.0, **kw)
    bench = simulate(frame, ones, ones, cost_rate=config.costs.rate, **kw)
    rf = frame["rf_day"].to_numpy()[start_pos : end_pos + 1].copy()
    rf[0] = 0.0
    return BacktestRun(
        config=config,
        frame=frame,
        signal=signal,
        lines=rule_lines(src, rule),
        start_pos=start_pos,
        end_pos=end_pos,
        strategy=strat,
        benchmark=bench,
        strategy_gross=gross,
        rf_returns=rf,
        warnings=warnings,
    )


def fast_returns(
    frame: pd.DataFrame,
    overnight: np.ndarray,
    intraday: np.ndarray,
    start_pos: int,
    cost_rate: float,
    earn_risk_free: bool = True,
    end_pos: Optional[int] = None,
    initial_position: int = 0,
) -> np.ndarray:
    """Vectorised daily time-weighted returns for a lump-sum account.

    ``initial_position`` is what the account holds at the start close (0 = cash,
    the default; 1 lets a study continue an already-open position without paying
    a spurious entry cost).

    Mathematically identical to ``simulate(...).returns`` without contributions
    (a unit test enforces this); about 100x faster, which the parameter sweep,
    walk-forward and Monte Carlo studies need.
    """
    end_pos = len(frame) - 1 if end_pos is None else end_pos
    sl = slice(start_pos + 1, end_pos + 1)
    close = frame["close"].to_numpy(dtype=float)
    open_eff = frame["open_eff"].to_numpy(dtype=float)
    rf = frame["rf_day"].to_numpy(dtype=float) if earn_risk_free else np.zeros(len(frame))
    a = overnight[sl].astype(float)
    b = intraday[sl].astype(float)
    prev_b = np.r_[float(initial_position), b[:-1]]
    g_o_asset = open_eff[sl] / close[start_pos:end_pos]
    g_i_asset = close[sl] / open_eff[sl]
    g_o = np.where(a == 1, g_o_asset, 1.0 + rf[sl])
    g_i = np.where(b == 1, g_i_asset, 1.0)
    cost = np.power(1.0 - cost_rate, (a != prev_b).astype(float) + (b != a).astype(float))
    out = np.zeros(end_pos - start_pos + 1)
    out[1:] = cost * g_o * g_i - 1.0
    return out
