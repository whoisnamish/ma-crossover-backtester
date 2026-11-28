---
version: 1
slug: "web-src-app-page-tsx"
primary_target: "web/src/app/page.tsx"
related_targets: ["web/src/app/research/page.tsx","web/src/app/methodology/page.tsx"]
---

## Scope

Surfaces: `/` Backtester (Operate), `/research` (Read), `/methodology` (Read), `/disclaimer` (Read). One visual world across all four.

## Audience and job

Finance internship recruiters/interviewers judging rigor in minutes; public users running a backtest on a US or Tokyo ticker. Job on `/`: set ticker, windows, execution, costs, cash flows, dates; read the honest result vs buy-and-hold; see how lookahead and costs would change it; share the URL.

## Constraints

Dark mode default (pinned). Must read as a real product. Mobile fast. Free API may cold-start 30–60 s: show it plainly. No invented claims; research text is a labeled draft.

## Direction contract

THESIS: The backtester is a living broker research note: every chart is a numbered Exhibit whose title states the finding and whose source line states the assumptions. Refuses the category default of a dark KPI-tile dashboard with neon accents and unlabelled charts.

OWN-WORLD: Night-desk research note: deep navy ground #0b1220, raised panels #141d2e, rule lines #22304a, ivory text #e6e9ef, muted #8b96ad. Fixed inks: strategy research-blue #5b8def, buy-and-hold ivory-grey, short SMA gold #c9a227, long SMA teal, lookahead/sell red #e5534b, buy green. Source Serif 4 for exhibit and section titles, Public Sans for UI and tabular figures. Rules not boxes: 2px ivory rule above each exhibit, 3px blue rule under the masthead. Square corners (2–4px), no shadows, no gradients.

STORY: Visitor sees the verdict box first (computed from results), understands the strategy-vs-hold trade-off in one table, then the Exhibits prove it; the bias check shows how much a lookahead bug would inflate this very result. They change inputs, rerun, share the URL.

FIRST VIEWPORT: Masthead (name, nav) with blue rule. Desktop: a full-width settings bar under the masthead (ticker, windows, execution segment with a red WRONG lookahead option, cost preset + bp inputs, Run backtest; second row for suggested tickers, cash flows, capital, dates, toggles). Below it, left column ~380px = summary box (verdict badge, ticker title, plain-English sentence, strategy/hold table, margin notes on execution, costs, cash); right = Exhibit 1 (price, both SMAs, in-market bands, buy/sell markers) with source line. Below: Exhibits 2–4 in a three-column grid (growth of capital, drawdowns, lookahead check), then robustness Exhibits 5–7, full statistics, calendar years, trade log. Mobile: settings collapse to a one-line summary with an Edit button; verdict box first, then exhibits stack.

FORM: Sell-side Research Note, IMPECCABLE'S PICK (my rank 1; roll assigned rank 4, user chose the pick). seed:7d430f45da53952b

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
