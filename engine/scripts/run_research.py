"""Run every research study and write results for the website and README.

Usage (from the repo root, with the virtualenv active):

    python engine/scripts/run_research.py

Outputs:
    web/public/data/research.json   – everything the Research page renders
    docs/img/*.png                   – static charts for the README / summary
    data/snapshot/*.csv              – bundled fallback data for the API
"""

from __future__ import annotations

import json
import math
import shutil
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))

from macross import BacktestConfig, CostModel, ExecutionMode, compute_metrics, prepare_frame, run_backtest  # noqa: E402
from macross.data import DataStore, to_usd  # noqa: E402
from macross.metrics import drawdown_series, periods_per_year  # noqa: E402
from macross.research import (  # noqa: E402
    Window,
    buy_hold_returns,
    cost_sensitivity,
    deflated_sharpe,
    lookahead_study,
    parameter_sweep,
    random_entry_monte_carlo,
    regime_analysis,
    strategy_returns,
    summarize,
    sweep_stability,
    train_test_split,
    walk_forward,
)

OUT_JSON = ROOT / "web" / "public" / "data" / "research.json"
IMG = ROOT / "docs" / "img"
SNAP = ROOT / "data" / "snapshot"
CACHE = ROOT / ".cache"

INDEX_COST = CostModel(commission_bps=1, slippage_bps=4)  # 5 bp per side for the index study
MODE = ExecutionMode.NEXT_CLOSE  # Nikkei opens before 1988 are unusable, so both markets trade at the close
MAX_WARMUP = 300  # longest window in the sweep
SUBPERIODS = [("1966–1989", "1966-01-01", "1989-12-31"), ("1990–2012", "1990-01-01", "2012-12-31"), ("2013–today", "2013-01-01", None)]
MARKETS = {"US": ("^GSPC", "S&P 500"), "JP": ("^N225", "Nikkei 225")}


def clean(x):
    """Make numpy/NaN/inf JSON-safe."""
    if isinstance(x, dict):
        return {str(k): clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [clean(v) for v in x]
    if isinstance(x, np.ndarray):
        return clean(x.tolist())
    if isinstance(x, (np.floating, float)):
        f = float(x)
        if math.isnan(f):
            return None
        if math.isinf(f):
            return "inf" if f > 0 else "-inf"
        return round(f, 6)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (pd.Timestamp, date)):
        return str(pd.Timestamp(x).date())
    return x


def monthly(dates: pd.DatetimeIndex, values: np.ndarray) -> dict:
    s = pd.Series(values, index=dates)
    m = s.groupby([dates.year, dates.month]).tail(1)
    return {"dates": [str(d.date()) for d in m.index], "values": m.to_numpy().tolist()}


def main() -> None:
    store = DataStore(CACHE, ttl_hours=24)
    frames, prices = {}, {}
    for key, (ticker, _) in MARKETS.items():
        px = store.prices(ticker)
        prices[key] = px
        frames[key] = prepare_frame(px.frame, store.risk_free(px.market))

    # longest common history after the longest warm-up in the sweep
    common_start = max(f.index[MAX_WARMUP] for f in frames.values())
    common_end = min(f.index[-1] for f in frames.values())
    print("common window", common_start.date(), common_end.date())

    out: dict = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "window": {"start": str(common_start.date()), "end": str(common_end.date())},
        "settings": {"short": 50, "long": 200, "execution": MODE.value, "cost_bps_per_side": INDEX_COST.per_side_bps},
        "markets": {},
    }

    for key, (ticker, name) in MARKETS.items():
        f = frames[key]
        s_pos = int(f.index.searchsorted(common_start))
        e_pos = int(f.index.searchsorted(common_end, side="right")) - 1
        win = Window(f, s_pos, e_pos)
        print(f"== {name}: {win.dates[0].date()} – {win.dates[-1].date()}")

        cfg = BacktestConfig(50, 200, MODE, INDEX_COST, start=common_start.date(), end=common_end.date())
        run = run_backtest(prices[key].frame, cfg, store.risk_free(prices[key].market))
        m_s = compute_metrics(run.strategy, run.rf_returns, run.strategy_gross)
        m_b = compute_metrics(run.benchmark, run.rf_returns)
        strat_r, bench_r = run.strategy.returns, run.benchmark.returns

        sub = []
        for label, a, b in SUBPERIODS:
            sp = int(f.index.searchsorted(pd.Timestamp(a)))
            ep = e_pos if b is None else int(f.index.searchsorted(pd.Timestamp(b), side="right")) - 1
            w = Window(f, max(sp, s_pos), ep)
            sub.append({"label": label, "start": str(w.dates[0].date()), "end": str(w.dates[-1].date()),
                        "strategy": summarize(strategy_returns(w, 50, 200, MODE, INDEX_COST.rate), w),
                        "buy_hold": summarize(buy_hold_returns(w, INDEX_COST.rate), w),
                        "price_change": float(w.frame["close"].iloc[w.end] / w.frame["close"].iloc[w.start] - 1)})

        look = {f"{s}/{l}": lookahead_study(win, s, l, INDEX_COST.rate) for s, l in ((10, 50), (20, 100), (50, 200))}
        costs = {f"{s}/{l}": cost_sensitivity(win, s, l, MODE) for s, l in ((10, 50), (50, 200))}
        sweep = parameter_sweep(win, MODE, INDEX_COST.rate)
        stab = sweep_stability(sweep)
        ppy = periods_per_year(win.dates)
        dsr = deflated_sharpe(strat_r, win.rf, sweep["sharpe"].ravel(), ppy)
        best = stab["best"]
        best_r = strategy_returns(win, best["short"], best["long"], MODE, INDEX_COST.rate)
        dsr_best = deflated_sharpe(best_r, win.rf, sweep["sharpe"].ravel(), ppy)
        tt = train_test_split(win, MODE, INDEX_COST.rate, pd.Timestamp("2000-01-01"))
        wf = walk_forward(win, MODE, INDEX_COST.rate, train_years=10, test_years=2)
        reg = regime_analysis(win, strat_r, bench_r, block=126, threshold=0.15)
        mc = random_entry_monte_carlo(win, run.strategy.position, n_sims=1000, cost_rate=INDEX_COST.rate)

        # USD view of the Nikkei (unhedged), from the first FX date
        usd = None
        if key == "JP":
            usd_px, _ = to_usd(prices[key].frame, store.usdjpy())
            us_rf = store.risk_free("US")
            fu = prepare_frame(usd_px, us_rf)
            # signals from yen prices: the strategy trades the Japanese market, the investor counts in dollars
            from macross.signals import crossover_signal
            from macross.backtest import fast_returns, window_positions
            sig = crossover_signal(f["close"], 50, 200).reindex(fu.index).fillna(0).astype(np.int8).to_numpy()
            sp = max(int(fu.index.searchsorted(common_start)), 1)
            wu = Window(fu, sp, len(fu) - 1)
            a, b = window_positions(sig, MODE, wu.start)
            ru = fast_returns(fu, a, b, wu.start, INDEX_COST.rate, True, wu.end)
            usd = {"start": str(wu.dates[0].date()), "strategy": summarize(ru, wu), "buy_hold": summarize(buy_hold_returns(wu, INDEX_COST.rate), wu)}

        out["markets"][key] = {
            "ticker": ticker,
            "name": name,
            "currency": prices[key].currency,
            "dividends_included": prices[key].dividends_included,
            "metrics": {"strategy": m_s.to_dict(), "buy_hold": m_b.to_dict()},
            "equity": {"strategy": monthly(run.strategy.dates, run.strategy.twr_index), "buy_hold": monthly(run.benchmark.dates, run.benchmark.twr_index)},
            "drawdown": {"strategy": monthly(run.strategy.dates, drawdown_series(strat_r)), "buy_hold": monthly(run.benchmark.dates, drawdown_series(bench_r))},
            "position": monthly(run.strategy.dates, run.strategy.position.astype(float)),
            "subperiods": sub,
            "lookahead": look,
            "costs": costs,
            "sweep": {"shorts": sweep["shorts"], "longs": sweep["longs"], "sharpe": sweep["sharpe"], "cagr": sweep["cagr"], "stability": stab},
            "deflated_sharpe": {"default": dsr, "best": dsr_best},
            "train_test": tt,
            "walk_forward": wf,
            "regimes": {k: v for k, v in reg.items() if k != "blocks"} | {"blocks": reg["blocks"]},
            "monte_carlo": mc,
            "usd_view": usd,
        }
        print(f"   strat CAGR {m_s.cagr:.4f} Sharpe {m_s.sharpe:.3f} MDD {m_s.max_drawdown:.3f} | B&H {m_b.cagr:.4f} {m_b.sharpe:.3f} {m_b.max_drawdown:.3f}")
        print(f"   MC p(sharpe) {mc['p_value_sharpe']:.3f}  DSR {dsr['deflated_sharpe']:.3f}  breakeven {costs['50/200']['breakeven_bps_cagr']}")

    out["etf_check"] = etf_check(store)

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(clean(out), separators=(",", ":")))
    print("wrote", OUT_JSON, f"{OUT_JSON.stat().st_size/1024:.0f} KB")
    make_charts(out)
    write_snapshots()


def etf_check(store: DataStore) -> dict:
    """Measure the dividend bias: same rule, same dates, price index vs total-return ETF.

    Also the realistic retail version: ETF, dividends included, next-open fills,
    retail costs.
    """
    res = {}
    pairs = {"US": ("^GSPC", "SPY", CostModel(0, 2)), "JP": ("^N225", "1306.T", CostModel(0, 5))}
    for k, (index_t, etf_t, retail) in pairs.items():
        idx_px, etf_px = store.prices(index_t), store.prices(etf_t)
        rf = store.risk_free(etf_px.market)
        start = etf_px.frame.index[199]
        rows = {}
        for label, px, mode, cost in (
            ("index_price_only", idx_px, MODE, INDEX_COST),
            ("etf_total_return", etf_px, MODE, INDEX_COST),
            ("etf_retail", etf_px, ExecutionMode.NEXT_OPEN, retail),
        ):
            run = run_backtest(px.frame, BacktestConfig(50, 200, mode, cost, start=start.date()), rf)
            rows[label] = {
                "ticker": px.ticker,
                "execution": mode.value,
                "cost_bps": cost.per_side_bps,
                "strategy": compute_metrics(run.strategy, run.rf_returns, run.strategy_gross).to_dict(),
                "buy_hold": compute_metrics(run.benchmark, run.rf_returns).to_dict(),
            }
        r0, r1 = rows["index_price_only"], rows["etf_total_return"]
        res[k] = {
            "start": str(start.date()),
            "rows": rows,
            "edge_price_only": r0["strategy"]["cagr"] - r0["buy_hold"]["cagr"],
            "edge_total_return": r1["strategy"]["cagr"] - r1["buy_hold"]["cagr"],
            "warnings": etf_px.warnings,
        }
        print(f"   {k}: CAGR edge price-only {res[k]['edge_price_only']*100:.2f}pp, total-return {res[k]['edge_total_return']*100:.2f}pp")
    return res


def make_charts(out: dict) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    IMG.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 150})
    col = {"strategy": "#1f6feb", "buy_hold": "#8b949e"}

    fig, axes = plt.subplots(1, 2, figsize=(11, 3.8), sharey=False)
    for ax, key in zip(axes, ("US", "JP")):
        m = out["markets"][key]
        for arm, label in (("buy_hold", "Buy & hold"), ("strategy", "SMA 50/200")):
            e = m["equity"][arm]
            ax.plot(pd.to_datetime(e["dates"]), e["values"], color=col[arm], lw=1.4, label=label)
        ax.set_yscale("log")
        ax.set_title(f"{m['name']} — growth of 1 (log scale)")
        ax.axvspan(pd.Timestamp("1990-01-01"), pd.Timestamp("2012-12-31"), color="#d29922", alpha=0.08, lw=0)
        ax.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(IMG / "equity_us_jp.png")
    plt.close(fig)

    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2))
    for ax, key in zip(axes, ("US", "JP")):
        sw = out["markets"][key]["sweep"]
        z = np.array([[np.nan if v is None else v for v in row] for row in sw["sharpe"]])
        im = ax.imshow(z, origin="lower", cmap="viridis", aspect="auto")
        ax.set_xticks(range(len(sw["longs"])), sw["longs"])
        ax.set_yticks(range(len(sw["shorts"])), sw["shorts"])
        ax.set_xlabel("Long window")
        ax.set_ylabel("Short window")
        i, j = sw["shorts"].index(50), sw["longs"].index(200)
        ax.scatter([j], [i], s=140, facecolors="none", edgecolors="white", lw=2)
        ax.set_title(f"{out['markets'][key]['name']} — Sharpe by window (○ = 50/200)")
        fig.colorbar(im, ax=ax, shrink=0.85)
    fig.tight_layout()
    fig.savefig(IMG / "heatmaps.png")
    plt.close(fig)

    fig, axes = plt.subplots(1, 2, figsize=(11, 3.6))
    for ax, key in zip(axes, ("US", "JP")):
        cs = out["markets"][key]["costs"]["50/200"]
        bps = [r["bps"] for r in cs["rows"]]
        ax.plot(bps, [r["strategy_cagr"] * 100 for r in cs["rows"]], color=col["strategy"], lw=1.6, label="SMA 50/200")
        ax.plot(bps, [r["bh_cagr"] * 100 for r in cs["rows"]], color=col["buy_hold"], lw=1.6, ls="--", label="Buy & hold")
        be = cs["breakeven_bps_cagr"]
        if isinstance(be, (int, float)):
            ax.axvline(be, color="#d29922", lw=1)
            ax.text(be, ax.get_ylim()[1], f" breakeven {be:.0f} bp", va="top", fontsize=9, color="#9a6700")
        ax.set_xlabel("Cost per side (bp)")
        ax.set_ylabel("CAGR (%)")
        ax.set_title(f"{out['markets'][key]['name']} — cost sensitivity")
        ax.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(IMG / "costs.png")
    plt.close(fig)

    fig, axes = plt.subplots(1, 2, figsize=(11, 3.4))
    for ax, key in zip(axes, ("US", "JP")):
        mc = out["markets"][key]["monte_carlo"]
        h = mc["sharpe_hist"]
        centers = (np.array(h["edges"][:-1]) + np.array(h["edges"][1:])) / 2
        ax.bar(centers, h["counts"], width=np.diff(h["edges"]), color="#8b949e", alpha=0.7)
        ax.axvline(mc["actual"]["sharpe"], color=col["strategy"], lw=2)
        ax.set_title(f"{out['markets'][key]['name']} — random entries vs 50/200 (p={mc['p_value_sharpe']:.2f})")
        ax.set_xlabel("Sharpe of 1,000 random-timing strategies")
    fig.tight_layout()
    fig.savefig(IMG / "monte_carlo.png")
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 3.4))
    labels, ups = [], []
    for key in ("US", "JP"):
        for pair in ("10/50", "20/100", "50/200"):
            rows = {r["mode"]: r for r in out["markets"][key]["lookahead"][pair]}
            labels.append(f"{key} {pair}")
            ups.append((rows["lookahead"]["cagr"] - rows["next_close"]["cagr"]) * 100)
    ax.bar(labels, ups, color=["#1f6feb"] * 3 + ["#bf3989"] * 3)
    ax.axhline(0, color="#57606a", lw=0.8)
    ax.set_ylabel("CAGR inflation (pp/yr)")
    ax.set_title("How much lookahead bias inflates CAGR vs next-close execution")
    fig.tight_layout()
    fig.savefig(IMG / "lookahead.png")
    plt.close(fig)
    print("charts written to", IMG)


def write_snapshots() -> None:
    """Copy cached downloads for the default tickers into the bundled snapshot folder."""
    SNAP.mkdir(parents=True, exist_ok=True)
    names = ["px_SPY", "px_QQQ", "px_^N225", "px_1306.T", "px_1321.T", "px_^GSPC", "fred_DTB3", "fred_INTDSRJPM193N", "fred_IRSTCI01JPM156N", "fred_DEXJPUS"]
    store = DataStore(CACHE, ttl_hours=24)
    for t in ("SPY", "QQQ", "1306.T"):
        store.prices(t)
    for n in names:
        src = CACHE / f"{DataStore._safe(n)}.csv"
        if src.exists():
            shutil.copy(src, SNAP / src.name)
    print("snapshots:", sorted(p.name for p in SNAP.glob("*.csv")))


if __name__ == "__main__":
    main()
