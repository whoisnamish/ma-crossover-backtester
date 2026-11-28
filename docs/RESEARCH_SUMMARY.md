# Trend-Following in a Bull Market and a Lost Decade

**A 60-year test of the 50/200-day moving-average crossover on the S&P 500 and the Nikkei 225**
Namish Oberoi · November 2026 · Live tool: https://ma-crossover-backtester.vercel.app · Code: https://github.com/whoisnamish/ma-crossover-backtester

> **DRAFT.** The numbers come from the project's backtest engine. The wording is a first draft for me to rewrite in my own words.

**Question.** Does a simple trend-following rule behave differently in a long bull market (the US) than in a long bear market (Japan after its 1989 peak)?

**Method.** Long-only: hold the index while its 50-day average is above its 200-day average, otherwise hold cash earning the local short rate. The signal uses the close and trades at the *next* close (no lookahead), at 5 bp per side. Test period: 29 Mar 1966 to 27 Nov 2026, the longest common history. Robustness checks: cost sensitivity, lookahead comparison, an 83-pair parameter grid, a train/test split at 2000, a rolling walk-forward (10-year train, 2-year test), a regime split by Kaufman efficiency ratio, 1,000 random-timing simulations, and the deflated Sharpe ratio.

## Results

| 1966–2026 | S&P 500 crossover | S&P 500 hold | Nikkei crossover | Nikkei hold |
|---|---:|---:|---:|---:|
| CAGR | 8.24% | 7.53% | 6.18% | 6.14% |
| Sharpe | 0.35 | 0.26 | 0.31 | 0.27 |
| Max drawdown | −34% | −57% | −36% | −82% |
| Time invested | 71% | 100% | 63% | 100% |

| By era (CAGR) | US crossover | US hold | Japan crossover | Japan hold |
|---|---:|---:|---:|---:|
| 1966–1989 | 8.8% | 6.0% | 10.8% | 14.4% |
| 1990–2012 | 7.4% | 6.2% | **−0.9%** | **−5.6%** |
| 2013–today | 8.5% | 12.3% | 10.4% | 13.0% |

## Findings

1. **A drawdown filter, not a return engine.** Over 60 years the crossover roughly matched buy-and-hold returns in both markets, while cutting the worst loss by 40% in the US and by more than half in Japan.
2. **Japan's lost decades show the mechanism.** From 1990 to 2012 the crossover did not make money (−0.9% a year), but it avoided most of an 82% collapse. Its worst drawdown was −36%.
3. **The cost is paid in bull markets.** The crossover beat buy-and-hold in 100% of six-month "trending down" blocks, but only in 30% (US) and 22% (Japan) of "trending up" blocks. It lagged both markets after 2013.
4. **Costs and lookahead.** The US edge survives up to 70 bp per side, but Japan's disappears at 8 bp. Lookahead bias barely affects 50/200, but it inflates a 10/50 rule by 2–3 percentage points a year.
5. **Overfitting.** Choosing the "best" windows in sample made out-of-sample results worse in both markets. Walk-forward re-optimisation had a Sharpe of 0.22 vs 0.36 for fixed 50/200 in the US. The 50/200 rule sits on a stable plateau in the US (93rd percentile of the grid) but is only average in Japan (48th).
6. **Skill or luck.** US timing beat 97% of random strategies with identical exposure (p = 0.03). Japan's did not (p = 0.12). Neither passes a deflated-Sharpe test at 95% (0.90 US, 0.91 Japan).
7. **Caveat.** Both indices exclude dividends, which flatters the strategy. On total-return ETFs, counting dividends lowers the crossover's edge by 0.3–0.5 pp a year, and in recent decades it trails buy-and-hold in both markets.

## Conclusion (draft)

Trend-following does behave differently in the two environments. In bull markets it costs return. In long bear markets it does not create gains, but it prevents catastrophe. The US evidence is modest but robust to costs, out-of-sample testing and random-timing tests. The Japanese evidence is too thin to separate from luck. The rule is best understood as insurance against long, deep declines, and it is worth most to an investor who cannot afford an 80% drawdown.

**Limitations.** Price-only indices, Yahoo Finance data quality, no taxes (every sale would trigger a capital gain), long/flat only, and selection bias: 50/200 is famous partly because it worked in the past.
