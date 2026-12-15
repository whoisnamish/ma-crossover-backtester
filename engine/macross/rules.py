"""Trading rules: every strategy the backtester can run.

Each rule turns a close-price series into a long/flat *state* signal: ``1`` on
days the rule wants to be invested at the close, ``0`` otherwise. Like the
original crossover, a signal on day ``t`` uses closes up to and including ``t``
only, so the execution modes in :mod:`macross.signals` apply unchanged and the
no-lookahead test covers every rule.

=============== =========================================== ===================
rule            invested when                               parameters
=============== =========================================== ===================
``sma_cross``   short SMA above long SMA                    short, long
``ema_cross``   short EMA above long EMA                    short, long
``price_sma``   close above its long SMA (e.g. 200-day)     long
``momentum``    close above the close ``long`` days ago     long (lookback)
``breakout``    enter on a new ``long``-day closing high,   short (exit), long (entry)
                exit on a new ``short``-day closing low
``rsi``         enter when RSI(short) falls below ``low``,  short (period), low, high
                exit when it rises above ``high``
=============== =========================================== ===================

The breakout and RSI rules are *stateful*: once in, they stay in until the exit
condition fires. Channels and RSI use closing prices only, because daily highs
and lows are unreliable in the older index data.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import numpy as np
import pandas as pd

from .signals import sma

RULE_KINDS = ("sma_cross", "ema_cross", "price_sma", "momentum", "breakout", "rsi")

RULE_INFO: dict[str, dict] = {
    "sma_cross": {
        "name": "SMA crossover",
        "family": "Trend following",
        "summary": "Invested while the short simple moving average is above the long one.",
    },
    "ema_cross": {
        "name": "EMA crossover",
        "family": "Trend following",
        "summary": "Like the SMA crossover, but exponential averages weight recent prices more, so it reacts sooner.",
    },
    "price_sma": {
        "name": "Price above average",
        "family": "Trend following",
        "summary": "Invested while the price closes above its moving average (the classic 200-day or 10-month rule).",
    },
    "momentum": {
        "name": "Momentum",
        "family": "Trend following",
        "summary": "Invested while the price is higher than it was a set number of days ago (time-series momentum).",
    },
    "breakout": {
        "name": "Breakout",
        "family": "Trend following",
        "summary": "Buys when the price closes at a new high for the entry period and sells at a new low for the exit period (a Donchian channel, as used by the Turtle traders).",
    },
    "rsi": {
        "name": "RSI dip buying",
        "family": "Mean reversion",
        "summary": "Buys when the RSI shows the market is oversold and sells once it is overbought: the opposite bet to trend following.",
    },
}


@dataclass(frozen=True)
class Rule:
    """A trading rule and its parameters.

    ``short`` and ``long`` mean different things per rule (see the module
    docstring); unused ones are ignored. ``low``/``high`` are RSI thresholds.
    """

    kind: str = "sma_cross"
    short: int = 50
    long: int = 200
    low: float = 30.0
    high: float = 70.0

    def validate(self) -> None:
        """Raise ``ValueError`` with a user-facing message if the parameters don't make sense."""
        if self.kind not in RULE_KINDS:
            raise ValueError(f"Unknown rule {self.kind!r}. Choose one of: {', '.join(RULE_KINDS)}.")
        if self.kind in ("sma_cross", "ema_cross"):
            if self.short < 1 or self.long < 2:
                raise ValueError("Windows must be positive.")
            if self.short >= self.long:
                raise ValueError("Short window must be smaller than long window.")
        elif self.kind in ("price_sma", "momentum"):
            if self.long < 2:
                raise ValueError("The lookback must be at least 2 days.")
        elif self.kind == "breakout":
            if self.short < 2 or self.long < 2:
                raise ValueError("Breakout periods must be at least 2 days.")
            if self.short >= self.long:
                raise ValueError("The exit period must be shorter than the entry period.")
        elif self.kind == "rsi":
            if not 2 <= self.short <= 100:
                raise ValueError("The RSI period must be between 2 and 100 days.")
            if not 0 < self.low < self.high < 100:
                raise ValueError("RSI thresholds need 0 < buy-below < sell-above < 100.")

    @property
    def warmup(self) -> int:
        """Bars needed before the first valid signal (first valid index is ``warmup - 1``)."""
        if self.kind in ("sma_cross", "ema_cross", "price_sma"):
            return self.long
        if self.kind in ("momentum", "breakout"):
            return self.long + 1
        return self.short + 1  # rsi

    @property
    def label(self) -> str:
        """Short name used in titles, e.g. ``SMA 50/200 crossover``."""
        k = self.kind
        if k == "sma_cross":
            return f"SMA {self.short}/{self.long} crossover"
        if k == "ema_cross":
            return f"EMA {self.short}/{self.long} crossover"
        if k == "price_sma":
            return f"Price above {self.long}-day SMA"
        if k == "momentum":
            return f"{self.long}-day momentum"
        if k == "breakout":
            return f"{self.long}/{self.short}-day breakout"
        return f"RSI({self.short}) {fmt(self.low)}/{fmt(self.high)}"

    @property
    def describe(self) -> str:
        """One plain-English sentence with this rule's actual parameters."""
        k = self.kind
        if k == "sma_cross":
            return f"Buy when the {self.short}-day average crosses above the {self.long}-day average; sell when it crosses below."
        if k == "ema_cross":
            return f"Buy when the {self.short}-day exponential average crosses above the {self.long}-day one; sell when it crosses below."
        if k == "price_sma":
            return f"Buy when the price closes above its {self.long}-day average; sell when it closes below."
        if k == "momentum":
            return f"Hold while the price is above where it was {self.long} trading days ago; otherwise hold cash."
        if k == "breakout":
            return f"Buy on a close above the highest close of the previous {self.long} days; sell on a close below the lowest of the previous {self.short}."
        return f"Buy when the {self.short}-day RSI drops below {fmt(self.low)}; sell when it rises above {fmt(self.high)}."

    @property
    def params(self) -> dict:
        """The parameters that matter for this rule (for display and export)."""
        k = self.kind
        if k in ("sma_cross", "ema_cross"):
            return {"short": self.short, "long": self.long}
        if k in ("price_sma", "momentum"):
            return {"long": self.long}
        if k == "breakout":
            return {"exit": self.short, "entry": self.long}
        return {"period": self.short, "low": self.low, "high": self.high}


def fmt(x: float) -> str:
    return f"{x:g}"


def ema(close: pd.Series, window: int) -> pd.Series:
    """Exponential moving average with span ``window``; NaN for the first ``window - 1`` days."""
    return close.ewm(span=window, adjust=False, min_periods=window).mean()


def rsi(close: pd.Series, period: int) -> pd.Series:
    """Wilder's relative strength index (0-100) from closes."""
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    rs = avg_gain / avg_loss
    out = 100.0 - 100.0 / (1.0 + rs)
    out = out.where(avg_loss != 0, 100.0).where(avg_gain.notna() & avg_loss.notna())
    return out


def channels(close: pd.Series, entry: int, exit_: int) -> tuple[pd.Series, pd.Series]:
    """Highest close of the previous ``entry`` days and lowest of the previous ``exit_`` days (today excluded)."""
    hi = close.rolling(entry, min_periods=entry).max().shift(1)
    lo = close.rolling(exit_, min_periods=exit_).min().shift(1)
    return hi, lo


def _latch(enter: pd.Series, leave: pd.Series) -> pd.Series:
    """State that switches on at ``enter`` and off at ``leave``, holding in between."""
    events = pd.Series(np.where(enter, 1.0, np.where(leave, 0.0, np.nan)), index=enter.index)
    return events.ffill().fillna(0.0).astype(np.int8)


def rule_signal(close: pd.Series, rule: Rule) -> pd.Series:
    """Long/flat state signal (int8) for ``rule``; ``0`` until enough history exists."""
    rule.validate()
    k = rule.kind
    if k == "sma_cross":
        s, lng = sma(close, rule.short), sma(close, rule.long)
        sig = (s > lng) & s.notna() & lng.notna()
    elif k == "ema_cross":
        s, lng = ema(close, rule.short), ema(close, rule.long)
        sig = (s > lng) & s.notna() & lng.notna()
    elif k == "price_sma":
        lng = sma(close, rule.long)
        sig = (close > lng) & lng.notna()
    elif k == "momentum":
        past = close.shift(rule.long)
        sig = (close > past) & past.notna()
    elif k == "breakout":
        hi, lo = channels(close, rule.long, rule.short)
        return _latch((close > hi) & hi.notna(), (close < lo) & lo.notna())
    else:
        r = rsi(close, rule.short)
        return _latch((r < rule.low) & r.notna(), (r > rule.high) & r.notna())
    return sig.astype(np.int8)


def rule_lines(close: pd.Series, rule: Rule) -> list[tuple[str, pd.Series]]:
    """Up to two indicator lines to draw on the price chart, with legend labels."""
    k = rule.kind
    if k == "sma_cross":
        return [(f"SMA {rule.short}", sma(close, rule.short)), (f"SMA {rule.long}", sma(close, rule.long))]
    if k == "ema_cross":
        return [(f"EMA {rule.short}", ema(close, rule.short)), (f"EMA {rule.long}", ema(close, rule.long))]
    if k == "price_sma":
        return [(f"SMA {rule.long}", sma(close, rule.long))]
    if k == "breakout":
        hi, lo = channels(close, rule.long, rule.short)
        return [(f"{rule.short}-day low (exit)", lo), (f"{rule.long}-day high (entry)", hi)]
    return []


def indicator(close: pd.Series, rule: Rule) -> Optional[tuple[str, pd.Series]]:
    """The single number that drives the rule today, for the 'signal today' panel."""
    k = rule.kind
    if k in ("sma_cross", "ema_cross"):
        f = sma if k == "sma_cross" else ema
        return ("Short average vs long average", f(close, rule.short) / f(close, rule.long) - 1.0)
    if k == "price_sma":
        return ("Price vs its average", close / sma(close, rule.long) - 1.0)
    if k == "momentum":
        return (f"Return over {rule.long} days", close / close.shift(rule.long) - 1.0)
    if k == "breakout":
        hi, lo = channels(close, rule.long, rule.short)
        return ("Price vs entry high", close / hi - 1.0)
    return (f"RSI({rule.short})", rsi(close, rule.short))


RULE_DEFAULTS: dict[str, dict] = {
    "sma_cross": {"short": 50, "long": 200},
    "ema_cross": {"short": 50, "long": 200},
    "price_sma": {"short": 1, "long": 200},
    "momentum": {"short": 1, "long": 252},
    "breakout": {"short": 20, "long": 55},
    "rsi": {"short": 14, "long": 1, "low": 30.0, "high": 70.0},
}
"""Sensible starting settings for each rule (the classic textbook versions)."""
