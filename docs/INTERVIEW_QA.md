# Interview questions: MA Crossover Backtester

These answers use the project's actual results (S&P 500 and Nikkei 225, 1966–2026, next-close execution, 5 bp per side, unless stated otherwise). Learn the reasoning, not the wording, and put them in your own voice.

---

## The project

**1. Give me the 30-second version.**
I built a public backtester for a 50/200-day moving-average crossover on US and Japanese markets, then used it to ask whether trend-following behaves differently in a long bull market and a long bear market. Over 60 years it roughly matched buy-and-hold in both markets, but cut the worst drawdown from −57% to −34% in the US and from −82% to −36% in Japan. Most of the work went into making the result trustworthy: no lookahead, realistic costs, out-of-sample tests, and a random-timing test to separate skill from luck.

**2. What was the most interesting result?**
Japan from 1990 to 2012. The Nikkei lost 5.6% a year and fell 82% from its peak. The crossover still lost 0.9% a year, so it didn't make money, but its worst drawdown was only 36%. That shows the mechanism clearly. Trend-following doesn't predict anything; it just stops you riding a long decline all the way down. The flip side is that from 2013 on it lagged buy-and-hold in both markets, because it kept selling near the bottom of sharp corrections and buying back higher.

**3. So does the strategy work?**
It depends on what "work" means. It doesn't reliably beat buy-and-hold on return: after dividends it trails in recent decades in both markets. What it does is cut deep drawdowns, so it improved the Sharpe ratio in both markets (0.26 → 0.35 US, 0.27 → 0.31 Japan). I'd describe it as insurance against long bear markets that you pay for in bull markets.

## Lookahead bias

**4. What is lookahead bias and how did you prevent it?**
It means using information in a backtest that you couldn't have had at the time of the trade. The classic version is computing a signal from today's close and also trading at today's close. In code that's a missing `.shift(1)`. My engine splits each day into an overnight leg (previous close to open) and an intraday leg (open to close). A signal from day *t*'s close can only change the position from day *t+1*'s open, or from *t+1*'s close in the next-close mode.

**5. How do you know there's no lookahead?**
I have a test for it. It takes a price series, rewrites every price after some date, and checks that no signal or position before that date changes. To make sure the test can actually fail, I added a case where the price crashes 60% two days after a buy signal: a lookahead version would dodge the crash, and the test catches it. I also check the engine against a 12-day backtest I worked out by hand.

**6. How big was the bias in practice?**
It depends on how often the rule trades. For 50/200, which trades about once every two years, it's small: −0.09 pp a year in the US and +0.32 pp in Japan. For a 10/50 crossover it adds +2.1 pp a year in the US and +3.0 pp in Japan. That's enough to make a rule that loses to buy-and-hold look like it beats it. The faster the rule, the more lookahead matters.

## Transaction costs

**7. How did you model costs?**
Commission and slippage are separate inputs in basis points per side, applied on every buy and sell, including the initial buy-and-hold purchase. The presets are 2 bp for US retail (zero commission plus spread), 5 bp for Japan retail (SBI and Rakuten went to zero commission in 2023, but TSE spreads are wider), and 5 bp for institutional (1 bp commission plus 4 bp of impact). I report cost drag both in currency and as the CAGR difference against the same strategy with zero costs.

**8. How sensitive are the results to costs?**
I swept costs from 0 to 50 bp per side and solved for the breakeven. In the US the crossover keeps its edge up to about 70 bp per side, far above any realistic cost, because 32 round trips in 60 years is very little turnover. In Japan the edge vanishes at 8 bp, roughly a retail spread. So the US result is robust to costs and the Japanese one isn't.

**9. What costs did you leave out?**
Taxes are the big one. Every sale in a taxable account realises a gain, and that hurts the crossover much more than buy-and-hold, which defers tax indefinitely. Other omissions: the bid-ask spread on cash, market impact for large size, and gaps through the open being worse than my fill assumption.

## Sharpe ratio and metrics

**10. How did you calculate Sharpe, and why does it matter here?**
It's the mean daily return in excess of the risk-free rate, divided by its standard deviation, annualised by √(trading days per year). The risk-free rate is the T-bill rate in the US and the call rate in Japan. It matters here because the strategy holds cash 29–37% of the time, so its volatility is much lower. Sharpe is the fair comparison when one strategy is less risky. On CAGR alone the US crossover looks only slightly better (8.24% vs 7.53%), but its Sharpe is a third higher.

**11. What are the weaknesses of Sharpe for this strategy?**
It assumes returns are roughly normal, and these aren't: the daily returns have heavy fat tails (kurtosis around 50 in the US data). It also treats upside and downside volatility the same. That's why I also report Sortino, max drawdown and Calmar. The deflated Sharpe ratio adjusts for skew and kurtosis as well as for the number of trials.

**12. Why both time-weighted and money-weighted returns?**
With monthly contributions, the money-weighted return (IRR) depends on when the money arrived, which isn't the strategy's fault. Time-weighted return strips that out, so I use it for all the ratios. IRR shows what an actual saver experienced. Both arms receive identical deposits, so the comparison is fair either way.

## Overfitting and walk-forward

**13. How do you know 50/200 isn't just a lucky choice?**
I ran three checks. First, a heatmap of 83 short/long pairs: in the US, 50/200 is at the 93rd percentile and its neighbours score about the same (0.34 vs 0.35), so it's a plateau rather than a spike. In Japan it's only at the median. Second, a train/test split at 2000. Third, a rolling walk-forward. Neither of the last two showed that optimising the windows helps.

**14. Walk me through the train/test result.**
I picked the best pair using only 1966–1999 data and ran it on 2000–2026. In the US the in-sample winner was 5/300, with an out-of-sample Sharpe of 0.38 versus 0.42 for plain 50/200. In Japan the winner was 10/125, with 0.34 versus 0.37. The rank correlation between in-sample and out-of-sample Sharpe across the grid was 0.56 in the US and 0.25 in Japan, so the rankings are only loosely persistent.

**15. And the walk-forward?**
I trained on 10 years, chose the best pair, traded it for the next 2 years, then rolled forward 26 times, carrying the position across folds. Re-optimising had a Sharpe of 0.22 against 0.36 for fixed 50/200 in the US, and 0.31 against 0.34 in Japan. Re-optimising chased noise. That's a useful result in itself: a fixed, simple rule beat an "adaptive" one.

**16. What's the difference between train/test and walk-forward?**
A single split tests one decision at one point in time, so it can be lucky. Walk-forward repeats the decision many times through history, which is closer to how someone would actually run the strategy, and gives a more honest out-of-sample record. Its weakness is that the choice of window lengths (10 and 2 years) is itself a parameter.

## Data snooping and luck

**17. You tested 83 combinations. Isn't that data mining?**
Yes, and that's why I didn't report the best one as my result. I used the deflated Sharpe ratio (Bailey and López de Prado), which asks how likely it is that the true Sharpe beats the best you'd expect by chance from 83 tries, adjusted for fat tails. It comes out at 0.90 for the US and 0.91 for Japan, both below the 0.95 threshold. Even the most famous setting doesn't clear a strict multiple-testing bar.

**18. Explain your Monte Carlo test.**
Some of the Sharpe improvement comes simply from being in cash 29% of the time, so I wanted to test the *timing*. I kept the strategy's exact holding periods (32 spells in the US) and shuffled their order in time 1,000 times, which preserves exposure and trade count. Only 3.2% of the random versions matched the real Sharpe in the US, so the timing adds something. In Japan 11.8% did, which isn't significant.

**19. Is there selection bias you can't remove?**
Yes. 50/200 is famous partly because it worked historically, so testing it on the same history is circular to some degree. Picking two very well-known indices is a choice too. The honest fix is fresh data, such as other markets or future years, which is one of my next steps.

## US vs Japan

**20. Why compare the US and Japan?**
They're a natural experiment: the same rule, two very different long-run paths. The US mostly went up for 60 years, while Japan had a bubble and then 23 years of decline. If trend-following is really a crash filter, the difference should show up clearly, and it does: the edge is concentrated in the falling periods.

**21. Why did you use next-close execution for the study when the app defaults to next-open?**
Yahoo's Nikkei data has no real opening prices before 1988: the open just equals the close. To treat both markets the same over the full window, I used the next close. The app defaults to the next open because that's more realistic for ETFs today, and it falls back to the close whenever an open is missing.

**22. How did you handle currency?**
Results are in local currency by default, because the question is about the market's behaviour. There's also a USD view: signals still come from the yen price, but returns are converted at the daily USD/JPY rate, unhedged, and cash earns the US T-bill. From 1971 in dollars the Nikkei crossover returned 7.97% a year against 7.81% for holding, with a −37% drawdown against −77%.

**23. What about the risk-free rate in Japan?**
I used the overnight call rate from FRED, extended before 1985 with the Bank of Japan discount rate. It was near zero from about 1995 to 2023, so Japanese cash earned almost nothing during the period when the strategy was most often in cash. US cash earned the 3-month T-bill rate.

## Data and engineering

**24. What data problems did you run into?**
Quite a few. The Nikkei 225 ETF (1321.T) had a single day quoted at 1/100 of the real price, which showed up as a fake −99% drawdown. The TOPIX ETF (1306.T) had an unadjusted 1:10 split in 2015, and Yahoo's adjusted close for some Japanese ETFs was corrupt, even negative. I wrote a cleaner that detects split-ratio jumps and back-adjusts them, drops one-day glitches, rebuilds the dividend adjustment from the raw dividend history, and lists every repair in the data notes on screen.

**25. How are splits and dividends handled?**
Prices are split-adjusted, and the engine checks for missed splits. Dividends are back-adjusted: each ex-date scales earlier prices by (1 − dividend / previous close), which is equivalent to reinvesting at the close. The two long indices are price-only, so I measured that bias separately on total-return ETFs. It's worth 0.3–0.5 pp a year to the crossover.

**26. Why is the engine separate from the API?**
So the research is reproducible without a server. The engine is a pure Python package with typed functions and 94 tests (92% coverage), and doesn't know about HTTP. The FastAPI layer only parses inputs, caches data and serialises results. That made it easy to test the maths on its own, and the same code produces both the website and the research study.

**27. How did you keep costs at zero?**
Free tiers: Vercel for the Next.js frontend and Render for the API. The 60-year study is pre-computed into a static JSON file, so the Research page needs no server. The API caches downloads on disk for 12 hours and falls back to a bundled snapshot if Yahoo is down. The free API sleeps when idle, so the site pings it on page load and shows a timed "waking up" message.

## Extensions

**28. What would you do next?**
- Test out of sample on new markets, such as Europe after 2000.
- Replace all-in/all-out with volatility-targeted position sizes.
- Add after-tax results for a taxable account.
- Try a faster exit than entry, because most of the lag cost comes from getting back in late.

**29. If you managed money, would you use this?**
Not as a return strategy. As a risk overlay, possibly, for an investor who would otherwise panic-sell in an 80% drawdown. The evidence supports "it limits catastrophic losses" much more strongly than "it beats the market", and the 2013–2026 results show how expensive that insurance can be in a strong bull market.
