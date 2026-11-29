# MA Crossover Backtester — US & Japan

A public web app that backtests a long-only moving-average crossover on US and Tokyo-listed securities, with honest execution timing, transaction costs, and a research layer that asks whether the results are real or luck.

**Live site:** https://ma-crossover-backtester.vercel.app · **API:** https://macross-api.onrender.com/health (free hosting: the first request after a quiet spell takes 30–60 s while the API wakes up)

Built by Namish Oberoi. Educational tool, not investment advice.

---

## Research question

> Does trend-following behave differently in a long bull market (US, 1966–2026) than in a long sideways or falling market (Japan after 1990)?

The same 50/200-day crossover was run on the S&P 500 and the Nikkei 225 over their longest common history: **29 Mar 1966 to 27 Nov 2026**. The signal forms after the close and trades at the next close, at 5 bp per side. Cash earns the local short rate.

## Key findings

| | S&P 500 crossover | S&P 500 hold | Nikkei crossover | Nikkei hold |
|---|---:|---:|---:|---:|
| CAGR | **8.24%** | 7.53% | **6.18%** | 6.14% |
| Sharpe | **0.35** | 0.26 | **0.31** | 0.27 |
| Max drawdown | **−34%** | −57% | **−36%** | −82% |
| Time in market | 71% | 100% | 63% | 100% |
| Trades (round trips) | 32 | 1 | 40 | 1 |

![Growth of 1, US vs Japan](docs/img/equity_us_jp.png)

1. **Same return, far smaller crashes.** Over 60 years the crossover roughly matched buy-and-hold in both markets and cut the worst drawdown from −57% to −34% (US) and from −82% to −36% (Japan).
2. **In Japan's lost decades (1990–2012) the value was not losing.** The crossover returned −0.9% a year against −5.6% for the index, with a −36% drawdown instead of −82%.
3. **It lags in steady bull markets.** From 2013 to today it trailed buy-and-hold in both markets: 8.5% vs 12.3% in the US and 10.4% vs 13.0% in Japan.
4. **Regimes.** In six-month blocks classified by Kaufman's efficiency ratio, it beat buy-and-hold in **100%** of trending-down blocks in both markets, but in only 30% (US) and 22% (Japan) of trending-up blocks. It behaves like insurance.
5. **Skill vs luck.** US timing beats 97% of random strategies with the same exposure (p = 0.032). Japan's does not (p = 0.118). The deflated Sharpe ratios (0.90 US, 0.91 Japan) both fall short of 0.95 once the 83-setting parameter search is accounted for.

> The full write-up is on the site's **Research** page and in [docs/RESEARCH_SUMMARY.md](docs/RESEARCH_SUMMARY.md). The conclusions there are a **draft** for the author to rewrite.

### How costs changed the results

![Cost sensitivity](docs/img/costs.png)

The 50/200 rule trades about once every two years, so costs barely matter in the US: the strategy keeps its CAGR edge up to **70 bp per side**. Japan's edge is so thin it disappears at **8 bp per side**, about what a Japanese retail investor pays in spread. A faster 10/50 rule never beats buy-and-hold on CAGR in either market, even at zero cost.

### How lookahead bias changed the results

![Lookahead bias](docs/img/lookahead.png)

Using today's close to decide *and* to trade is impossible, and it is the most common backtest bug. For 50/200 the effect is small (−0.09 pp a year in the US, +0.32 pp in Japan) because the rule rarely trades. For 10/50 it adds **+2.1 pp a year in the US and +3.0 pp in Japan**, enough to make a losing rule look like it beats the market. The app includes a "Same close (WRONG)" mode so anyone can see this.

### Is 50/200 overfit?

![Parameter sweep](docs/img/heatmaps.png)

- In the US, 50/200 sits at the **93rd percentile** of 83 window pairs, on a broad plateau. In Japan it is at the **48th percentile**.
- **Train/test (split at 2000):** the best in-sample pair did worse out of sample than plain 50/200. In the US, 5/300 had an OOS Sharpe of 0.38 vs 0.42. In Japan, 10/125 had 0.34 vs 0.37.
- **Walk-forward** (10-year train, 2-year test, rolled 26 times): re-optimising lost to fixed 50/200 in both markets. Sharpe was 0.22 vs 0.36 in the US and 0.31 vs 0.34 in Japan.

![Monte Carlo](docs/img/monte_carlo.png)

### The dividend caveat

^GSPC and ^N225 are price indices with no dividends, which flatters the strategy. On total-return ETFs (SPY from 1993, 1306.T from 2009), counting dividends lowers the crossover's edge by **0.48 pp a year in the US** and **0.31 pp in Japan**. Over those recent periods it lags buy-and-hold in both markets.

---

## What the app does

- **Backtester** (`/backtester`; the home page introduces the product): any US ticker or Tokyo `.T` ticker, plus ^N225 and ^GSPC. Search by company name ("Toyota", "Apple") or ticker; picking a result runs the backtest.
  - Configurable windows.
  - Execution at the next open (default), the next close, or the clearly labelled *wrong* same-day close.
  - Commission and slippage as separate bp inputs, with US retail, Japan retail and Institutional presets.
  - Lump sum, or monthly contributions with IRR.
  - Date range, risk-free rate on cash, and a USD view for Japanese tickers.
- **Charts:** price with both SMAs, buy/sell markers and in-market shading; equity curves; drawdowns; a lookahead check; cost sensitivity with breakeven; a parameter heatmap; and a Monte Carlo histogram.
- **Metrics:** cumulative return, CAGR, volatility, Sharpe, Sortino, max drawdown and its duration, Calmar, time in market, trades, win rate, average holding period, turnover, and cost drag (in % and in currency), plus calendar-year returns and a trade log.
- **Shareable URLs:** every setting is encoded in the query string, e.g. `/?t=^N225&x=next_close&cost=jp_retail`.
- **Cold starts:** the free API sleeps when idle. The site wakes it on page load and shows a timed "waking up" notice instead of hanging.

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTML/JS| V[Next.js on Vercel<br/>/web]
  V -->|static| R[(research.json<br/>pre-computed study)]
  U -->|GET /api/search<br/>GET /api/backtest<br/>GET /api/robustness| A[FastAPI on Render<br/>/api]
  A --> E[macross engine<br/>/engine · pure Python]
  A --> C[(Disk cache 12h<br/>+ in-memory LRU)]
  C -->|miss| Y[Yahoo Finance via yfinance]
  C -->|miss| F[FRED: T-bill, JP call rate, USD/JPY]
  C -->|offline fallback| S[(Bundled snapshot<br/>/data/snapshot)]
```

| Folder | What it is |
|---|---|
| `engine/` | `macross`: a pure Python package (pandas, numpy, yfinance). Typed, with docstrings and tests. Data cleaning, signals, simulator, metrics, research studies. No web code. |
| `engine/scripts/run_research.py` | Regenerates the US vs Japan study: `web/public/data/research.json`, `docs/img/*.png` and `data/snapshot/`. |
| `api/` | FastAPI wrapper: `/health`, `/api/meta`, `/api/search`, `/api/backtest`, `/api/robustness`. |
| `web/` | Next.js 16 + TypeScript frontend: Backtester, Research, Methodology and Disclaimer pages. Charts use uPlot and hand-built SVG. |
| `docs/` | Research summary, interview Q&A, handover note, chart images. |

## Run it locally

You need Python 3.12+ and Node 20+.

```bash
python3 -m venv .venv
```

```bash
source .venv/bin/activate
```

```bash
pip install -e "./engine[dev]" -r api/requirements.txt
```

```bash
cd api && uvicorn app.main:app --reload --port 8000
```

In a second terminal:

```bash
cd web && npm install && cp .env.example .env.local && npm run dev
```

Open http://localhost:3000. To regenerate the research study (it downloads about 60 years of data and takes a few minutes):

```bash
python engine/scripts/run_research.py
```

## Tests and correctness

```bash
cd engine && pytest -q --cov=macross
```

```bash
cd api && MACROSS_OFFLINE=1 pytest -q
```

**100 tests: 94 for the engine (92% line coverage) and 6 for the API**, which run offline against the bundled snapshot. They include:

- **No-lookahead test:** every price after a date is rewritten, and no signal or position before that date may change. A deliberately engineered crash checks that the test would catch the bug.
- **Hand-validated backtest:** a 12-day dataset is worked through by hand in [`engine/tests/fixtures/HAND_CALCULATION.md`](engine/tests/fixtures/HAND_CALCULATION.md). The engine must reproduce it exactly, for every execution mode.
- **Cost arithmetic:** commission plus slippage on every buy and sell, and cost drag.
- **Signal timing:** which day's return each position earns, for every execution mode.
- **Metrics:** each metric checked against closed-form answers (CAGR, Sharpe, Sortino, drawdown and its duration, IRR).
- **Contributions:** both arms receive identical cash flows; IRR and TWR are consistent.
- **Data cleaning:** unadjusted splits, one-day unit glitches, corrupt adjusted closes, dividend reconstruction.
- **Vectorised vs loop simulator:** the two must agree to 1e-14.

CI runs all of this, plus a lint and production build of the frontend, on every push (`.github/workflows/tests.yml`).

## Methodology and limitations

All assumptions are set out on the site's **Methodology** page: execution timing, costs and preset reasoning, split and dividend handling, risk-free rates, contribution handling, metric definitions, the regime definition (efficiency ratio vs ADX), and the research tests. Known limitations: survivorship bias in single tickers, Yahoo data quality, price-only indices, no taxes, and no shorting or leverage.

## Costs

The site runs on free tiers: Vercel Hobby for the frontend and Render Free for the API. The data sources (Yahoo Finance and FRED) are free.

## License

MIT for the code. Market data belongs to its providers and is used here for education.
