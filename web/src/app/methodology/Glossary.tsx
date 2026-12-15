import { Panel } from "@/components/ui/Glass";
/** Plain-English definitions of every term the site uses, grouped by where you meet them. */

type Term = { term: string; plain: string; eg?: string };

const GROUPS: { title: string; terms: Term[] }[] = [
  {
    title: "The basics",
    terms: [
      { term: "Backtest", plain: "Pretending to follow a rule in the past, using real old prices, to see how it would have done. It tells you what happened, not what will happen." },
      { term: "Ticker", plain: "The short code for something you can buy on a stock exchange.", eg: "AAPL is Apple in New York. 7203.T is Toyota in Tokyo (the .T means Tokyo)." },
      { term: "Stock, ETF, index", plain: "A stock is a slice of one company. An ETF is a basket of many stocks you can buy in one go. An index is a scoreboard that tracks a group of stocks, like the S&P 500 (500 big US companies) or the Nikkei 225 (225 big Japanese companies)." },
      { term: "Moving average (SMA)", plain: "The average price over the last N days, recalculated every day. It smooths out the daily wiggles so you can see the direction.", eg: "The 200-day average is the average closing price of the last 200 trading days." },
      { term: "Crossover", plain: "When the short average (e.g. 50-day) moves above or below the long one (e.g. 200-day). Above means prices have been rising lately: the rule buys. Below means they have been falling: the rule sells and sits in cash." },
      { term: "Buy & hold", plain: "The simplest possible plan: buy on day one and never sell. Every result on this site is compared against it, because a strategy is only worth the effort if it beats doing nothing." },
      { term: "Long / in cash", plain: "Long means you own the stock. In cash means you sold and are holding money instead. This strategy is always one or the other." },
    ],
  },
  {
    title: "Settings",
    terms: [
      { term: "Execution timing", plain: "When the trade actually happens after the rule says buy or sell. The signal is only known after the market closes, so the earliest real trade is the next morning (next open) or the next afternoon (next close)." },
      { term: "Same close (wrong)", plain: "Trading at the same closing price you used to decide. That is impossible in real life, because you only know the closing price once trading has stopped. It is on the site only to show how much this mistake flatters results." },
      { term: "Basis point (bp)", plain: "One hundredth of one percent. 100 bp = 1%.", eg: "A 5 bp cost on a $10,000 trade is $5." },
      { term: "Commission", plain: "The fee your broker charges for each trade." },
      { term: "Slippage", plain: "The hidden cost of trading: you usually buy a little above and sell a little below the quoted price, because of the gap between buyers and sellers." },
      { term: "Adjusted close", plain: "The closing price corrected for stock splits and dividends, so the history is comparable from start to end and dividends count as part of the return." },
      { term: "Risk-free rate", plain: "What cash earns when it sits safely, such as in short-term US government bills (T-bills). When the strategy is out of the market, its cash can earn this." },
      { term: "Lump sum vs monthly", plain: "Lump sum puts all the money in on day one. Monthly adds the same amount every month, like a savings plan. Both the strategy and buy & hold get exactly the same deposits." },
    ],
  },
  {
    title: "The results",
    terms: [
      { term: "CAGR", plain: "Compound annual growth rate: the average growth per year, if the money had grown smoothly. The single best number for 'how much did it make?'", eg: "10% CAGR for 7 years roughly doubles your money." },
      { term: "Volatility", plain: "How bumpy the ride was: how much the value jumps around from day to day, scaled to a year. Lower is calmer." },
      { term: "Sharpe ratio", plain: "Reward per unit of bumpiness. It takes the return above what cash would have earned and divides it by the volatility. Higher is better. Around 0.5 is typical for stock markets; above 1 is very good." },
      { term: "Sortino ratio", plain: "Like Sharpe, but it only counts the bad bumps (falls), not the good ones." },
      { term: "Max drawdown", plain: "The worst fall from a high point to a later low, before it recovered. It shows the most painful moment you would have lived through.", eg: "−50% means at one point half the money was gone." },
      { term: "Drawdown duration", plain: "How long it took to climb back to the old high after that worst fall." },
      { term: "Calmar ratio", plain: "Yearly growth divided by the worst fall. Higher means more growth for the pain." },
      { term: "Time in market", plain: "The share of days the strategy owned the stock. The rest of the time it held cash." },
      { term: "Trades, win rate, holding period", plain: "How many buys and sells it made, the share of round trips (buy then sell) that made money after costs, and how long it usually held on." },
      { term: "Turnover", plain: "How much was bought and sold each year compared with the size of the account. High turnover means high costs." },
      { term: "Cost drag", plain: "How much the trading fees cut the yearly return, compared with the same strategy with zero fees." },
      { term: "IRR (money-weighted return)", plain: "In monthly mode, the yearly return on the money you actually put in, taking into account when each deposit arrived. Time-weighted return (used for CAGR) ignores deposits and measures the strategy itself." },
      { term: "The verdict badge", plain: "A one-line summary at the top of the results. 'Beat buy & hold' means more growth and a better Sharpe ratio. 'Did worse than buy & hold' means less of both. 'Safer ride, but less money' means less growth, but a better Sharpe ratio and a noticeably smaller worst fall. 'More money, but a rougher ride' means more growth with a worse Sharpe ratio." },
    ],
  },
  {
    title: "The research tests",
    terms: [
      { term: "Lookahead bias", plain: "Cheating by accident: letting the backtest use information it could not have had at the time. The site measures it by comparing 'same close' with 'next open'." },
      { term: "Parameter sweep (heatmap)", plain: "Trying lots of window pairs (10/50, 20/100, 50/200 and so on) and colouring each by how well it did. If 50/200 sits in a big area of similar colour, it is robust. If it is a lone bright spot, it was probably luck." },
      { term: "Overfitting", plain: "Tuning a rule so closely to past data that it fits the noise, not a real pattern. It looks great in the past and disappoints in the future." },
      { term: "Train / test (in-sample, out-of-sample)", plain: "Pick the best settings using only older data (train), then check them on newer data the picker never saw (test). It is the honest way to see whether the 'best' settings keep working." },
      { term: "Walk-forward", plain: "Train/test repeated over and over: learn on 10 years, trade the next 2, slide forward, repeat. It mimics how someone would really have used the rule in real time." },
      { term: "Regime", plain: "The market's mood over a stretch of time. Trending means prices moved steadily one way. Choppy means they went up and down without getting anywhere. Trend-following rules tend to do well in trends and badly in chop." },
      { term: "Efficiency ratio", plain: "How straight the price path was over a period: net move divided by total distance travelled. 1 is a straight line, close to 0 is aimless zig-zagging. Used here to label periods trending or choppy." },
      { term: "Monte Carlo (random entry)", plain: "Run thousands of fake strategies that spend the same time in the market but at random moments. If the real strategy does no better than most of them, its timing has no real skill." },
      { term: "p-value", plain: "The share of those random strategies that did at least as well as the real one. Small (under 0.05) suggests skill. Large suggests luck." },
      { term: "Deflated Sharpe", plain: "A Sharpe ratio corrected for having tried many settings. If you test 1,000 rules, one will look great by chance; this asks whether the best one is better than that." },
    ],
  },
  {
    title: "Things that can fool you",
    terms: [
      { term: "Survivorship bias", plain: "You only think of testing companies that still exist and did well. The ones that went bust are not in the data, so results look better than reality." },
      { term: "Data snooping", plain: "Looking at the same data so many times, with so many variations, that you eventually find something that worked purely by chance." },
      { term: "Taxes", plain: "Not modelled. Every sale can trigger tax on gains, which hurts an in-and-out strategy far more than buy & hold." },
    ],
  },
];

export default function Glossary() {
  return (
    <>
      <h2 id="glossary" style={{ marginTop: 0 }}>In plain English</h2>
      <p>New to investing? Every term on this site, explained simply. The rest of the page gives the precise definitions.</p>
      {GROUPS.map((g) => (
        <section key={g.title} className="glossary-group">
          <h3>{g.title}</h3>
          <Panel className="glossary-card">
          <dl className="glossary">
            {g.terms.map((t) => (
              <div key={t.term} id={`term-${t.term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`}>
                <dt>{t.term}</dt>
                <dd>
                  {t.plain}
                  {t.eg && <span className="glossary-eg">{t.eg}</span>}
                </dd>
              </div>
            ))}
          </dl>
          </Panel>
        </section>
      ))}
    </>
  );
}
