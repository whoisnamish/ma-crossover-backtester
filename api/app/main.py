"""FastAPI service wrapping the ``macross`` engine.

Endpoints
---------
GET /health            liveness probe (used by the frontend to detect cold starts)
GET /api/meta          cost presets, suggested tickers, execution modes
GET /api/backtest      one backtest: metrics, chart series, trades
GET /api/robustness    cost sensitivity, parameter heatmap, Monte Carlo for one ticker

Caching: downloaded data is cached on disk (``CACHE_DIR``) for 12 hours, and
finished responses are memoised in memory, so repeated or shared URLs are
instant. If Yahoo Finance is unreachable the bundled snapshots in
``data/snapshot`` are used and the response says so.
"""

from __future__ import annotations

import json
import math
from contextlib import asynccontextmanager
import os
import threading
import time
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from macross import BacktestConfig, CostModel, ExecutionMode, compute_metrics, prepare_frame, run_backtest
from macross.costs import COST_PRESETS
from macross.data import DataError, DataStore, InsufficientHistoryError, InvalidTickerError, UnsupportedTickerError, normalize_ticker, to_usd
from macross.metrics import drawdown_series, periods_per_year
from macross.research import Window, cost_sensitivity, deflated_sharpe, parameter_sweep, random_entry_monte_carlo, sweep_stability

VERSION = "1.0.0"
ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = Path(os.environ.get("CACHE_DIR", "/tmp/macross-cache"))
SNAPSHOT_DIR = Path(os.environ.get("SNAPSHOT_DIR", ROOT / "data" / "snapshot"))
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
MAX_POINTS = 2500

SUGGESTED = {
    "US": [{"ticker": "SPY", "name": "S&P 500 ETF"}, {"ticker": "QQQ", "name": "Nasdaq-100 ETF"}],
    "JP": [
        {"ticker": "^N225", "name": "Nikkei 225 index"},
        {"ticker": "1306.T", "name": "TOPIX ETF"},
        {"ticker": "1321.T", "name": "Nikkei 225 ETF"},
    ],
}


def _offline_fetcher(_: object) -> pd.DataFrame:
    raise ConnectionError("offline mode")


if os.environ.get("MACROSS_OFFLINE") == "1":
    store = DataStore(CACHE_DIR, SNAPSHOT_DIR, price_fetcher=_offline_fetcher, fred_fetcher=_offline_fetcher)  # type: ignore[arg-type]
else:
    store = DataStore(CACHE_DIR, SNAPSHOT_DIR)

STARTED = time.time()


def warm_cache() -> None:
    """Download the default tickers in the background so the first visitor is fast."""
    if os.environ.get("MACROSS_OFFLINE") == "1":
        return

    def work() -> None:
        for t in ("SPY", "^N225"):
            try:
                store.prices(t)
            except Exception:
                pass
        for m in ("US", "JP"):
            store.risk_free(m)  # type: ignore[arg-type]

    threading.Thread(target=work, daemon=True).start()


@asynccontextmanager
async def lifespan(_: FastAPI):
    warm_cache()
    yield


app = FastAPI(title="MA Crossover Backtester API", version=VERSION, lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET"], allow_headers=["*"])
@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": VERSION, "uptime_s": round(time.time() - STARTED, 1)}


@app.get("/api/meta")
def meta() -> dict:
    return {
        "presets": {k: {"label": v["label"], "commission_bps": v["model"].commission_bps, "slippage_bps": v["model"].slippage_bps, "note": v["note"]} for k, v in COST_PRESETS.items()},  # type: ignore[union-attr]
        "suggested": SUGGESTED,
        "execution_modes": [
            {"id": "next_open", "label": "Next day's open", "default": True},
            {"id": "next_close", "label": "Next day's close"},
            {"id": "lookahead", "label": "Same-day close (lookahead) — WRONG"},
        ],
    }


# ---------------------------------------------------------------------------
# ticker search (company name or symbol -> supported tickers)
# ---------------------------------------------------------------------------

# Indices whose currency we know; other markets' indices are left out.
SEARCH_INDICES = {"^GSPC": "USD", "^IXIC": "USD", "^DJI": "USD", "^NDX": "USD", "^RUT": "USD", "^N225": "JPY"}


def _yahoo_search(q: str) -> list[dict]:
    import yfinance as yf

    return yf.Search(q, max_results=15, news_count=0, lists_count=0).quotes  # type: ignore[no-any-return]


SEARCHER = _yahoo_search


@lru_cache(maxsize=1024)
def _search_cached(q: str) -> tuple[dict, ...]:
    if os.environ.get("MACROSS_OFFLINE") == "1":
        return ()
    try:
        quotes = SEARCHER(q)
    except Exception:  # Yahoo search is best-effort; the box still accepts typed tickers
        return ()
    out: list[dict] = []
    for r in quotes:
        sym = str(r.get("symbol") or "").upper()
        kind = r.get("quoteType")
        if kind not in ("EQUITY", "ETF", "INDEX"):
            continue
        if kind == "INDEX" and sym not in SEARCH_INDICES:
            continue
        if "." in sym and not sym.endswith(".T"):
            continue  # only US and Tokyo listings are supported
        exch = str(r.get("exchDisp") or r.get("exchange") or "")
        if kind != "INDEX" and "." not in sym and exch.upper() in ("OTC MARKETS", "PNK", "OTHER OTC"):
            continue  # skip thin OTC duplicates (e.g. TOYOF)
        try:
            normalize_ticker(sym)
        except DataError:
            continue
        out.append(
            {
                "symbol": sym,
                "name": r.get("shortname") or r.get("longname") or sym,
                "exchange": exch,
                "type": {"EQUITY": "Stock", "ETF": "ETF", "INDEX": "Index"}[kind],
                "market": "Tokyo" if sym.endswith(".T") or sym == "^N225" else "US",
            }
        )
    return tuple(out[:8])


@app.get("/api/search")
def search(q: str = Query(..., min_length=1, max_length=40, description="Company name or ticker")) -> dict:
    """Find US and Tokyo tickers by company name or symbol (via Yahoo Finance search)."""
    return {"query": q, "results": list(_search_cached(q.strip().lower()))}


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _f(x: object) -> Optional[float]:
    """JSON-safe float (None for NaN/inf)."""
    if x is None:
        return None
    try:
        v = float(x)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    return None if math.isnan(v) or math.isinf(v) else round(v, 6)


def _clean(obj: object) -> object:
    if isinstance(obj, dict):
        return {k: _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean(v) for v in obj]
    if isinstance(obj, (float, np.floating)):
        return _f(obj)
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.ndarray):
        return _clean(obj.tolist())
    return obj


def _parse_date(s: Optional[str]) -> Optional[date]:
    if not s:
        return None
    try:
        return date.fromisoformat(s)
    except ValueError as exc:
        raise HTTPException(422, f"Dates must look like 2010-01-31 (got {s!r}).") from exc


def _check_dates(start: Optional[str], end: Optional[str]) -> None:
    """Reject malformed or reversed date ranges before any work is done."""
    a, b = _parse_date(start), _parse_date(end)
    if a and b and a >= b:
        raise HTTPException(422, "The start date must be before the end date.")


def _json(payload: object) -> Response:
    return Response(payload if isinstance(payload, (bytes, str)) else json.dumps(payload), media_type="application/json")


def _load(ticker: str, currency: str):
    """Prices, rf and (for USD view) signal prices; raises HTTPException with friendly text."""
    try:
        px = store.prices(ticker)
    except (InvalidTickerError, UnsupportedTickerError) as exc:
        raise HTTPException(404, str(exc)) from exc
    except InsufficientHistoryError as exc:
        raise HTTPException(422, str(exc)) from exc
    except DataError as exc:
        raise HTTPException(503, f"The data provider is unavailable right now. {exc}") from exc
    warnings = list(px.warnings)
    if "-" in px.ticker and px.ticker.rsplit("-", 1)[1] in ("USD", "JPY", "EUR", "USDT"):
        warnings.append(f"{px.ticker} looks like a crypto pair, not a US or Tokyo listing. Results are shown, but costs, trading days and the risk-free rate assume a US stock.")
    frame, signal_close, ccy = px.frame, None, px.currency
    rf_market = px.market
    if currency == "usd" and px.currency == "JPY":
        try:
            fx = store.usdjpy()
        except DataError as exc:
            raise HTTPException(503, "The USD/JPY exchange rate is unavailable right now. Try the yen view.") from exc
        if len(fx) == 0:
            raise HTTPException(503, "The USD/JPY exchange rate is unavailable right now. Try the yen view.")
        frame, fx_warn = to_usd(px.frame, fx)
        warnings += fx_warn
        signal_close = px.frame["close"]
        ccy, rf_market = "USD", "US"
        warnings.append("USD view: signals come from yen prices; returns are unhedged dollars; cash earns the US T-bill rate.")
    rf = store.risk_free(rf_market)  # type: ignore[arg-type]
    if len(rf) == 0:
        warnings.append("Risk-free rate unavailable; cash earns 0%.")
    return px, frame, rf, signal_close, ccy, warnings


def _downsample_index(n: int, must_keep: set[int]) -> np.ndarray:
    if n <= MAX_POINTS:
        return np.arange(n)
    step = math.ceil(n / MAX_POINTS)
    keep = set(range(0, n, step)) | must_keep | {n - 1}
    return np.array(sorted(keep))


def _calendar_returns(dates: pd.DatetimeIndex, r_s: np.ndarray, r_b: np.ndarray) -> list[dict]:
    df = pd.DataFrame({"s": r_s, "b": r_b}, index=dates).iloc[1:]
    g = (1 + df).groupby(df.index.year).prod() - 1
    return [{"year": int(y), "strategy": _f(row.s), "buy_hold": _f(row.b)} for y, row in g.iterrows()]


Exec = Literal["next_open", "next_close", "lookahead"]


# ---------------------------------------------------------------------------
# /api/backtest
# ---------------------------------------------------------------------------


# Responses are cached as serialized JSON (a parsed result is ~4 MB in memory for
# fast windows), and the cache is small so the 512 MB free instance can't run out.
@lru_cache(maxsize=48)
def _backtest_cached(ticker: str, short: int, long: int, exec_mode: str, commission: float, slippage: float, capital: float, monthly: float, rf_on: bool, start: Optional[str], end: Optional[str], currency: str, data_day: str) -> str:
    px, frame, rf, signal_close, ccy, warnings = _load(ticker, currency)
    try:
        cfg = BacktestConfig(
            short_window=short,
            long_window=long,
            execution=ExecutionMode(exec_mode),
            costs=CostModel(commission, slippage),
            initial_capital=capital,
            monthly_contribution=monthly,
            earn_risk_free=rf_on,
            start=_parse_date(start),
            end=_parse_date(end),
        )
        run = run_backtest(frame, cfg, rf if rf_on else None, signal_close=signal_close)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    warnings += run.warnings
    m_s = compute_metrics(run.strategy, run.rf_returns, run.strategy_gross)
    m_b = compute_metrics(run.benchmark, run.rf_returns)

    sl = slice(run.start_pos, run.end_pos + 1)
    dates = run.strategy.dates
    marker_pos = {int(dates.searchsorted(m["date"])) for m in run.strategy.exec_markers}
    keep = _downsample_index(len(dates), marker_pos)
    close = run.frame["close"].to_numpy()[sl]
    sma_s = run.sma_short.to_numpy()[sl]
    sma_l = run.sma_long.to_numpy()[sl]
    if signal_close is not None:  # plot the price the signals were computed on
        close = signal_close.reindex(dates).to_numpy()

    # how every execution assumption would have reported this same backtest
    bias = []
    for mode in ("lookahead", "next_open", "next_close"):
        alt = run_backtest(frame, BacktestConfig(**{**cfg.__dict__, "execution": ExecutionMode(mode), "monthly_contribution": 0.0}), rf if rf_on else None, signal_close=signal_close)
        mm = compute_metrics(alt.strategy, alt.rf_returns)
        bias.append({"mode": mode, "cagr": mm.cagr, "sharpe": mm.sharpe, "max_drawdown": mm.max_drawdown, "final_growth": 1 + mm.cumulative_return})

    trades = [
        {
            "entry_date": str(t.entry_date.date()),
            "entry_price": t.entry_price,
            "exit_date": str(t.exit_date.date()) if t.exit_date is not None else None,
            "exit_price": t.exit_price,
            "return": t.return_pct,
            "days": t.holding_days,
            "open": t.open,
        }
        for t in run.strategy.trades
    ]
    markers = [{"date": str(m["date"].date()), "price": m["price"] if signal_close is None else _f(signal_close.get(m["date"])), "side": m["side"]} for m in run.strategy.exec_markers]
    return json.dumps(_clean(
        {
            "meta": {
                "ticker": px.ticker,
                "market": px.market,
                "currency": ccy,
                "local_currency": px.currency,
                "start": str(dates[0].date()),
                "end": str(dates[-1].date()),
                "first_available": str(px.frame.index[0].date()),
                "data_source": px.source,
                "dividends_included": px.dividends_included,
                "trading_days": len(dates),
                "periods_per_year": periods_per_year(dates),
                "warnings": list(dict.fromkeys(warnings)),
                "config": {"short": short, "long": long, "execution": exec_mode, "commission_bps": commission, "slippage_bps": slippage, "capital": capital, "monthly": monthly, "risk_free": rf_on},
            },
            "metrics": {"strategy": m_s.to_dict(), "buy_hold": m_b.to_dict()},
            "series": {
                "dates": [str(d.date()) for d in dates[keep]],
                "close": close[keep],
                "sma_short": sma_s[keep],
                "sma_long": sma_l[keep],
                "value_strategy": run.strategy.value[keep],
                "value_buy_hold": run.benchmark.value[keep],
                "growth_strategy": run.strategy.twr_index[keep],
                "growth_buy_hold": run.benchmark.twr_index[keep],
                "drawdown_strategy": drawdown_series(run.strategy.returns)[keep],
                "drawdown_buy_hold": drawdown_series(run.benchmark.returns)[keep],
                "position": run.strategy.position[keep],
                "invested": np.cumsum(run.strategy.contributions)[keep],
            },
            "markers": markers,
            "trades": trades,
            "calendar": _calendar_returns(dates, run.strategy.returns, run.benchmark.returns),
            "bias_check": bias,
        }
    ), separators=(",", ":"))


@app.get("/api/backtest")
def backtest(
    ticker: str = Query("SPY", max_length=16),
    short: int = Query(50, ge=1, le=400),
    long: int = Query(200, ge=2, le=500),
    exec: Exec = Query("next_open"),
    commission: float = Query(0.0, ge=0, le=500),
    slippage: float = Query(2.0, ge=0, le=500),
    capital: float = Query(10_000, ge=1, le=1e12),
    monthly: float = Query(0.0, ge=0, le=1e10),
    rf: bool = Query(True),
    start: Optional[str] = Query(None, max_length=10),
    end: Optional[str] = Query(None, max_length=10),
    currency: Literal["local", "usd"] = Query("local"),
) -> Response:
    if short >= long:
        raise HTTPException(422, "The short window must be smaller than the long window.")
    _check_dates(start, end)
    return _json(_backtest_cached(ticker.strip().upper(), short, long, exec, commission, slippage, capital, monthly, rf, start or None, end or None, currency, str(date.today())))


# ---------------------------------------------------------------------------
# /api/robustness
# ---------------------------------------------------------------------------

SWEEP_SHORTS = (5, 10, 20, 30, 40, 50, 60, 80, 100)
SWEEP_LONGS = (50, 75, 100, 150, 200, 250, 300)


@lru_cache(maxsize=96)
def _robustness_cached(ticker: str, short: int, long: int, exec_mode: str, commission: float, slippage: float, rf_on: bool, start: Optional[str], end: Optional[str], currency: str, data_day: str) -> str:
    px, frame, rf, signal_close, ccy, warnings = _load(ticker, currency)
    if signal_close is not None:
        warnings.append("Robustness studies use local-currency prices.")
        frame, rf = px.frame, store.risk_free(px.market)
    f = prepare_frame(frame, rf if rf_on else None)
    idx = f.index
    warm = max(max(SWEEP_LONGS), long) - 1
    start_pos = max(warm, int(idx.searchsorted(pd.Timestamp(start)))) if start else warm
    end_pos = int(idx.searchsorted(pd.Timestamp(end), side="right")) - 1 if end else len(idx) - 1
    if end_pos - start_pos < 250:
        raise HTTPException(422, f"Robustness studies need at least ~1 year of data after a {warm + 1}-day warm-up. Pick an earlier start date.")
    if start_pos > (int(idx.searchsorted(pd.Timestamp(start))) if start else 0):
        warnings.append(f"Studies start {idx[start_pos].date()} so every window in the heatmap (up to {warm + 1} days) has warmed up.")
    win = Window(f, start_pos, end_pos)
    mode = ExecutionMode(exec_mode)
    cost = CostModel(commission, slippage)
    costs = cost_sensitivity(win, short, long, mode, bps_grid=tuple(np.arange(0, 50.01, 5)))
    shorts = sorted(set(SWEEP_SHORTS) | {short})
    longs = sorted(set(SWEEP_LONGS) | {long})
    sweep = parameter_sweep(win, mode, cost.rate, shorts, longs)
    stab = sweep_stability(sweep, short, long)
    from macross import crossover_signal, fast_returns, window_positions
    from macross.signals import segment_positions

    sig = crossover_signal(f["close"], short, long).to_numpy()
    a, b = window_positions(sig, mode, start_pos)
    r = fast_returns(f, a, b, start_pos, cost.rate, True, end_pos)
    held = b[start_pos : end_pos + 1].copy()
    held[0] = 0
    mc = random_entry_monte_carlo(win, held, n_sims=300, cost_rate=cost.rate)
    dsr = deflated_sharpe(r, win.rf, sweep["sharpe"].ravel(), periods_per_year(win.dates))
    return json.dumps(_clean(
        {
            "meta": {"ticker": px.ticker, "start": str(win.dates[0].date()), "end": str(win.dates[-1].date()), "warnings": list(dict.fromkeys(warnings))},
            "costs": costs,
            "sweep": {"shorts": shorts, "longs": longs, "sharpe": sweep["sharpe"], "cagr": sweep["cagr"], "stability": stab},
            "monte_carlo": mc,
            "deflated_sharpe": dsr,
        }
    ), separators=(",", ":"))


@app.get("/api/robustness")
def robustness(
    ticker: str = Query("SPY", max_length=16),
    short: int = Query(50, ge=1, le=400),
    long: int = Query(200, ge=2, le=500),
    exec: Exec = Query("next_open"),
    commission: float = Query(0.0, ge=0, le=500),
    slippage: float = Query(2.0, ge=0, le=500),
    rf: bool = Query(True),
    start: Optional[str] = Query(None, max_length=10),
    end: Optional[str] = Query(None, max_length=10),
    currency: Literal["local", "usd"] = Query("local"),
) -> Response:
    if short >= long:
        raise HTTPException(422, "The short window must be smaller than the long window.")
    _check_dates(start, end)
    if exec == "lookahead":
        exec = "next_open"  # robustness is always studied with honest execution
    return _json(_robustness_cached(ticker.strip().upper(), short, long, exec, commission, slippage, rf, start or None, end or None, currency, str(date.today())))
