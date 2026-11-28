# Hand-validated backtest (fixture `hand_fixture.csv`)

Settings: SMA 2 / SMA 3, cost 10 bp per side (c = 0.001), starting capital 10,000,
risk-free rate 0, lump sum. Days are numbered d0 to d11.

## 1. Moving averages and signal (computed at each close)

| day | open | close | SMA2 | SMA3 | SMA2 > SMA3 → s |
|----:|-----:|------:|-----:|-----:|:----------------|
| d0 | 10.2 | 10 | – | – | 0 |
| d1 | 9.6 | 9 | 9.5 | – | 0 |
| d2 | 8.4 | 8 | 8.5 | 9.000 | 0 |
| d3 | 8.6 | 9 | 8.5 | 8.667 | 0 |
| d4 | 9.4 | 10 | 9.5 | 9.000 | **1** (cross above) |
| d5 | 10.4 | 11 | 10.5 | 10.000 | 1 |
| d6 | 11.2 | 12 | 11.5 | 11.000 | 1 |
| d7 | 12.1 | 11 | 11.5 | 11.333 | 1 |
| d8 | 10.8 | 10 | 10.5 | 11.000 | **0** (cross below) |
| d9 | 9.8 | 9 | 9.5 | 10.000 | 0 |
| d10 | 9.3 | 10 | 9.5 | 9.667 | 0 |
| d11 | 10.6 | 11 | 10.5 | 10.000 | **1** (cross above) |

The SMA3 first exists on d2, so the account opens in cash at the d2 close.

## 2. Next-day open (default)

* Cross above after the d4 close → **buy at the d5 open, 10.4**.
* Cross below after the d8 close → **sell at the d9 open, 9.8**.
* Cross above after the d11 close → no later day to trade on.

Final value = 10,000 × 0.999 (buy cost) × 9.8 / 10.4 × 0.999 (sell cost) = **9,404.2402**

Costs paid = 10,000 × 0.001 + (9,990 × 9.8/10.4) × 0.001 = 10 + 9.41365… = **19.4137**

## 3. Next-day close

* Buy at the d5 close (11); sell at the d9 close (9).
* Final = 10,000 × 0.999² × 9 / 11 = **8,165.4627**

## 4. Lookahead (WRONG: signal applied to the same day's return)

Equivalent to buying at the close *before* the signal day:

* Buy at the d3 close (9) and sell at the d7 close (11): × 0.999² × 11/9
* Buy at the d10 close (10) and hold the d11 move: × 0.999 × 11/10
* Final = 10,000 × 0.999³ × (11/9) × (11/10) = **13,404.1514**

The lookahead version turns an 18% loss (next close) into a 34% gain on the same
prices. This is exactly the bias the research page measures at scale.

## 5. Buy and hold

Buy at the d2 close (8) with one cost, hold to the d11 close (11):
10,000 × 0.999 × 11/8 = **13,736.25**
