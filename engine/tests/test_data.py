"""Data cleaning, ticker validation and cache fallbacks (offline, fake fetchers)."""

import numpy as np
import pandas as pd
import pytest

from macross.data import (
    DataStore,
    InsufficientHistoryError,
    InvalidTickerError,
    UnsupportedTickerError,
    classify_ticker,
    clean_ohlc,
    normalize_ticker,
    to_usd,
)


def raw_frame(n=300, dividends=True):
    idx = pd.bdate_range("2020-01-01", periods=n)
    close = np.linspace(100, 130, n)
    adj = close * (np.linspace(0.9, 1.0, n) if dividends else 1.0)
    return pd.DataFrame({"Open": close * 0.99, "High": close * 1.01, "Low": close * 0.98, "Close": close, "Adj Close": adj}, index=idx)


@pytest.mark.parametrize("raw, expected", [("spy", "SPY"), (" 1306.t ", "1306.T"), ("^n225", "^N225"), ("BRK-B", "BRK-B")])
def test_normalize(raw, expected):
    assert normalize_ticker(raw) == expected


@pytest.mark.parametrize("bad", ["", "VOD.L", "0700.HK"])
def test_rejects_other_markets(bad):
    with pytest.raises((InvalidTickerError, UnsupportedTickerError)):
        normalize_ticker(bad)


def test_classify():
    assert classify_ticker("1321.T") == ("JP", "JPY")
    assert classify_ticker("^N225") == ("JP", "JPY")
    assert classify_ticker("QQQ") == ("US", "USD")


def test_clean_adjusts_open_with_close_factor():
    df, divs, _ = clean_ohlc(raw_frame())
    assert divs
    factor = df["close"] / df["raw_close"]
    assert np.allclose(df["open"] / factor, df["raw_close"] * 0.99)


def test_clean_drops_bad_rows_and_duplicates():
    raw = raw_frame()
    raw.iloc[5, raw.columns.get_loc("Close")] = np.nan
    raw.iloc[6, raw.columns.get_loc("Close")] = 0
    raw = pd.concat([raw, raw.iloc[[10]]])
    df, _, warnings = clean_ohlc(raw)
    assert len(df) == 298
    assert df.index.is_monotonic_increasing and df.index.is_unique
    assert any("duplicate" in w for w in warnings)


def test_open_equal_to_close_flagged_unusable():
    raw = raw_frame()
    raw.iloc[:50, raw.columns.get_loc("Open")] = raw["Close"].iloc[:50]
    df, _, _ = clean_ohlc(raw)
    assert not df["open_valid"].iloc[:50].any()
    assert df["open_valid"].iloc[50:].all()


def test_store_uses_snapshot_when_download_fails(tmp_path):
    snap = tmp_path / "snap"
    snap.mkdir()
    raw_frame().to_csv(snap / "px_SPY.csv")

    def broken(_):
        raise ConnectionError("throttled")

    store = DataStore(tmp_path / "cache", snapshot_dir=snap, price_fetcher=broken)
    px = store.prices("SPY")
    assert px.source == "snapshot"
    assert "snapshot" in px.warnings[0]


def test_store_caches_downloads(tmp_path):
    calls = []

    def fetch(t):
        calls.append(t)
        return raw_frame()

    store = DataStore(tmp_path, price_fetcher=fetch)
    store.prices("SPY")
    store.prices("SPY")
    assert calls == ["SPY"]
    fresh = DataStore(tmp_path, price_fetcher=fetch)  # new process, disk cache
    assert fresh.prices("SPY").source == "cache"
    assert calls == ["SPY"]


def test_invalid_and_short_tickers(tmp_path):
    store = DataStore(tmp_path, price_fetcher=lambda t: pd.DataFrame())
    with pytest.raises(InvalidTickerError):
        store.prices("NOPE")
    short = DataStore(tmp_path / "b", price_fetcher=lambda t: raw_frame(50))
    with pytest.raises(InsufficientHistoryError):
        short.prices("NEWCO")


def test_price_index_warns_no_dividends(tmp_path):
    store = DataStore(tmp_path, price_fetcher=lambda t: raw_frame(dividends=False))
    px = store.prices("^N225")
    assert not px.dividends_included
    assert any("price-only" in w for w in px.warnings)


def test_to_usd_divides_by_rate():
    df, _, _ = clean_ohlc(raw_frame())
    fx = pd.Series(150.0, index=df.index[10:])
    out, warnings = to_usd(df, fx)
    assert len(out) == len(df) - 10
    assert np.allclose(out["close"], df["close"].iloc[10:] / 150)
    assert warnings


def test_transient_unit_glitch_removed():
    raw = raw_frame()
    for c in ("Open", "High", "Low", "Close", "Adj Close"):
        raw.iloc[100:102, raw.columns.get_loc(c)] /= 100
    df, _, warnings = clean_ohlc(raw)
    assert len(df) == 298
    assert df["raw_close"].pct_change().abs().max() < 0.05
    assert any("bad price row" in w for w in warnings)


def test_unadjusted_split_back_adjusted():
    raw = raw_frame()
    for c in ("Open", "High", "Low", "Close", "Adj Close"):
        raw.iloc[150:, raw.columns.get_loc(c)] /= 10
    df, _, warnings = clean_ohlc(raw)
    assert len(df) == 300
    assert df["raw_close"].pct_change().abs().max() < 0.05
    assert any("1:10 split" in w for w in warnings)


def test_real_crash_left_alone():
    raw = raw_frame()
    for c in ("Open", "High", "Low", "Close", "Adj Close"):
        raw.iloc[150:, raw.columns.get_loc(c)] *= 0.62  # -38% crash, not a split ratio
    df, _, warnings = clean_ohlc(raw)
    assert df["raw_close"].pct_change().min() < -0.3
    assert not any("split" in w for w in warnings)


def test_corrupt_adjusted_close_falls_back_to_close():
    raw = raw_frame()
    raw.iloc[200:, raw.columns.get_loc("Adj Close")] *= -1
    df, divs, warnings = clean_ohlc(raw)
    assert not divs
    assert np.allclose(df["close"], df["raw_close"])
    assert any("corrupt" in w for w in warnings)


def test_dividend_adjustment_gives_total_return():
    from macross.data import dividend_adjusted_close

    idx = pd.bdate_range("2020-01-01", periods=4)
    close = pd.Series([100.0, 100.0, 98.0, 98.0], index=idx)  # $2 dividend, price drops on ex-date
    divs = pd.Series([0, 0, 2.0, 0], index=idx)
    adj, _ = dividend_adjusted_close(close, divs)
    assert adj.iloc[2] / adj.iloc[1] == pytest.approx(1.0)  # no loss to a holder through the ex-date
    assert adj.iloc[-1] == 98.0


def test_implausible_dividend_ignored():
    from macross.data import dividend_adjusted_close

    idx = pd.bdate_range("2020-01-01", periods=3)
    adj, warnings = dividend_adjusted_close(pd.Series([10.0, 10, 10], index=idx), pd.Series([0, 5.0, 0], index=idx))
    assert np.allclose(adj, 10.0)
    assert warnings


def test_store_memory_is_bounded_and_missing_tickers_are_remembered(tmp_path):
    import pandas as pd
    from macross.data import DataStore

    calls = []

    def fetch(t):
        calls.append(t)
        if t.startswith("NONE"):
            return pd.DataFrame()
        idx = pd.bdate_range("2020-01-01", periods=150)
        return pd.DataFrame({"Open": 1.0, "Close": 1.0, "Adj Close": 1.0}, index=idx)

    s = DataStore(tmp_path, price_fetcher=fetch, max_memory_items=3)
    for t in ("AAA", "BBB", "CCC", "DDD"):
        s.prices(t)
    assert len(s._memory) == 3
    for _ in range(3):
        try:
            s.prices("NONEX")
        except Exception:
            pass
    assert calls.count("NONEX") == 1
