# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Pinned by the user's brief: `/engine` pure Python package (pandas, numpy, yfinance, pytest); `/api` FastAPI on a free tier (Render); `/web` Next.js + TypeScript on Vercel. Hosting and data cost target: as close to zero as possible.

## Users

- **Primary evaluator:** finance internship recruiters and interviewers (US and Japan markets) who open the live site from an application. They spend minutes, not hours, and judge research rigor: does the author understand lookahead bias, costs, overfitting and out-of-sample testing?
- **Public user:** anyone who wants to backtest a long-only SMA crossover on a US or Tokyo-listed ticker and see honestly how it compares with buy-and-hold.
- **Author:** Namish Oberoi, a student and beginner coder who will maintain, redeploy and talk about the project in interviews.

## Product Purpose

A research-grade moving-average crossover backtester for US and Japanese markets. Success = a visitor can run a correct backtest in seconds, and an interviewer finds evidence of rigor (bias tests, cost sensitivity, parameter stability, walk-forward, regime split, Monte Carlo luck test, US vs Japan study) that a typical student backtester lacks.

## Positioning

Most backtesters show a flattering equity curve. This one is built to show where the flattering number came from: it puts the deliberately wrong lookahead result next to the correct one, prices in costs, tests whether 50/200 is a lucky spike, and asks a real research question (trend-following in a 35-year bull market vs Japan's post-1990 lost decades).

## Operating Context

- Opened from a CV/application link, often on a phone first, then on desktop.
- Free hosting: the API sleeps when idle; the first request can take 30–60 s (cold start). This must be communicated, not hidden.
- Data from Yahoo Finance via yfinance: free, unofficial, sometimes incomplete.

## Capabilities and Constraints

- Strategy: long-only SMA crossover, configurable windows (default 50/200); execution next open (default), next close, or same-day close (lookahead, labeled WRONG).
- Markets: US (SPY, QQQ, any ticker), Japan (^N225, 1306.T, 1321.T, any .T); local currency with optional JPY→USD view.
- Costs: commission + slippage in bps per side; presets US retail / Japan retail / Institutional.
- Contributions: lump sum or monthly (identical cash flows to both arms; IRR + TWR).
- Cash earns a risk-free proxy (US T-bill; ~0 for Japan), default on.
- Shareable URLs encode settings.
- No taxes, no shorting, no leverage.

## Brand Commitments

- Name: **MA Crossover Backtester**. Author byline: **Namish Oberoi**.
- Dark mode default (user requirement). Must look like a real product, not a student project. Responsive and fast on mobile.
- Educational tool, not investment advice; disclaimer required.

## Evidence on Hand

- All findings come from the engine's own runs on yfinance data; written conclusions are drafts the author must review and rewrite.
- No testimonials, users, institutions or press exist; none may be invented.

## Product Principles

1. Show the honest number first; show the flattering number only to explain why it is wrong.
2. Every claim on the site traces to a reproducible engine run.
3. Assumptions are visible where results are shown, not buried.
4. Slow free hosting is stated plainly, never disguised as an error.

## Accessibility & Inclusion

WCAG AA contrast; charts must not rely on colour alone for buy/sell and strategy/benchmark distinctions.
