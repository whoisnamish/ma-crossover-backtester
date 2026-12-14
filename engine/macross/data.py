"""Market data: download, clean, cache.

Sources (all free, no API key):

* **Prices** – Yahoo Finance via ``yfinance``. We download *unadjusted* OHLC plus
  ``Adj Close``. Yahoo's ``Close`` is already split-adjusted; ``Adj Close`` is also
  adjusted for dividends (and ETF distributions). We use ``adj_close`` as the
  close and scale the open by the same daily factor ``adj_close / close`` so that
  overnight and intraday returns are consistent. Price indices such as ``^N225``
  and ``^GSPC`` have no dividends, so their returns are price-only.
* **US risk-free** – FRED ``DTB3`` (3-month T-bill, daily, since 1954); fallback
  Yahoo ``^IRX``.
* **Japan risk-free** – FRED ``INTDSRJPM193N`` (BoJ discount rate, monthly,
  1953–2017) up to June 1985, then ``IRSTCI01JPM156N`` (call rate, monthly).
* **USD/JPY** – FRED ``DEXJPUS`` (yen per dollar, daily, since 1971); fallback
  Yahoo ``JPY=X``.

Downloads are cached as CSV files with a time-to-live. If a live download fails,
the cache is used even if stale, then a bundled snapshot. This keeps the public
site working when Yahoo throttles cloud servers.
"""

from __future__ import annotations

import io
import re
import threading
import time
from collections import OrderedDict
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Literal, Optional

import numpy as np
import pandas as pd

Market = Literal["US", "JP"]

JP_INDICES = {"^N225", "^TOPX"}
TICKER_RE = re.compile(r"^\^?[A-Z0-9][A-Z0-9\-]{0,11}(\.T)?$")
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={}"


class DataError(Exception):
    """Base class for data problems shown to the user."""


class InvalidTickerError(DataError):
    """Ticker is malformed or the data source returned nothing for it."""


class UnsupportedTickerError(DataError):
    """Ticker belongs to a market this tool does not cover."""


class InsufficientHistoryError(DataError):
    """Not enough clean price history for the requested windows."""


@dataclass
class PriceData:
    """Cleaned daily prices for one ticker."""

    ticker: str
    market: Market
    currency: str
    frame: pd.DataFrame
    """Columns: open, close (adjusted), raw_close, open_valid."""
    dividends_included: bool
    source: str
    warnings: list[str] = field(default_factory=list)


def normalize_ticker(raw: str) -> str:
    """Upper-case and validate a ticker; raise for markets other than US/Tokyo."""
    t = (raw or "").strip().upper()
    if not t:
        raise InvalidTickerError("Enter a ticker, e.g. SPY or 1306.T.")
    if "." in t and not t.endswith(".T"):
        raise UnsupportedTickerError(
            f"{t}: only US tickers (e.g. SPY) and Tokyo tickers ending in .T (e.g. 1306.T) are supported."
        )
    if not TICKER_RE.match(t):
        raise InvalidTickerError(f"{t} doesn't look like a valid ticker.")
    return t


def classify_ticker(ticker: str) -> tuple[Market, str]:
    """Return (market, currency) for a normalised ticker."""
    if ticker.endswith(".T") or ticker in JP_INDICES:
        return "JP", "JPY"
    return "US", "USD"


def clean_ohlc(raw: pd.DataFrame) -> tuple[pd.DataFrame, bool, list[str]]:
    """Clean a raw Yahoo OHLC frame.

    Steps: normalise column names, drop timezone, sort, drop duplicate dates,
    drop rows without a positive close, build adjusted open/close, and flag
    unusable opens (missing, non-positive, or exactly equal to the close, which is
    how Yahoo fills opens it does not have, e.g. the Nikkei before 1988).

    Returns:
        (clean frame, whether dividends are reflected, warnings)
    """
    warnings: list[str] = []
    df = raw.copy()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    df.columns = [str(c).lower().replace(" ", "_") for c in df.columns]
    if "close" not in df:
        raise InvalidTickerError("Data source returned no closing prices.")
    if "adj_close" not in df:
        df["adj_close"] = df["close"]
    if "open" not in df:
        df["open"] = np.nan
    df.index = pd.DatetimeIndex(pd.to_datetime(df.index)).tz_localize(None).normalize()
    df = df.sort_index()
    dup = int(df.index.duplicated().sum())
    if dup:
        df = df[~df.index.duplicated(keep="last")]
        warnings.append(f"Removed {dup} duplicate date(s).")
    df, fix_warnings = repair_split_errors(df)
    warnings.extend(fix_warnings)
    if "dividends" in df and df["dividends"].fillna(0).gt(0).any():
        # Rebuild the total-return adjustment from the dividend history rather than
        # trusting Yahoo's Adj Close, which is corrupt for some Tokyo ETFs.
        df["adj_close"], div_warnings = dividend_adjusted_close(df["close"], df["dividends"].fillna(0.0))
        warnings.extend(div_warnings)
    else:
        # Distrust a corrupt dividend adjustment (negative values or factor jumps of
        # more than 15% in a day, far beyond any ordinary dividend).
        raw_ratio = df["adj_close"] / df["close"]
        log_step = np.log(raw_ratio.where(raw_ratio > 0)).diff().abs()
        if (raw_ratio <= 0).any() or (log_step > np.log(1.15)).any():
            df["adj_close"] = df["close"]
            warnings.append(
                "The data source's dividend-adjusted prices are corrupt for this ticker; using split-adjusted closes "
                "(price-only, dividends excluded)."
            )
        ratio = (df["adj_close"] / df["close"]).where(lambda x: x > 0)
        if ratio.isna().any() and ratio.notna().any():
            filled = int((ratio.isna() & df["close"].notna()).sum())
            ratio = ratio.bfill().ffill()
            df["adj_close"] = df["close"] * ratio
            warnings.append(f"Adjusted close missing on {filled} day(s); used the nearest known adjustment factor.")
    before = len(df)
    df = df[df["close"].notna() & (df["close"] > 0) & df["adj_close"].notna() & (df["adj_close"] > 0)]
    dropped = before - len(df)
    if dropped:
        warnings.append(f"Dropped {dropped} day(s) with missing or invalid prices.")
    factor = df["adj_close"] / df["close"]
    open_valid = df["open"].notna() & (df["open"] > 0) & (df["open"] != df["close"])
    out = pd.DataFrame(
        {
            "open": (df["open"] * factor).where(open_valid),
            "close": df["adj_close"].astype(float),
            "raw_close": df["close"].astype(float),
            "open_valid": open_valid.astype(bool),
        },
        index=df.index,
    )
    out.index.name = "date"
    dividends = bool((factor - 1.0).abs().max() > 1e-6) if len(factor) else False
    gaps = out.index.to_series().diff().dt.days
    long_gaps = int((gaps > 10).sum())
    if long_gaps:
        warnings.append(f"{long_gaps} gap(s) longer than 10 calendar days in the price history.")
    return out, dividends, warnings


MAX_DIVIDEND_YIELD = 0.10


def dividend_adjusted_close(close: pd.Series, dividends: pd.Series) -> tuple[pd.Series, list[str]]:
    """Back-adjust closes for dividends (the CRSP / Yahoo method).

    On each ex-dividend day ``t`` with cash dividend ``D``, every earlier price is
    multiplied by ``1 - D / close[t-1]``. A position held through the ex-date then
    earns the price change plus the dividend, i.e. total return (dividends
    reinvested at the close). Single payments above 10% of price are treated as
    data errors (usually a unit mismatch around a split) and ignored.
    """
    prev = close.shift(1)
    y = (dividends / prev).fillna(0.0)
    bad = y > MAX_DIVIDEND_YIELD
    warnings = []
    if bad.any():
        warnings.append(f"Ignored {int(bad.sum())} implausible dividend record(s) (over 10% of price in one payment).")
        y = y.where(~bad, 0.0)
    m = (1.0 - y).to_numpy()
    # factor[t] = product of m[s] for s > t
    factor = np.r_[np.cumprod(m[::-1])[::-1][1:], 1.0]
    return close * factor, warnings


SPLIT_RATIOS = (2, 3, 4, 5, 10, 20, 25, 50, 100)


def _split_ratio(jump: float, tol: float = 0.04) -> Optional[float]:
    """If ``jump`` (close / previous close) is within ``tol`` of 1/k or k, return it as k or 1/k."""
    for k in SPLIT_RATIOS:
        for target in (1.0 / k, float(k)):
            if abs(jump / target - 1.0) < tol:
                return target
    return None


def repair_split_errors(df: pd.DataFrame, max_glitch_days: int = 3) -> tuple[pd.DataFrame, list[str]]:
    """Fix two common Yahoo errors in Japanese (and occasionally US) data.

    1. **Transient glitches** – a few rows quoted in the wrong unit (e.g. 1/100 of
       the true price) that snap back within ``max_glitch_days``. Those rows are
       dropped.
    2. **Unadjusted splits** – a permanent jump of exactly a split ratio
       (1/2, 1/10, ...) that Yahoo did not back-adjust. Prices before the jump
       are divided by the ratio.

    Only moves of at least -45%/+80% that match a split ratio within 4% are
    touched, so ordinary crashes are left alone. Every change is reported.
    """
    warnings: list[str] = []
    out = df.copy()
    cols = [c for c in ("open", "high", "low", "close", "adj_close", "dividends") if c in out]
    changed = True
    passes = 0
    while changed and passes < 20:
        changed = False
        passes += 1
        close = out["close"].to_numpy()
        jumps = close[1:] / close[:-1]
        for i, j in enumerate(jumps, start=1):
            if 0.55 <= j <= 1.8:
                continue
            ratio = _split_ratio(j)
            if ratio is None:
                continue
            # does it revert within a few days?
            revert = None
            for k in range(i + 1, min(i + 1 + max_glitch_days, len(close))):
                back = close[k] / close[k - 1]
                if abs(back * ratio - 1.0) < 0.12:
                    revert = k
                    break
            if revert is not None:
                bad = out.index[i:revert]
                out = out.drop(bad)
                warnings.append(
                    f"Removed {len(bad)} bad price row(s) from {bad[0].date()} (quoted at {ratio:g}x the surrounding prices)."
                )
            else:
                when = out.index[i]
                out.loc[out.index < when, cols] = out.loc[out.index < when, cols] * ratio
                label = f"1:{round(1 / ratio)}" if ratio < 1 else f"{round(ratio)}:1 reverse"
                warnings.append(f"Detected an unadjusted {label} split on {when.date()}; earlier prices were adjusted.")
            changed = True
            break
    return out, warnings


def _yahoo_download(ticker: str) -> pd.DataFrame:
    import yfinance as yf  # imported lazily so the engine imports without network deps

    return yf.download(
        ticker,
        period="max",
        auto_adjust=False,
        actions=True,
        progress=False,
        multi_level_index=False,
        timeout=30,
    )


def _fred_download(series_id: str) -> pd.Series:
    req = urllib.request.Request(FRED_URL.format(series_id), headers={"User-Agent": "macross-backtester/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        text = resp.read().decode()
    df = pd.read_csv(io.StringIO(text))
    df.columns = ["date", "value"]
    s = pd.Series(pd.to_numeric(df["value"], errors="coerce").to_numpy(), index=pd.to_datetime(df["date"]))
    return s.dropna()


class DataStore:
    """Download-and-cache layer used by the API and research scripts.

    Args:
        cache_dir: where fresh downloads are written.
        snapshot_dir: read-only bundled snapshots used when downloads fail.
        ttl_hours: how long a cached file counts as fresh.
        price_fetcher / fred_fetcher: injectable for tests.
    """

    def __init__(
        self,
        cache_dir: Path | str,
        snapshot_dir: Optional[Path | str] = None,
        ttl_hours: float = 12.0,
        price_fetcher: Callable[[str], pd.DataFrame] = _yahoo_download,
        fred_fetcher: Callable[[str], pd.Series] = _fred_download,
        max_memory_items: int = 48,
    ) -> None:
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.snapshot_dir = Path(snapshot_dir) if snapshot_dir else None
        self.ttl = ttl_hours * 3600
        self._price_fetcher = price_fetcher
        self._fred_fetcher = fred_fetcher
        # bounded LRU so a long tail of tickers can't exhaust a small server's memory
        self._memory: OrderedDict[str, tuple[float, object]] = OrderedDict()
        self._max_memory = max_memory_items
        self._locks: dict[str, threading.Lock] = {}
        self._locks_guard = threading.Lock()
        # tickers the source had no data for, remembered briefly so repeats don't hit Yahoo
        self._missing: dict[str, float] = {}

    # -- generic caching -------------------------------------------------
    @staticmethod
    def _safe(name: str) -> str:
        return re.sub(r"[^A-Za-z0-9_.-]", "_", name)

    def _remember(self, key: str, now: float, df: pd.DataFrame) -> None:
        self._memory[key] = (now, df)
        self._memory.move_to_end(key)
        while len(self._memory) > self._max_memory:
            self._memory.popitem(last=False)

    def _cached(self, key: str, loader: Callable[[], pd.DataFrame]) -> tuple[pd.DataFrame, str]:
        # one download per key at a time: parallel requests for the same ticker wait
        # for the first one instead of all hitting the data source
        with self._locks_guard:
            lock = self._locks.setdefault(key, threading.Lock())
        with lock:
            return self._cached_locked(key, loader)

    def _cached_locked(self, key: str, loader: Callable[[], pd.DataFrame]) -> tuple[pd.DataFrame, str]:
        now = time.time()
        mem = self._memory.get(key)
        if mem and now - mem[0] < self.ttl:
            self._memory.move_to_end(key)
            return mem[1], "memory"  # type: ignore[return-value]
        if now - self._missing.get(key, 0.0) < 3600:
            return pd.DataFrame(), "empty"
        path = self.cache_dir / f"{self._safe(key)}.csv"
        if path.exists() and now - path.stat().st_mtime < self.ttl:
            df = pd.read_csv(path, index_col=0, parse_dates=True)
            self._remember(key, now, df)
            return df, "cache"
        error: Optional[Exception] = None
        try:
            df = loader()
            if df is not None and len(df) > 0:
                df.to_csv(path)
                self._remember(key, now, df)
                return df, "live"
        except Exception as exc:  # network errors, throttling, parsing
            error = exc
        for fallback, label in ((path, "stale cache"), (self._snapshot_path(key), "snapshot")):
            if fallback is not None and fallback.exists():
                df = pd.read_csv(fallback, index_col=0, parse_dates=True)
                self._remember(key, now, df)
                return df, label
        if error is not None:
            raise DataError(f"Could not download data for {key}: {error}") from error
        if len(self._missing) > 5000:
            self._missing.clear()
        self._missing[key] = now
        return pd.DataFrame(), "empty"

    def _snapshot_path(self, key: str) -> Optional[Path]:
        return self.snapshot_dir / f"{self._safe(key)}.csv" if self.snapshot_dir else None

    # -- prices ----------------------------------------------------------
    def prices(self, raw_ticker: str) -> PriceData:
        """Return cleaned prices for a ticker.

        Raises:
            InvalidTickerError, UnsupportedTickerError, DataError
        """
        ticker = normalize_ticker(raw_ticker)
        market, currency = classify_ticker(ticker)

        def load() -> pd.DataFrame:
            df = self._price_fetcher(ticker)
            if df is None or df.empty:
                return pd.DataFrame()
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = df.columns.get_level_values(0)
            return df

        raw, source = self._cached(f"px_{ticker}", load)
        if raw.empty:
            raise InvalidTickerError(
                f"No data found for {ticker}. Check the symbol on finance.yahoo.com (Tokyo tickers end in .T)."
            )
        frame, dividends, warnings = clean_ohlc(raw)
        if len(frame) < 100:
            raise InsufficientHistoryError(f"{ticker} has only {len(frame)} days of usable history.")
        if source in ("stale cache", "snapshot"):
            warnings.insert(0, f"Live download failed; using {source} data ending {frame.index[-1].date()}.")
        if not dividends:
            warnings.append(
                f"{ticker} has no dividend adjustment in the data (price index or non-paying stock): returns are price-only."
            )
        return PriceData(ticker, market, currency, frame, dividends, source, warnings)

    # -- rates and FX ----------------------------------------------------
    def _fred(self, series_id: str) -> pd.Series:
        df, _ = self._cached(f"fred_{series_id}", lambda: self._fred_fetcher(series_id).to_frame("value"))
        if df.empty:
            return pd.Series(dtype=float)
        s = df.iloc[:, 0]
        s.index = pd.DatetimeIndex(s.index)
        return s.astype(float)

    def risk_free(self, market: Market) -> pd.Series:
        """Annualised risk-free rate in percent for cash held in this market's currency."""
        try:
            if market == "US":
                s = self._fred("DTB3")
                if len(s):
                    return s
                irx = self.prices("^IRX").frame["raw_close"]
                return irx
            discount = self._fred("INTDSRJPM193N")
            call = self._fred("IRSTCI01JPM156N")
            if len(call):
                discount = discount[discount.index < call.index[0]]
            return pd.concat([discount, call]).sort_index()
        except DataError:
            return pd.Series(dtype=float)

    def usdjpy(self) -> pd.Series:
        """Yen per US dollar, daily."""
        s = self._fred("DEXJPUS")
        if len(s):
            return s
        raw, _ = self._cached("px_JPY=X", lambda: self._price_fetcher("JPY=X"))
        if raw.empty:
            return pd.Series(dtype=float)
        frame, _, _ = clean_ohlc(raw)
        return frame["raw_close"]


def to_usd(frame: pd.DataFrame, usdjpy: pd.Series) -> tuple[pd.DataFrame, list[str]]:
    """Convert a JPY price frame to USD using the same-day (or latest prior) exchange rate.

    Days before the FX history starts are dropped. Opens use the same day's rate
    (FRED fixes at noon New York, after Tokyo closes), a small approximation.
    """
    fx = usdjpy.sort_index()
    fx = fx[~fx.index.duplicated(keep="last")]
    rate = fx.reindex(fx.index.union(frame.index)).ffill().reindex(frame.index)
    keep = rate.notna()
    warnings = []
    if (~keep).any():
        warnings.append(f"USD view starts {frame.index[keep.argmax()].date()} (first available USD/JPY rate).")
    out = frame[keep].copy()
    r = rate[keep]
    for col in ("open", "close", "raw_close"):
        out[col] = out[col] / r
    return out, warnings
