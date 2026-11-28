"""Signal generation and execution-timing logic.

Timeline convention (all modes): the signal ``s[t]`` is known only *after* the
close of day ``t``. Each trading day ``t`` is split into two segments:

* **overnight**: close ``t-1`` -> open ``t``; position ``a[t]``
* **intraday**:  open ``t`` -> close ``t``; position ``b[t]``

Execution modes map signals to those positions:

=============== ===================================== ===================
mode            meaning                               positions
=============== ===================================== ===================
``next_open``   trade at the next day's open (default) a=s[t-2], b=s[t-1]
``next_close``  trade at the next day's close          a=b=s[t-2]
``signal_close`` trade at the same close the signal    a=b=s[t-1]
                used (research only; mildly optimistic)
``lookahead``   WRONG: today's return earns today's    a=b=s[t]
                signal (the classic missing ``shift``)
=============== ===================================== ===================
"""

from __future__ import annotations

from enum import Enum

import numpy as np
import pandas as pd


class ExecutionMode(str, Enum):
    """When a signal formed at a close is executed."""

    NEXT_OPEN = "next_open"
    NEXT_CLOSE = "next_close"
    SIGNAL_CLOSE = "signal_close"
    LOOKAHEAD = "lookahead"


def sma(close: pd.Series, window: int) -> pd.Series:
    """Simple moving average; NaN until ``window`` observations exist."""
    if window < 1:
        raise ValueError("SMA window must be >= 1.")
    return close.rolling(window=window, min_periods=window).mean()


def crossover_signal(close: pd.Series, short_window: int, long_window: int) -> pd.Series:
    """Long/flat state signal for a long-only SMA crossover.

    ``1`` on days where the short SMA is strictly above the long SMA at the close,
    else ``0``. Being long exactly when short > long is equivalent to "buy on the
    cross above, sell on the cross below"; the state form also defines the
    starting position when the backtest begins mid-trend. Days before both SMAs
    exist are ``0``.

    Args:
        close: adjusted close prices.
        short_window: short SMA length in trading days.
        long_window: long SMA length; must exceed ``short_window``.
    """
    if short_window >= long_window:
        raise ValueError("Short window must be smaller than long window.")
    s = sma(close, short_window)
    lng = sma(close, long_window)
    sig = (s > lng) & s.notna() & lng.notna()
    return sig.astype(np.int8)


def segment_positions(signal: np.ndarray, mode: ExecutionMode) -> tuple[np.ndarray, np.ndarray]:
    """Convert a signal array into (overnight, intraday) position arrays.

    Positions before enough signal history exists are 0 (cash).
    """
    sig = np.asarray(signal, dtype=np.int8)
    n = len(sig)

    def lag(k: int) -> np.ndarray:
        out = np.zeros(n, dtype=np.int8)
        if k == 0:
            out[:] = sig
        elif k < n:
            out[k:] = sig[: n - k]
        return out

    mode = ExecutionMode(mode)
    if mode is ExecutionMode.NEXT_OPEN:
        return lag(2), lag(1)
    if mode is ExecutionMode.NEXT_CLOSE:
        p = lag(2)
        return p, p.copy()
    if mode is ExecutionMode.SIGNAL_CLOSE:
        p = lag(1)
        return p, p.copy()
    p = lag(0)
    return p, p.copy()
