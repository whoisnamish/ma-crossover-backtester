# DESIGN.md: MA Crossover Backtester

Derived from the shipped build (`web/src/app/globals.css` and components). Direction: **Sell-side Research Note**. The product is laid out like a broker's research note, set on a night desk.

## Thesis
Every chart is a numbered **Exhibit**. Its title states the finding ("Worst drawdown −34% for the crossover vs −57% for buy-and-hold"), and its source line states the assumptions it depends on (data, execution, costs). Titles are written from live numbers, never generic.

## Colour (dark only)
| Token | Value | Use |
|---|---|---|
| `--ground` | #0b1220 | page |
| `--panel` / `--raised` | #111a2b / #16213a | settings bar, summary box, pressed segments |
| `--rule` / `--rule-strong` | #22304a / #34456a | table rules, input borders |
| `--ink` / `--ink-2` / `--muted` | #e6e9ef / #b9c1d0 / #8b96ad | text hierarchy |

**Fixed series inks.** Each colour has one meaning everywhere: in every chart, legend and table header.
- Strategy: blue #6b9bf2
- Buy & hold: ivory-grey #c3c9d4
- Short SMA: gold #d4ad2f
- Long SMA: teal #4fb7a6
- Buy: green #3fbf7f
- Sell and WRONG/lookahead: red #ef6a5f
- In-market periods: a translucent strategy-blue band

Red is reserved for sells, losses and anything wrong. The "Same close" lookahead option, its banner and its bar all carry it.

## Type
- **Source Serif 4** (600/700) for headings, exhibit titles and KPI figures: the research-note voice.
- **Public Sans** for UI, body and tables, with tabular lining figures on (`tnum`, `lnum`) for every number.
- Exhibit title 16.5px serif bold, with a muted "Exhibit n:" prefix. Source lines are 12px muted, with a bold "Source:". Prose pages are 16.5/1.7 at 70ch.

## Shape and depth
- Square-ish corners (3px radius).
- No gradients and no shadows, except the chart tooltip.
- Structure comes from rules: an Exhibit opens with a 2px ivory top rule, the masthead closes with a 3px strategy-blue rule, and KPI strips use a 2px top rule with 1px dividers.

## Layout
- **Backtester:** a full-width settings bar (two rows), then a summary box (~380px) beside Exhibit 1. Below that, Exhibits 2–4 in three columns, robustness Exhibits 5–7, then full statistics beside calendar-year returns, then the trade log.
- **Mobile (≤760px):** the settings collapse to a one-line summary with an "Edit settings" toggle. The verdict box comes first, then everything stacks in one column.
- **Read pages:** a kicker, serif H1 and dek, then a sticky table of contents (200px) beside the content. Exhibits sit in pairs comparing the US and Japan.

## Components
- `Exhibit` and `Key` (legend swatches: line, dashed line, band, buy/sell triangles).
- `TimeChart`, built on uPlot: log scale option, in-market bands, buy/sell markers, labelled date ranges, tooltip, drag to zoom and double-click to reset.
- SVG `Heatmap`, `Bars`, `XYLines` and `Histogram`. The heatmap scale runs from navy to ivory, by lightness. Your setting gets a gold box and the best cell a dashed box.
- Segmented controls: the pressed segment gets a raised fill and a blue underline. The WRONG segment uses red throughout.
- Notices: neutral, `warn` (amber, used for cold starts) and `wrong` (red, used for lookahead). A dashed-gold `draft` note marks text the author must rewrite.
- Verdict badge: an outlined uppercase label in good, mixed or bad tone, computed only from the numbers on screen.

## Voice
Plain English with numbers in every claim. Errors say what happened and what to do next. Nothing is labelled "AI"; draft text is marked as a draft.
