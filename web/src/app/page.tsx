import Link from "next/link";
import { Arrow } from "@/components/Masthead";
import HeroChart from "@/components/landing/HeroChart";
import InView from "@/components/landing/InView";
import { MonteCarloChart, SweepHeatmap } from "@/components/research/Charts";
import { num, pct } from "@/lib/format";
import data from "../../public/data/research.json";

const US = data.markets.US;
const JP = data.markets.JP;
const years = Math.round(US.metrics.strategy.years);

const STEPS = [
  { n: "01", title: "Select a market", body: "Search any US stock or ETF, any Tokyo-listed stock, or an index such as the S&P 500 or Nikkei 225 by name or ticker.", vis: "market" },
  { n: "02", title: "Generate trading signals", body: "The engine computes the 50-day and 200-day moving averages and marks every day the short one crosses the long one.", vis: "signal" },
  { n: "03", title: "Run the historical backtest", body: "It trades those signals at the next day’s price, pays commission and slippage on every trade, and earns interest on cash.", vis: "run" },
  { n: "04", title: "Analyse the results", body: "Compare growth, risk, drawdowns, trades and costs against simply buying and holding, then stress-test the result.", vis: "analyse" },
] as const;

const FEATURES = [
  { k: "Lookahead check", d: "Run the same rule with an impossible same-day fill to see how much a common coding mistake inflates results.", href: "/research#lookahead" },
  { k: "Transaction costs", d: "Commission and slippage on every trade, presets for US, Japan and institutional, and the cost level where the edge disappears.", href: "/research#costs" },
  { k: "Parameter sweep", d: "Every short/long pair on one heatmap, so you can see whether 50/200 sits on a plateau or a lucky spike.", href: "/research#overfitting" },
  { k: "Train/test and walk-forward", d: "Pick the best settings on old data, then trade them on data the picker never saw, rolling forward through time.", href: "/research#overfitting" },
  { k: "Market regimes", d: "Split history into trending and choppy periods with Kaufman’s efficiency ratio, and see where the rule earns its keep.", href: "/research#regimes" },
  { k: "Monte Carlo", d: "Thousands of random strategies with the same time in the market. Is the timing skill, or luck?", href: "/research#luck" },
  { k: "US vs Japan", d: "The same rule on the S&P 500 and the Nikkei 225, including Japan’s lost decades after 1990.", href: "/research#lost-decades" },
];

export default function Home() {
  return (
    <div className="landing">
      {/* ---------- hero ---------- */}
      <section className="hero">
        <div className="hero-bg" aria-hidden>
          <div className="arrows" />
          <div className="horizon" />
        </div>
        <div className="hero-copy">
          <span className="tag rise" style={{ animationDelay: "0ms" }}>Quantitative research · US &amp; Japan</span>
          <h1 className="hero-title rise" style={{ animationDelay: "80ms" }}>
            Test Trading <span className="serif">Strategies.</span>
            <br />
            Understand <span className="serif">Market</span> Behaviour.
          </h1>
          <p className="hero-sub rise" style={{ animationDelay: "160ms" }}>
            A quantitative research platform for exploring moving-average crossover strategies, analysing historical market performance, and evaluating systematic trading signals across different market conditions.
          </p>
          <div className="hero-ctas rise" style={{ animationDelay: "240ms" }}>
            <Link href="/backtester" className="btn btn-light">
              Explore the backtester <Arrow />
            </Link>
            <Link href="/methodology" className="btn btn-dark">
              Understand the methodology
            </Link>
          </div>
        </div>
        <div className="hero-stage rise" style={{ animationDelay: "360ms" }}>
          <HeroChart />
        </div>
      </section>

      {/* ---------- statement ---------- */}
      <section className="statement">
        <InView>
          <p className="statement-text">
            Two averages. One rule.
            <br />
            <span className="dim">{years} years of market history,</span> tested <span className="serif">honestly.</span>
          </p>
        </InView>
        <div className="beacon" aria-hidden>
          <div className="tile">
            <svg width="34" height="34" viewBox="0 0 22 22">
              <path d="M2 17 C6 15, 8 6, 12 8 S17 12, 20 4" fill="none" stroke="#e8f0ff" strokeWidth="2" strokeLinecap="round" />
              <path d="M2 14 C7 13, 10 11, 13 10 S18 8, 20 8" fill="none" stroke="#ffb347" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="beam" />
        </div>
      </section>

      {/* ---------- A: what is it ---------- */}
      <section className="lsec grid-sec" id="what">
        <div className="cell cell-text">
          <span className="tag">What it is</span>
          <InView>
            <h2 className="lh2">
              A time machine for one <span className="serif">famous</span> trading rule.
            </h2>
          </InView>
          <InView delay={0.08} className="lprose">
            <p>
              The MA Crossover Backtester lets you test a moving-average crossover strategy against real historical prices, and see how its signals would have performed.
            </p>
            <p>
              A <b>moving average</b> is the average closing price over the last N days. The tool tracks two: a <b>50-day</b> average that reacts quickly, and a <b>200-day</b> average that moves slowly.
            </p>
            <ul className="rule-list">
              <li>
                <span className="rule-dot buy" />
                <span>
                  When the 50-day crosses <b>above</b> the 200-day, prices have been rising: a <b className="pos">bullish crossover</b>. The strategy buys.
                </span>
              </li>
              <li>
                <span className="rule-dot sell" />
                <span>
                  When it crosses <b>below</b>, prices have been falling: a <b className="neg">bearish crossover</b>. The strategy sells and holds cash.
                </span>
              </li>
            </ul>
            <p>Every result is compared against the simplest alternative, buying on day one and never selling, so you can see whether the rule was worth the effort.</p>
          </InView>
        </div>
        <div className="cell cell-vis">
          <InView><CrossDiagram /></InView>
        </div>
      </section>

      {/* ---------- B: how it works ---------- */}
      <section className="lsec" id="how">
        <div className="lsec-head">
          <span className="tag">How it works</span>
          <InView>
            <h2 className="lh2">
              From ticker to verdict in <span className="serif">four steps.</span>
            </h2>
          </InView>
        </div>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <InView as="li" key={s.n} className="step" delay={i * 0.08}>
              <div className="step-vis" aria-hidden>
                <StepVisual kind={s.vis} />
              </div>
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </InView>
          ))}
        </ol>
      </section>

      {/* ---------- C: research ---------- */}
      <section className="lsec" id="research">
        <div className="lsec-head">
          <span className="tag">Research and analysis</span>
          <InView>
            <h2 className="lh2">
              Not just a backtest. <span className="serif">A stress test.</span>
            </h2>
          </InView>
          <InView delay={0.06}>
            <p className="lsec-dek">
              A single backtest can flatter any rule. These tests ask whether the result survives costs, other settings, unseen data and random chance. Figures below are from the study on the Research page, {data.window.start.slice(0, 4)}–{data.window.end.slice(0, 4)}.
            </p>
          </InView>
        </div>

        <InView className="kpi-strip">
          <div>
            <span className="mono-label">S&amp;P 500 worst fall</span>
            <b>{pct(US.metrics.strategy.max_drawdown, 0)}</b>
            <span>crossover, vs {pct(US.metrics.buy_hold.max_drawdown, 0)} buy &amp; hold</span>
          </div>
          <div>
            <span className="mono-label">Nikkei 225 worst fall</span>
            <b>{pct(JP.metrics.strategy.max_drawdown, 0)}</b>
            <span>crossover, vs {pct(JP.metrics.buy_hold.max_drawdown, 0)} buy &amp; hold</span>
          </div>
          <div>
            <span className="mono-label">Window pairs tested</span>
            <b>{US.sweep.stability.n_trials}</b>
            <span>per market, in the parameter sweep</span>
          </div>
          <div>
            <span className="mono-label">Random strategies</span>
            <b>{US.monte_carlo.n_sims.toLocaleString("en-US")}</b>
            <span>per market, in the Monte Carlo test</span>
          </div>
        </InView>

        <div className="feature-charts">
          <InView className="fchart">
            <div className="fchart-head">
              <span className="mono-label">Parameter sweep · S&amp;P 500</span>
              <h3>50/200 sits on a broad plateau, not a lucky spike</h3>
            </div>
            <SweepHeatmap shorts={US.sweep.shorts} longs={US.sweep.longs} values={US.sweep.sharpe} best={[US.sweep.stability.best.short, US.sweep.stability.best.long]} />
            <p className="fchart-foot">Sharpe ratio for every short/long window pair. Brighter is better.</p>
          </InView>
          <InView className="fchart" delay={0.08}>
            <div className="fchart-head">
              <span className="mono-label">Monte Carlo · S&amp;P 500</span>
              <h3>Real timing beats {pct(1 - US.monte_carlo.p_value_sharpe, 0)} of random timings</h3>
            </div>
            <MonteCarloChart counts={US.monte_carlo.sharpe_hist.counts} edges={US.monte_carlo.sharpe_hist.edges} actual={US.monte_carlo.actual.sharpe} />
            <p className="fchart-foot">Sharpe ratios of random strategies with the same time in market. p = {num(US.monte_carlo.p_value_sharpe, 3)}.</p>
          </InView>
        </div>

        <ul className="features">
          {FEATURES.map((f, i) => (
            <InView as="li" key={f.k} delay={(i % 4) * 0.05}>
              <Link href={f.href} className="feature">
                <span className="feature-k">{f.k}</span>
                <span className="feature-d">{f.d}</span>
                <span className="feature-go" aria-hidden>
                  <Arrow />
                </span>
              </Link>
            </InView>
          ))}
        </ul>
      </section>

      {/* ---------- D: methodology ---------- */}
      <section className="lsec grid-sec" id="method">
        <div className="cell cell-text">
          <span className="tag">Methodology</span>
          <InView>
            <h2 className="lh2">
              Transparent about what it <span className="serif">can</span> and <span className="serif">can’t</span> tell you.
            </h2>
          </InView>
          <InView delay={0.06} className="lprose">
            <p>A backtest is only as honest as its assumptions. Every one is written down, explained, and tested.</p>
            <Link href="/methodology" className="btn btn-dark" style={{ marginTop: 22 }}>
              Read the full methodology <Arrow />
            </Link>
          </InView>
        </div>
        <div className="cell">
          <div className="method-cols">
            <InView className="method-col">
              <span className="mono-label pos">Accounted for</span>
              <ul>
                <li><b>Moving averages</b> are simple averages of the split- and dividend-adjusted close.</li>
                <li><b>Signals</b> form after the close; trades fill at the next open (or next close), never the same bar.</li>
                <li><b>Data</b> comes from Yahoo Finance, cached, with gaps and bad prints repaired and logged.</li>
                <li><b>Costs</b>: commission and slippage in basis points on every buy and sell.</li>
                <li><b>Cash</b> earns the T-bill rate (US) or the Bank of Japan rate while out of the market.</li>
                <li><b>Correctness</b>: 94 engine tests, including a no-lookahead test and a hand-worked backtest.</li>
              </ul>
            </InView>
            <InView className="method-col" delay={0.08}>
              <span className="mono-label neg">Not accounted for</span>
              <ul>
                <li><b>Taxes</b>, which fall hardest on a strategy that trades.</li>
                <li><b>Survivorship bias</b>: the stocks you think to test are the ones that survived.</li>
                <li><b>Shorting, leverage</b> or intraday stops. It is long or cash, all in or all out.</li>
                <li><b>Real fills</b> in gaps and opening auctions, which can be worse than modelled.</li>
                <li><b>Data errors</b> the free source has and the engine cannot detect.</li>
              </ul>
            </InView>
          </div>
          <p className="method-warn">Historical performance does not guarantee future results. This is an educational tool, not investment advice.</p>
        </div>
      </section>

      {/* ---------- E: CTA ---------- */}
      <section className="cta">
        <div className="cta-glow" aria-hidden />
        <InView className="cta-inner">
          <div className="tile tile-sm" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 22 22">
              <path d="M2 17 C6 15, 8 6, 12 8 S17 12, 20 4" fill="none" stroke="#e8f0ff" strokeWidth="2" strokeLinecap="round" />
              <path d="M2 14 C7 13, 10 11, 13 10 S18 8, 20 8" fill="none" stroke="#ffb347" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="cta-title">
            Put your strategy <span className="serif">to the test.</span>
          </h2>
          <p>Explore historical market data, test moving-average crossover strategies, and investigate how systematic trading signals behave under different conditions.</p>
          <Link href="/backtester" className="btn btn-light btn-lg">
            Launch backtester <Arrow />
          </Link>
        </InView>
      </section>
    </div>
  );
}

/** A schematic of the two crossovers, drawn on scroll. */
function CrossDiagram() {
  return (
    <figure className="cross-diagram" aria-label="Diagram: the short average rising through the long average is a bullish crossover; falling through it is a bearish crossover.">
      <svg viewBox="0 0 520 340" aria-hidden>
        {[68, 136, 204, 272].map((y) => (
          <line key={y} x1="0" x2="520" y1={y} y2={y} className="hc-grid" />
        ))}
        <path className="cd-line cd-long" pathLength={1} d="M10,230 C120,200 200,150 270,140 S430,170 510,215" />
        <path className="cd-line cd-short" pathLength={1} d="M10,290 C70,280 120,240 160,180 S230,60 300,80 S380,220 430,250 S490,250 510,240" />
        <g className="cd-mark" style={{ animationDelay: "1.1s" }}>
          <circle cx="172" cy="166" r="22" className="hc-halo buy" />
          <circle cx="172" cy="166" r="5" className="hc-dot buy" />
          <text x="160" y="214" className="cd-label buy" textAnchor="end">BULLISH CROSSOVER</text>
          <text x="160" y="234" className="cd-sub" textAnchor="end">rises above → buy</text>
        </g>
        <g className="cd-mark" style={{ animationDelay: "1.8s" }}>
          <circle cx="376" cy="161" r="22" className="hc-halo sell" />
          <circle cx="376" cy="161" r="5" className="hc-dot sell" />
          <text x="512" y="96" className="cd-label sell" textAnchor="end">BEARISH CROSSOVER</text>
          <text x="512" y="116" className="cd-sub" textAnchor="end">falls below → sell</text>
        </g>
      </svg>
      <figcaption>
        <span><i style={{ background: "var(--sma-short)" }} />50-day average</span>
        <span><i style={{ background: "var(--sma-long)" }} />200-day average</span>
        <span className="dim">Schematic</span>
      </figcaption>
    </figure>
  );
}

function StepVisual({ kind }: { kind: "market" | "signal" | "run" | "analyse" }) {
  if (kind === "market")
    return (
      <div className="sv-market">
        <div className="sv-search">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          toyota<span className="caret" />
        </div>
        <div className="sv-rows">
          <span><b>7203.T</b> Toyota Motor <em className="jp">JP</em></span>
          <span><b>TM</b> Toyota Motor <em>US</em></span>
          <span><b>SPY</b> S&amp;P 500 ETF <em>US</em></span>
        </div>
      </div>
    );
  if (kind === "signal")
    return (
      <svg viewBox="0 0 240 120" className="sv-svg">
        <path className="cd-line cd-long" pathLength={1} d="M6,82 C60,76 120,62 234,48" />
        <path className="cd-line cd-short" pathLength={1} d="M6,104 C50,100 80,84 110,66 S180,22 234,18" />
        <g className="cd-mark" style={{ animationDelay: "1s" }}>
          <circle cx="104" cy="69" r="12" className="hc-halo buy" />
          <circle cx="104" cy="69" r="3.5" className="hc-dot buy" />
        </g>
      </svg>
    );
  if (kind === "run")
    return (
      <svg viewBox="0 0 240 120" className="sv-svg">
        <rect x="58" y="0" width="70" height="120" className="hc-span" />
        <rect x="168" y="0" width="72" height="120" className="hc-span" />
        <path className="cd-line sv-hold" pathLength={1} d="M6,96 L30,88 L52,92 L70,70 L96,76 L120,54 L140,74 L160,90 L180,66 L210,50 L234,40" />
        <path className="cd-line sv-strat" pathLength={1} d="M6,96 L30,92 L58,92 L70,76 L96,80 L120,60 L128,60 L168,60 L180,48 L210,34 L234,24" />
      </svg>
    );
  return (
    <div className="sv-metrics">
      {["Growth per year", "Sharpe ratio", "Worst fall", "Costs paid"].map((k, i) => (
        <div key={k}>
          <span>{k}</span>
          <i style={{ ["--w" as string]: `${[72, 58, 40, 24][i]}%`, animationDelay: `${0.3 + i * 0.12}s` }} />
        </div>
      ))}
    </div>
  );
}
