"""API tests run offline against the bundled snapshots (MACROSS_OFFLINE=1)."""

import os

os.environ["MACROSS_OFFLINE"] = "1"
os.environ["CACHE_DIR"] = os.path.join(os.path.dirname(__file__), ".tmp-cache")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_meta_lists_presets():
    r = client.get("/api/meta").json()
    assert {"us_retail", "jp_retail", "institutional"} <= set(r["presets"])


def test_backtest_spy_default():
    r = client.get("/api/backtest", params={"ticker": "SPY"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["meta"]["currency"] == "USD"
    assert d["meta"]["data_source"] == "snapshot"
    s = d["series"]
    assert len(s["dates"]) == len(s["close"]) == len(s["growth_strategy"]) <= 2600
    assert d["metrics"]["strategy"]["trades"] > 5
    assert {b["mode"] for b in d["bias_check"]} == {"lookahead", "next_open", "next_close"}


def test_backtest_japan_usd_view_and_contributions():
    r = client.get("/api/backtest", params={"ticker": "^N225", "currency": "usd", "monthly": 1000, "start": "1995-01-01"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["meta"]["currency"] == "USD" and d["meta"]["local_currency"] == "JPY"
    assert d["metrics"]["strategy"]["irr"] is not None
    assert d["metrics"]["strategy"]["total_contributed"] == d["metrics"]["buy_hold"]["total_contributed"]


def test_bad_inputs():
    assert client.get("/api/backtest", params={"short": 200, "long": 50}).status_code == 422
    assert client.get("/api/backtest", params={"ticker": "VOD.L"}).status_code == 404
    assert client.get("/api/backtest", params={"ticker": "ZZZZNOTREAL"}).status_code in (404, 503)
    assert client.get("/api/backtest", params={"start": "2026-11-01"}).status_code == 422
    assert client.get("/api/backtest", params={"start": "31/01/2010"}).status_code == 422


def test_robustness():
    r = client.get("/api/robustness", params={"ticker": "SPY", "start": "2000-01-01"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["sweep"]["stability"]["n_trials"] > 30
    assert len(d["costs"]["rows"]) == 11
    assert d["monte_carlo"]["n_sims"] == 300


def test_search_filters_to_us_and_tokyo(monkeypatch):
    import app.main as m

    fake = [
        {"symbol": "TM", "quoteType": "EQUITY", "exchDisp": "NYSE", "shortname": "Toyota Motor Corporation"},
        {"symbol": "7203.T", "quoteType": "EQUITY", "exchDisp": "Tokyo Stock Exchange", "shortname": "TOYOTA MOTOR CORP"},
        {"symbol": "TOYOF", "quoteType": "EQUITY", "exchDisp": "OTC Markets", "shortname": "Toyota Motor Corp."},
        {"symbol": "SCT.LS", "quoteType": "EQUITY", "exchDisp": "Lisbon", "shortname": "Toyota Caetano"},
        {"symbol": "^FTSE", "quoteType": "INDEX", "exchDisp": "FTSE", "shortname": "FTSE 100"},
        {"symbol": "TOYOTA-OPT", "quoteType": "OPTION", "exchDisp": "OPR", "shortname": "x"},
    ]
    monkeypatch.delenv("MACROSS_OFFLINE", raising=False)
    monkeypatch.setattr(m, "SEARCHER", lambda q: fake)
    m._search_cached.cache_clear()
    r = client.get("/api/search", params={"q": "toyota"})
    assert r.status_code == 200
    got = [x["symbol"] for x in r.json()["results"]]
    assert got == ["TM", "7203.T"]
    assert r.json()["results"][1]["market"] == "Tokyo"


def test_bad_or_reversed_dates_are_422_not_500():
    for path in ("/api/backtest", "/api/robustness"):
        assert client.get(path, params={"start": "abc"}).status_code == 422
        assert client.get(path, params={"start": "2020-13-45"}).status_code == 422
        r = client.get(path, params={"start": "2020-01-01", "end": "2019-01-01"})
        assert r.status_code == 422 and "before the end date" in r.json()["detail"]


def test_capital_below_one_rejected():
    assert client.get("/api/backtest", params={"capital": 1e-300}).status_code == 422


def test_robustness_warms_up_the_users_long_window():
    d = client.get("/api/robustness", params={"short": 50, "long": 450}).json()
    assert "450 days" in " ".join(d["meta"]["warnings"])


RULE_PARAMS = [
    {"rule": "sma_cross", "short": 50, "long": 200},
    {"rule": "ema_cross", "short": 12, "long": 26},
    {"rule": "price_sma", "long": 200},
    {"rule": "momentum", "long": 252},
    {"rule": "breakout", "short": 20, "long": 55},
    {"rule": "rsi", "short": 14, "long": 1, "rsi_low": 30, "rsi_high": 70},
]


def test_every_rule_backtests_and_reports_today():
    for p in RULE_PARAMS:
        r = client.get("/api/backtest", params={"ticker": "SPY", **p})
        assert r.status_code == 200, (p, r.text)
        d = r.json()
        assert d["meta"]["rule"]["kind"] == p["rule"]
        t = d["today"]
        assert t["as_of"] >= d["meta"]["end"] and isinstance(t["in_market"], bool) and t["action"]
        assert len(d["series"]["lines"]) <= 2
        for line in d["series"]["lines"]:
            assert len(line["values"]) == len(d["series"]["dates"])


def test_meta_lists_every_rule_with_defaults():
    rules = client.get("/api/meta").json()["rules"]
    assert set(rules) == {p["rule"] for p in RULE_PARAMS}
    assert rules["price_sma"]["defaults"]["long"] == 200


def test_rule_parameter_errors_are_friendly():
    r = client.get("/api/backtest", params={"rule": "breakout", "short": 55, "long": 20})
    assert r.status_code == 422 and "exit period" in r.json()["detail"]
    r = client.get("/api/backtest", params={"rule": "rsi", "rsi_low": 70, "rsi_high": 30})
    assert r.status_code == 422 and "RSI" in r.json()["detail"]
    assert client.get("/api/backtest", params={"rule": "martingale"}).status_code == 422


def test_export_daily_and_trades_csv():
    r = client.get("/api/export", params={"ticker": "SPY", "kind": "daily", "rule": "ema_cross", "short": 12, "long": 26})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert 'filename="SPY_EMA-12-26-crossover_' in r.headers["content-disposition"]
    lines = r.text.strip().split("\n")
    header = lines[0].split(",")
    assert header[:2] == ["date", "price_USD"] and "EMA 12" in header and "strategy_value_USD" in header
    assert len(lines) > 2000  # full daily resolution, not the downsampled chart
    t = client.get("/api/export", params={"ticker": "SPY", "kind": "trades"})
    assert t.status_code == 200 and t.text.startswith("entry_date,entry_price,exit_date")


def test_export_compare_has_every_rule_and_buy_hold():
    r = client.get("/api/export", params={"ticker": "SPY", "kind": "compare", "short": 20, "long": 100})
    assert r.status_code == 200, r.text
    rows = r.text.strip().split("\n")
    body = "\n".join(rows[1:])
    assert "(your settings)" in body and "Buy and hold" in body
    assert len(rows) == 1 + 7 + 1  # header, your 20/100 + 6 defaults, buy and hold
    starts = {row.split(",")[2] for row in rows[1:]}
    assert len(starts) == 1  # every rule on the same dates


def test_robustness_for_non_crossover_rules():
    for p in ({"rule": "rsi", "short": 14}, {"rule": "price_sma", "long": 200}):
        r = client.get("/api/robustness", params={"ticker": "SPY", **p})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["meta"]["rule"]["kind"] == p["rule"]
        assert d["sweep"]["stability"]["n_trials"] >= 5


def test_sma_long_window_of_one_still_rejected():
    r = client.get("/api/backtest", params={"rule": "sma_cross", "short": 1, "long": 1})
    assert r.status_code == 422
