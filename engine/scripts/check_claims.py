"""Check that the written claims on the Research page still match the data.

The Research page fills in every number from ``web/public/data/research.json``,
but some sentences also state a direction ("the crossover lagged in both
markets after 2013"). When the monthly refresh regenerates the data, a new
month could flip one of those. This script re-checks each such sentence and
exits with an error listing any that no longer hold, so the refresh stops and
a person rewrites the sentence instead of publishing a contradiction.

Run: ``python engine/scripts/check_claims.py [path/to/research.json]``
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[2]
DEFAULT = ROOT / "web" / "public" / "data" / "research.json"


def claims(d: dict) -> list[tuple[str, Callable[[], bool]]]:
    U, J = d["markets"]["US"], d["markets"]["JP"]
    m = {k: v["metrics"] for k, v in d["markets"].items()}
    sub = {k: v["subperiods"] for k, v in d["markets"].items()}
    reg = {k: v["regimes"]["summary"] for k, v in d["markets"].items()}

    def cagr_gap(k: str) -> float:
        return m[k]["strategy"]["cagr"] - m[k]["buy_hold"]["cagr"]

    def era_beats(k: str, i: int) -> bool:
        return sub[k][i]["strategy"]["cagr"] > sub[k][i]["buy_hold"]["cagr"]

    def la(k: str, rule: str, mode: str) -> float:
        return next(r["cagr"] for r in d["markets"][k]["lookahead"][rule] if r["mode"] == mode)

    def zero_cost_row(k: str, rule: str) -> dict:
        return next(r for r in d["markets"][k]["costs"][rule]["rows"] if r["bps"] == 0)

    def bh_cagr_at_cost(k: str) -> float:
        return next(r["bh_cagr"] for r in d["markets"][k]["costs"]["10/50"]["rows"] if r["bps"] == d["settings"]["cost_bps_per_side"])

    return [
        ("Intro: in both markets it gave up little return (within 1.5 pp a year of buy-and-hold, or ahead).",
         lambda: all(cagr_gap(k) > -0.015 for k in m)),
        ("Intro: it cut the worst loss by more than a third in both markets.",
         lambda: all(m[k]["strategy"]["max_drawdown"] / m[k]["buy_hold"]["max_drawdown"] < 2 / 3 for k in m)),
        ("Finding 1: in Japan the crossover and buy-and-hold CAGRs were almost identical (within 0.5 pp).",
         lambda: abs(cagr_gap("JP")) < 0.005),
        ("Finding 1: Sharpe ratios improved in both markets.",
         lambda: all(m[k]["strategy"]["sharpe"] > m[k]["buy_hold"]["sharpe"] for k in m)),
        ("Exhibit 1: the S&P 500 crossover ends ahead of holding.",
         lambda: m["US"]["strategy"]["final_value"] > m["US"]["buy_hold"]["final_value"]),
        ("Exhibit 3 note: the US crossover's worst drawdown came in the 2020 COVID crash.",
         lambda: str(m["US"]["strategy"].get("max_drawdown_trough", "")).startswith("2020")),
        ("Finding 2: in Japan 1990-2012 the crossover did not make money, but lost far less than holding.",
         lambda: sub["JP"][1]["strategy"]["cagr"] < 0.005
         and sub["JP"][1]["strategy"]["max_drawdown"] > sub["JP"][1]["buy_hold"]["max_drawdown"] / 2),
        ("Finding 2: in the US 1990-2012 the crossover still came out ahead.",
         lambda: era_beats("US", 1)),
        ("Finding 2: after 2013 the crossover lagged in both markets.",
         lambda: not era_beats("US", 2) and not era_beats("JP", 2)),
        ("Exhibit 5: S&P 500 by era, the crossover led until 2012, then trailed.",
         lambda: era_beats("US", 0) and era_beats("US", 1) and not era_beats("US", 2)),
        ("Exhibit 6: Nikkei by era, an edge in 1990-2012 and a lag either side.",
         lambda: era_beats("JP", 1) and not era_beats("JP", 0) and not era_beats("JP", 2)),
        ("Finding 3: in trending-down blocks it beat holding most of the time, in trending-up blocks less than half, in both markets.",
         lambda: all(reg[k]["trending_down"]["strategy_beats_pct"] > 0.5 and reg[k]["trending_up"]["strategy_beats_pct"] < 0.5 for k in reg)),
        ("Finding 4: a 10/50 crossover never beats buy-and-hold on CAGR in either market, even at zero cost.",
         lambda: all(zero_cost_row(k, "10/50")["strategy_cagr"] < zero_cost_row(k, "10/50")["bh_cagr"] for k in m)),
        ("Finding 5: for 10/50, lookahead turns a losing rule into one that looks like it beats the market.",
         lambda: all(la(k, "10/50", "next_open") < bh_cagr_at_cost(k) < la(k, "10/50", "lookahead") for k in m)),
        ("Finding 6: in the US 50/200 sits on a plateau (top quarter of the grid, neighbours within 0.05 Sharpe).",
         lambda: U["sweep"]["stability"]["percentile"] >= 0.75
         and abs(U["sweep"]["stability"]["neighbour_mean"] - U["sweep"]["stability"]["value"]) < 0.05),
        ("Finding 6: in Japan 50/200 sits near the median of the grid (30th-70th percentile).",
         lambda: 0.3 <= J["sweep"]["stability"]["percentile"] <= 0.7),
        ("Finding 6: the best in-sample pair did worse out of sample than plain 50/200, in both markets.",
         lambda: all(d["markets"][k]["train_test"]["out_of_sample"]["best"]["sharpe"] < d["markets"][k]["train_test"]["out_of_sample"]["default"]["sharpe"] for k in m)),
        ("Finding 6: walk-forward re-optimising did worse than keeping 50/200, in both markets.",
         lambda: all(d["markets"][k]["walk_forward"]["summary"]["walk_forward"]["sharpe"] < d["markets"][k]["walk_forward"]["summary"]["fixed_50_200"]["sharpe"] for k in m)),
        ("Finding 7: US timing is significant against random timing (p < 0.05); Japan's is not.",
         lambda: U["monte_carlo"]["p_value_sharpe"] < 0.05 <= J["monte_carlo"]["p_value_sharpe"]),
        ("Finding 7: the deflated Sharpe ratio is short of 0.95 in both markets.",
         lambda: all(d["markets"][k]["deflated_sharpe"]["default"]["deflated_sharpe"] < 0.95 for k in m)),
        ("Dividend check: counting dividends makes the strategy look worse, and it lags buy-and-hold in both markets.",
         lambda: all(d["etf_check"][k]["edge_total_return"] < min(0.0, d["etf_check"][k]["edge_price_only"]) for k in ("US", "JP"))),
    ]


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    data = json.loads(path.read_text())
    failed = []
    for text, check in claims(data):
        try:
            ok = bool(check())
        except (KeyError, TypeError, StopIteration, ZeroDivisionError) as exc:
            ok = False
            text += f" (could not check: {exc!r})"
        print(("ok    " if ok else "FAIL  ") + text)
        if not ok:
            failed.append(text)
    print(f"\n{len(failed)} of {len(claims(data))} claims no longer hold for data to {data['window']['end']}.")
    if failed:
        print("Rewrite those sentences in web/src/app/research/page.tsx before publishing this refresh.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
