# Handover note

## How the project is organised

```
engine/   Python package "macross": all the maths. Start here to change the strategy or metrics.
  macross/data.py       download, clean, cache (Yahoo + FRED)
  macross/signals.py    SMA, crossover signal, execution timing
  macross/backtest.py   day-by-day simulator + fast vectorised version
  macross/metrics.py    CAGR, Sharpe, drawdown, IRR …
  macross/research.py   lookahead, costs, sweep, train/test, walk-forward, regimes, Monte Carlo
  tests/                94 tests, including the no-lookahead test and the hand-worked fixture
  scripts/run_research.py   regenerates the US vs Japan study
api/      FastAPI app (app/main.py) that wraps the engine for the website
web/      Next.js site. Pages in src/app, components in src/components, design system in src/app/globals.css
data/snapshot/   bundled price and rate CSVs used if Yahoo or FRED is down
docs/     this note, research summary, interview Q&A, chart images
render.yaml      Render deployment for the API
.github/workflows/tests.yml   runs all tests and the web build on every push
```

## First deployment (one time, about 20 minutes, free)

You'll do these steps yourself, because they use your accounts.

**1. Put the code on GitHub.** Create an empty repository on github.com, for example `ma-crossover-backtester` (no README, since we have one). Then, in this project folder:

```bash
git remote add origin https://github.com/<your-username>/ma-crossover-backtester.git
```

```bash
git push -u origin main
```

**2. Deploy the API on Render.**
1. Sign up at render.com with "Sign in with GitHub". The free plan needs no card.
2. Click **New + → Blueprint**, pick your repository, and Render reads `render.yaml`.
3. When it asks for `ALLOWED_ORIGINS`, enter `*` for now. You'll tighten it in step 4.
4. Wait for the first build (about 5 minutes), then open `https://<service-name>.onrender.com/health`. You should see `{"status":"ok",...}`. Copy that base URL.

**3. Deploy the site on Vercel.**
1. On vercel.com: **Add New → Project →** import the same repository.
2. Set **Root Directory** to `web`. Vercel detects Next.js by itself.
3. Under **Environment Variables**, add `NEXT_PUBLIC_API_URL` = your Render URL (no trailing slash).
4. Click Deploy. You get a URL like `https://ma-crossover-backtester.vercel.app`.

**4. Lock the API to your site.** In Render → your service → Environment, set `ALLOWED_ORIGINS` to your Vercel URL, then save. Render redeploys.

**5. Fill in the links.** Replace the placeholder URLs at the top of `README.md` and in `docs/RESEARCH_SUMMARY.md`, then commit and push.

## Everyday updates

- **Change anything and push to GitHub.** Vercel and Render both redeploy automatically, and GitHub Actions runs the tests.
- **Refresh the research study** (for example, every few months):

```bash
source .venv/bin/activate && python engine/scripts/run_research.py
```

  This rewrites `web/public/data/research.json`, the charts in `docs/img` and the data snapshot. Re-read the Research page and the README findings afterwards, because the numbers move a little as new data arrives. Then commit and push.
- **Run the tests before pushing:**

```bash
cd engine && pytest -q
```

- **Change cost presets:** edit both `engine/macross/costs.py` and `web/src/lib/params.ts`. They must match.

## Things to know

- **Cold starts.** Render's free API sleeps after 15 idle minutes, and the first visit then takes 30–60 seconds. The site says so on screen. If that bothers you before an interview, open the site a minute early.
- **Yahoo Finance can break.** yfinance is unofficial. If Yahoo changes something, the API falls back to the cached copy or the bundled snapshot (SPY, QQQ, ^GSPC, ^N225, 1306.T, 1321.T), and `pip install -U yfinance` usually fixes it.
- **The Research conclusions are a draft.** Rewrite the "Conclusion" section in `web/src/app/research/page.tsx` and `docs/RESEARCH_SUMMARY.md` in your own words before you share them.

## Ideas for what to add next

1. **More markets:** Euro Stoxx 50, FTSE 100 or the Hang Seng, to test the finding out of sample.
2. **Volatility targeting:** scale the position by recent volatility instead of going all in or all out.
3. **After-tax mode:** apply capital-gains tax on each sale (US and Japan rates).
4. **Asymmetric rules:** a faster re-entry than exit, to reduce the bull-market lag.
5. **Portfolio mode:** the crossover on a 60/40 mix, or across several indices.
6. **Bootstrap confidence intervals** on CAGR and Sharpe, using block bootstrap.
