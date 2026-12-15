# MA Crossover Backtester (US and Japan)

A free web app that tests one simple trading rule on US and Japanese stocks, and checks honestly whether it works.

**Try it:** https://ma-crossover-backtester.vercel.app

The API runs on a free server that sleeps when nobody uses it, so your first backtest after a quiet spell can take 30 to 60 seconds.

Built by Namish Oberoi. For learning only, not investment advice.

![Home page](docs/img/app-landing.png)

## The rule

A moving average is the average price over the last N days. The main strategy tracks two of them, a short one (50 days by default) and a long one (200 days).

- When the short average rises above the long one, buy.
- When it drops below, sell and hold cash.

You can change both numbers, pick almost any US ticker or Tokyo `.T` ticker, set trading costs, and compare the result with simply buying and holding.

The backtester also runs five other rules for comparison: an EMA crossover, price above its 200-day average, 12-month momentum, a 55/20-day breakout, and RSI dip buying (the one rule that bets against trends). For any of them it shows whether the rule is invested at the latest close, and you can download a PDF report of the backtest on screen, or the data as CSV, including one file that runs all six rules side by side.

![The backtester](docs/img/app-backtester.png)

## The question I wanted to answer

Does this rule behave differently in a market that mostly went up (the US) than in one that went sideways or down for decades (Japan after 1990)?

I ran the same 50/200 rule on the S&P 500 and the Nikkei 225 from March 1966 to November 2026, with trading costs of 5 bp per side. The numbers below are from that run. The live Research page re-runs the study on the 1st of every month.

| | S&P 500 rule | S&P 500 hold | Nikkei rule | Nikkei hold |
|---|---:|---:|---:|---:|
| Yearly growth (CAGR) | 8.24% | 7.53% | 6.18% | 6.14% |
| Worst fall | −34% | −57% | −36% | −82% |
| Time invested | 71% | 100% | 63% | 100% |

![Growth of 1, US vs Japan](docs/img/equity_us_jp.png)

What I found:

- **About the same return, much smaller crashes.** In Japan the worst fall went from −82% to −36%.
- **It helped most when Japan was falling.** From 1990 to 2012 the rule lost 0.9% a year while the index lost 5.6% a year.
- **It falls behind in long bull markets.** Since 2013 it has trailed buy-and-hold in both countries.
- **It might be partly luck.** The US result beats 97% of random strategies with the same time invested. Japan's doesn't pass that test.
- **Dividends matter.** The long-history indices leave dividends out, which flatters the rule. On ETFs that include them, the rule trails buy-and-hold in both markets.

The full write-up is on the site's Research page and in [docs/RESEARCH_SUMMARY.md](docs/RESEARCH_SUMMARY.md).

## Checks against fooling myself

- **Lookahead bias.** You can't use today's closing price to decide and also trade at that same price. The app has a "Same close (WRONG)" mode so you can see the difference it makes. For a faster 10/50 rule it adds about 2 to 3% a year, enough to make a losing rule look like a winner.
- **Costs.** In the US the 50/200 rule keeps its edge up to 70 bp per side. In Japan the edge is gone at 8 bp.
- **Overfitting.** I tested 83 window pairs. Picking the best pair on old data did worse on new data than just sticking with 50/200.

![Cost sensitivity](docs/img/costs.png)

## How it's built

| Folder | What's in it |
|---|---|
| `engine/` | The Python code that does the maths (pandas, numpy, yfinance), with tests |
| `api/` | A FastAPI server around the engine, hosted on Render |
| `web/` | The Next.js website, hosted on Vercel |
| `docs/` | Research summary, interview prep, handover notes, chart images |

Price data comes from Yahoo Finance and interest rates come from FRED. Both are free, and so is the hosting.

## Run it on your computer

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

Then in a second terminal:

```bash
cd web && npm install && cp .env.example .env.local && npm run dev
```

Open http://localhost:3000.

## Tests

```bash
cd engine && pytest -q
```

There are 140 engine tests and 17 API tests. The two I care about most:

- **A no-lookahead test.** It changes every price after a date and checks that nothing before that date changes.
- **A backtest worked out by hand.** It's a 12-day example in [HAND_CALCULATION.md](engine/tests/fixtures/HAND_CALCULATION.md), and the engine has to match it exactly.

## Limits

No taxes, no short selling, no leverage. Yahoo data has gaps and errors. Testing single stocks that still exist today ignores the companies that went bust (survivorship bias). The Methodology page on the site lists every assumption.

## License

MIT
