import type { Metadata } from "next";

export const metadata: Metadata = { title: "Disclaimer" };

export default function Disclaimer() {
  return (
    <article>
      <header className="read-head">
        <span className="kicker">Disclaimer</span>
        <h1>An educational tool, not investment advice</h1>
      </header>
      <div className="prose">
        <p>
          The MA Crossover Backtester is a student research project built to study how a simple trend-following rule behaves under realistic assumptions. Nothing on this site is investment, financial, tax or legal advice. Nothing here is a recommendation to buy or sell any security, or a solicitation to do so.
        </p>
        <p>
          <strong>Backtests are hypothetical.</strong> The results are simulated with historical data and simplified assumptions about prices, costs and execution. No real money was traded. Simulated results have well-known limits: they are produced with hindsight, they leave out taxes and many real-world frictions, and they can look better than anything an investor actually achieved.
        </p>
        <p>
          <strong>Past performance does not predict future results.</strong> A strategy that worked over one period may not work over the next, and every investment can lose money.
        </p>
        <p>
          <strong>Data.</strong> Market data comes from free third-party sources (Yahoo Finance via yfinance, and FRED) and may contain errors, gaps or delays. It is provided as is, with no warranty of accuracy or completeness.
        </p>
        <p>
          The author is not a licensed financial adviser. Talk to a qualified professional before making investment decisions. By using this site you accept that you do so at your own risk.
        </p>
      </div>
    </article>
  );
}
