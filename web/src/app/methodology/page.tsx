import type { Metadata } from "next";
import { Panel } from "@/components/ui/Glass";
import Link from "next/link";
import { PRESETS } from "@/lib/params";
import Glossary from "./Glossary";

export const metadata: Metadata = {
  title: "Methodology",
  description: "Every assumption behind the MA Crossover Backtester: execution timing, costs, data adjustments, risk-free rates, metrics, regime definition, research tests and known limitations.",
};

const TOC = [
  ["glossary", "In plain English"],
  ["strategy", "Strategy"],
  ["timing", "Execution timing"],
  ["costs", "Transaction costs"],
  ["data", "Data and adjustments"],
  ["cash", "Cash and risk-free rate"],
  ["contributions", "Contributions"],
  ["metrics", "Metrics"],
  ["research", "Research tests"],
  ["regimes", "Regime definition"],
  ["testing", "Correctness tests"],
  ["limitations", "Limitations"],
];

export default function Methodology() {
  return (
    <article className="method">
      <header className="read-head">
        <span className="kicker">Methodology</span>
        <h1>Every assumption, and what it leaves out</h1>
        <p className="dek">A backtest is only as honest as its assumptions. This page starts with every term explained in plain English, then lists every choice the engine makes, why it was made, and what it cannot tell you.</p>
      </header>
      <div className="read-layout">
        <Panel className="toc">
        <nav aria-label="On this page">
          {TOC.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        </Panel>
        <div className="prose">
          <Glossary />

          <h2 id="strategy">Strategies</h2>
          <p>
            Every strategy is long-only: on each day it is either fully invested or fully in cash. There is no shorting, no leverage and no partial positions. The signal for a day uses closing prices up to and including that day only, then trades at the next open (see below). The backtest starts on the first day the signal can exist, and buy-and-hold starts on that same day, so both always cover the same period.
          </p>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Strategy</th>
                <th scope="col">Invested when</th>
                <th scope="col">Default</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>SMA crossover</td>
                <td>The short simple moving average of the close is above the long one.</td>
                <td>50 / 200 days</td>
              </tr>
              <tr>
                <td>EMA crossover</td>
                <td>The same, with exponential averages (span N), which weight recent prices more and react sooner.</td>
                <td>50 / 200 days</td>
              </tr>
              <tr>
                <td>Price above average</td>
                <td>The close is above its own simple moving average. The 200-day rule, close to Faber’s 10-month rule.</td>
                <td>200 days</td>
              </tr>
              <tr>
                <td>Momentum</td>
                <td>The close is above the close N trading days earlier (time-series momentum).</td>
                <td>252 days (1 year)</td>
              </tr>
              <tr>
                <td>Breakout</td>
                <td>Buys when the close beats the highest close of the previous N days; holds until the close falls below the lowest close of the previous M days. A Donchian channel on closes.</td>
                <td>55-day entry, 20-day exit</td>
              </tr>
              <tr>
                <td>RSI dip buying</td>
                <td>Buys when Wilder’s RSI drops below the buy level; holds until it rises above the sell level. The only mean-reversion rule: it bets that falls bounce back.</td>
                <td>14 days, 30 / 70</td>
              </tr>
            </tbody>
          </table>
          <p>
            Breakout and RSI use closing prices only, because daily highs and lows are unreliable in the older index data. The Research page studies only the 50/200 SMA crossover; the other rules are there to compare against it, not tuned results. Trying many rules on the same data raises the odds that one looks good by luck, which is why each backtest repeats the robustness checks and the deflated Sharpe ratio.
          </p>

          <h2 id="today">Signal today and exports</h2>
          <p>
            The backtester shows where the chosen rule stands at the latest close in the data, even if you picked an earlier end date. Prices are end of day from Yahoo Finance and can lag a day. It describes the rule’s state; it is not a recommendation.
          </p>
          <p>
            The Download menu has a PDF report of the backtest on screen: the summary, charts, every statistic, yearly returns, the latest 30 trades and a link that runs it again. Three CSV downloads come at full daily resolution (the charts thin long histories): every day of the backtest with price, indicator lines, signal, position, both account values and drawdowns; the trade list; and all six rules at their default settings, plus yours, run on the same dates, costs and cash flows next to buy-and-hold. In that comparison every rule starts after the longest warm-up of any of them, so the rows are directly comparable.
          </p>

          <h2 id="timing">Execution timing</h2>
          <p>The signal is only known after the close, because it uses that day’s closing price. So it is traded the following session:</p>
          <ul>
            <li>
              <strong>Next open (default).</strong> The order fills at the next day’s opening price. The overnight move from close to open is earned with the <em>old</em> position, and the move from open to close with the <em>new</em> one.
            </li>
            <li>
              <strong>Next close.</strong> The order fills at the next day’s close, a full day after the signal. This is useful when opening prices are unreliable, and the Research page uses it because the Nikkei has no usable opens before 1988.
            </li>
            <li>
              <strong>Same close (WRONG).</strong> Signal and fill on the same close. This is impossible in practice, because the close is only known once trading has stopped. It is offered only to show how much this common bug inflates results.
            </li>
          </ul>
          <p>When a day’s open is missing, zero, or identical to its close (common in old index data), the fill falls back to that day’s close. That is the more conservative choice.</p>

          <h2 id="costs">Transaction costs</h2>
          <p>
            Commission and slippage are separate inputs in basis points (1 bp = 0.01%) <em>per side</em>. Every buy and every sell multiplies the account by (1 − cost). The initial buy-and-hold purchase pays the same cost, so both arms are charged for getting into the market. The presets are deliberately round numbers for liquid index ETFs:
          </p>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Preset</th>
                <th scope="col">Commission</th>
                <th scope="col">Slippage</th>
                <th scope="col" style={{ textAlign: "left" }}>Reasoning</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(PRESETS).map(([id, p]) => (
                <tr key={id}>
                  <th scope="row">{p.label}</th>
                  <td>{p.commission} bp</td>
                  <td>{p.slippage} bp</td>
                  <td style={{ textAlign: "left" }}>{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            “Total cost drag” is reported two ways: total costs paid in currency (and as a share of cash put in), and as the gap in CAGR between the strategy with costs and the identical strategy with zero costs. Single stocks, small caps and wide-spread ETFs cost more than these presets. Use <em>Custom</em> to test them. The cost-sensitivity chart shows exactly where the strategy stops beating buy-and-hold.
          </p>

          <h2 id="data">Data and adjustments</h2>
          <p>
            Prices come from Yahoo Finance through the open-source <code>yfinance</code> library. The API downloads each ticker’s full daily history once and caches it on disk for 12 hours. If Yahoo is unreachable it uses an older cached copy, and for the core tickers it uses a bundled snapshot.
          </p>
          <ul>
            <li>
              <strong>Splits.</strong> Yahoo prices are split-adjusted. The engine also checks for jumps that match a split ratio (2:1, 1:10 and so on) and back-adjusts any that slipped through. One-day unit glitches, such as a price quoted at 1/100 for a single day, are removed.
            </li>
            <li>
              <strong>Dividends.</strong> The adjusted close is rebuilt from Yahoo’s dividend history using the standard back-adjustment: each ex-dividend date scales earlier prices by (1 − dividend / previous close). Returns therefore assume dividends are reinvested at the close. Single payments above 10% of the price are treated as data errors and ignored. Opening prices are scaled by the same factor as their close.
            </li>
            <li>
              <strong>Indices.</strong> ^GSPC and ^N225 are <em>price</em> indices and include no dividends. The Research page measures how much this flatters the strategy by comparing them with total-return ETFs.
            </li>
            <li>
              <strong>Missing data and holidays.</strong> Only real trading days are used. Holidays are simply absent and are never filled forward. Rows with missing or non-positive prices are dropped, and gaps longer than 10 calendar days are flagged in the data notes.
            </li>
            <li>
              <strong>Tickers.</strong> US tickers and Tokyo tickers ending in <code>.T</code> (plus ^N225 and ^GSPC) are supported. Unknown tickers return a clear error, as do tickers with fewer than 60 trading days after the long SMA has formed.
            </li>
          </ul>

          <h2 id="cash">Cash and the risk-free rate</h2>
          <p>
            When the strategy is out of the market its cash earns a daily rate, compounded over calendar days so weekends and holidays are counted. For the US this is the 3-month Treasury bill (FRED <code>DTB3</code>). For Japan it is the overnight call rate (FRED <code>IRSTCI01JPM156N</code>, extended back to 1966 with the Bank of Japan discount rate). That rate was near zero from about 1995 to 2023. The same rate is used as the risk-free rate in the Sharpe and Sortino ratios. You can turn it off to make cash earn nothing.
          </p>
          <p>
            <strong>USD view for Japanese tickers.</strong> Signals still come from the yen price, because that is what a Tokyo trader would watch. Daily returns are converted at the USD/JPY rate (FRED <code>DEXJPUS</code>), unhedged, and cash earns the US T-bill rate.
          </p>

          <h2 id="contributions">Contributions</h2>
          <p>
            In lump-sum mode both arms start with the same capital. In monthly mode the same amount is deposited into both arms after the close on the first trading day of each month. Buy-and-hold invests it immediately. The strategy invests it only if it is currently long, and otherwise holds it as cash. Each deposit that gets invested pays the buy-side cost. Because deposits distort simple return figures, all return-based ratios use <em>time-weighted</em> returns, and the money-weighted return (IRR, solved from the actual dated cash flows) is shown alongside.
          </p>

          <h2 id="metrics">Metrics</h2>
          <ul>
            <li><strong>CAGR</strong>: compound annual growth of the time-weighted index over the actual calendar years.</li>
            <li><strong>Volatility</strong>: standard deviation of daily returns × √(trading days per year), using the observed number of trading days per year for that market.</li>
            <li><strong>Sharpe</strong>: mean daily excess return over cash ÷ its standard deviation, annualised. <strong>Sortino</strong> uses only the downside deviation.</li>
            <li><strong>Max drawdown</strong>: the largest fall from a previous peak. Its <strong>duration</strong> is the calendar days from that peak until it was regained, or until the end of the data if it never was.</li>
            <li><strong>Calmar</strong>: CAGR ÷ |max drawdown|.</li>
            <li><strong>Win rate</strong>: share of closed round trips with a positive return after costs. <strong>Average holding period</strong> is in trading days.</li>
            <li><strong>Turnover</strong>: value traded per year ÷ average equity.</li>
          </ul>

          <h2 id="research">Research tests</h2>
          <ul>
            <li><strong>Lookahead impact</strong>: the same rule run with same-close (0-day delay) and next-open or next-close (1-day delay) fills.</li>
            <li><strong>Cost sensitivity</strong>: CAGR and Sharpe from 0 to 50 bp per side. The breakeven is found by bisection, where the strategy’s CAGR equals buy-and-hold’s.</li>
            <li><strong>Parameter sweep</strong>: Sharpe for every pair of short windows (5–100) and long windows (50–300) where short &lt; long. 50/200’s percentile and its neighbours’ average show whether it sits on a plateau or a spike.</li>
            <li><strong>Train/test</strong>: choose the best pair on data before 2000, then measure it after 2000 against 50/200. The rank correlation between the in-sample and out-of-sample grids shows how much the ranking persists.</li>
            <li><strong>Walk-forward</strong>: train on 10 years, pick the best pair, trade it for the next 2 years, then roll forward. Positions carry across folds, so there is no artificial re-entry.</li>
            <li><strong>Monte Carlo random entry</strong>: keep the strategy’s exact long and cash spells (same number of trades, same time in market) and shuffle their order. The p-value is the share of shuffles whose Sharpe is at least as high.</li>
            <li><strong>Deflated Sharpe ratio</strong> (Bailey &amp; López de Prado, 2014): the probability that the true Sharpe exceeds the best you would expect from that many unskilled trials, adjusted for skew and fat tails. This is the multiple-testing correction for the parameter sweep.</li>
          </ul>

          <h2 id="regimes">Regime definition</h2>
          <p>
            Each history is cut into consecutive 126-trading-day blocks (about six months). Each block gets Kaufman’s <strong>efficiency ratio</strong>: |net change| ÷ sum of |daily changes|. A straight line scores 1 and pure noise scores close to 0. Blocks above 0.15 are <em>trending</em>, and only about 18% of random-walk blocks clear that bar. The direction is the sign of the block’s net move.
          </p>
          <p>
            <strong>Why not ADX?</strong> ADX is built from daily highs and lows, and for the 1960s–80s index data those are missing or just copies of the close. The efficiency ratio needs only closes, so it can be applied consistently over the full 60 years. It is also simple to explain and has no smoothing lag.
          </p>

          <h2 id="testing">Correctness tests</h2>
          <p>
            The engine has 94 pytest tests (92% line coverage) and the API has 7 more. They include: cost arithmetic for every trade type; signal timing for each execution mode; metrics checked against closed-form cases; identical cash flows for both arms in monthly mode; a <strong>no-lookahead test</strong> that rewrites every price after a date and checks that no earlier signal or position changes, plus a crash scenario that would catch the bug if it were introduced; and a <strong>12-day backtest worked out by hand</strong> (in <code>engine/tests/fixtures/HAND_CALCULATION.md</code>) and kept as a fixture, which the engine must match to four decimal places.
          </p>

          <h2 id="limitations">Known limitations</h2>
          <ul>
            <li><strong>Survivorship bias.</strong> Any single ticker you test exists today, which is why you thought of it. Companies that failed are not in the data, and indices drop losers over time.</li>
            <li><strong>Data quality.</strong> Yahoo Finance is free and unofficial. It has gaps, unadjusted splits and occasional bad prints. The engine repairs what it can detect and lists every repair in the data notes, but cannot catch every error.</li>
            <li><strong>Price indices.</strong> ^GSPC and ^N225 exclude dividends, which understates buy-and-hold by roughly 1–3% a year (the dividend yield).</li>
            <li><strong>No taxes.</strong> Every sale in a taxable account would crystallise a capital gain. That cost falls much more heavily on the crossover than on buy-and-hold.</li>
            <li><strong>No shorting, leverage, or intraday stops.</strong> The rule is long or flat, all in or all out.</li>
            <li><strong>Fills.</strong> Fills happen at the open or close price plus slippage. Real opening auctions and gaps can be worse, especially for single stocks.</li>
            <li><strong>One rule, two markets.</strong> 50/200 is a famous rule partly <em>because</em> it worked in the past. Its fame is itself a kind of selection bias that no test on the same data can fully remove.</li>
          </ul>
          <p style={{ marginTop: "2em" }}>
            <Link href="/research">See the findings →</Link> · <Link href="/disclaimer">Disclaimer</Link>
          </p>
        </div>
      </div>
    </article>
  );
}
