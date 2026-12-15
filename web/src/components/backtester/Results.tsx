"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Exhibit, { Key } from "@/components/Exhibit";
import TimeChart from "@/components/charts/TimeChart";
import { Bars } from "@/components/charts/Svg";
import { int, longDate, money, num, pct, pp } from "@/lib/format";
import { verdict } from "@/lib/verdict";
import { Reveal } from "@/components/ui/Controls";
import { API_URL } from "@/lib/api";
import { exportQuery, type Settings } from "@/lib/params";
import { GlassButton, GlassMenu, Panel } from "@/components/ui/Glass";
import type { BacktestResponse, Metrics } from "@/lib/types";

const EXEC_TEXT: Record<string, string> = {
  next_open: "Signal after the close; filled at the next day's open",
  next_close: "Signal after the close; filled at the next day's close",
  lookahead: "WRONG: signal and fill on the same close (lookahead)",
};

export default function Results({ r, ran }: { r: BacktestResponse; ran: Settings }) {
  const { meta, metrics, series } = r;
  const s = metrics.strategy;
  const b = metrics.buy_hold;
  const ccy = meta.currency;
  const cfg = meta.config;
  const v = verdict(s, b);
  const monthly = cfg.monthly > 0;
  const wrong = cfg.execution === "lookahead";
  const costText = `${cfg.commission_bps} bp commission + ${cfg.slippage_bps} bp slippage per side`;
  const dataText = `Yahoo Finance via yfinance${meta.dividends_included ? ", splits and dividends adjusted" : ", split-adjusted, price only (no dividends)"}${meta.data_source === "snapshot" || meta.data_source === "stale cache" ? `; served from a ${meta.data_source}` : ""}`;
  const source = (
    <>
      <b>Source:</b> {dataText}; author’s calculations. {EXEC_TEXT[cfg.execution]}; {costText}.
    </>
  );

  const priceFmt = (x: number) => (ccy === "JPY" ? Math.round(x).toLocaleString("en-US") : x >= 1000 ? Math.round(x).toLocaleString("en-US") : x.toFixed(x < 10 ? 2 : 0));
  const moneyFmt = (x: number) => money(x, ccy, true);
  const priceSeries = useMemo(
    () => [
      { label: "Adj. close", values: series.close, color: "#b0cac1", width: 1.1 },
      ...series.lines.map((l, i) => ({ label: l.label, values: l.values, color: LINE_COLORS[i], width: 1.6 })),
    ],
    [series]
  );
  const valueSeries = useMemo(() => {
    const out = [
      { label: "Strategy", values: series.value_strategy, color: "#6599ff", width: 2 },
      { label: "Buy & hold", values: series.value_buy_hold, color: "#b0cac1", width: 1.5 },
    ];
    if (monthly) out.push({ label: "Cash put in", values: series.invested, color: "#83afa0", width: 1.2, dash: [5, 4] } as (typeof out)[number]);
    return out;
  }, [series, monthly]);
  const ddSeries = useMemo(
    () => [
      { label: "Strategy", values: series.drawdown_strategy, color: "#6599ff", width: 1.6, fill: "rgba(101, 153, 255,0.18)" },
      { label: "Buy & hold", values: series.drawdown_buy_hold, color: "#b0cac1", width: 1.2 },
    ],
    [series]
  );
  const longRange = series.dates.length > 1500;

  const bias = Object.fromEntries(r.bias_check.map((x) => [x.mode, x]));
  const honest = bias["next_open"];
  const look = bias["lookahead"];

  return (
    <>
      {wrong && (
        <div className="notice wrong" role="alert" style={{ marginTop: 20 }}>
          <Warn />
          <div>
            <strong>You are looking at a wrong backtest.</strong> Same-day execution lets the strategy act on a closing price it could not have known in time. It reports {pct(look?.cagr)} a year here; with an honest next-open fill the same rule makes {pct(honest?.cagr)}. Use it only to see how big the bias is.
          </div>
        </div>
      )}

      <TodayPanel r={r} ran={ran} />

      <section className="bt-top" aria-label="Summary and price chart">
        <Reveal className="summary-wrap">
        <Panel className="summary panel">
          <div className={`verdict tone-${v.tone}`}>{v.label}</div>
          <h2>
            {meta.ticker}: {meta.rule.label}
          </h2>
          <p className="hint" style={{ marginTop: 4 }}>
            {longDate(meta.start)} – {longDate(meta.end)} · {ccy}
            {meta.currency !== meta.local_currency ? " (converted from JPY)" : ""}
          </p>
          <p className="summary-sentence">{v.sentence}</p>
          <table className="data summary-table">
            <thead>
              <tr>
                <th scope="col"></th>
                <th scope="col" style={{ color: "#6599ff" }}>Strategy</th>
                <th scope="col">Buy &amp; hold</th>
              </tr>
            </thead>
            <tbody>
              <Row label="CAGR" hint="Average growth per year" a={s.cagr} b={b.cagr} f={(x) => pct(x)} higher />
              <Row label="Sharpe ratio" hint="Reward per unit of risk" a={s.sharpe} b={b.sharpe} f={(x) => num(x)} higher />
              <Row label="Max drawdown" hint="Worst fall from a high" a={s.max_drawdown} b={b.max_drawdown} f={(x) => pct(x, 0)} higher />
              <Row label="Volatility" hint="How bumpy the ride was" a={s.volatility} b={b.volatility} f={(x) => pct(x)} higher={false} />
              <Row label={monthly ? "Final value" : `Growth of ${money(cfg.capital, ccy)}`} hint="What the money became" a={s.final_value} b={b.final_value} f={(x) => money(x, ccy, true)} higher />
              {monthly && <Row label="Money-weighted (IRR)" hint="Yearly return on cash you put in" a={s.irr} b={b.irr} f={(x) => pct(x)} higher />}
              <tr>
                <Label label="Time in market" hint="Share of days invested" />
                <td>{pct(s.time_in_market, 0)}</td>
                <td className="worse">100%</td>
              </tr>
              <tr>
                <Label label="Trades · costs paid" hint="Buys + sells, and fees" />
                <td>
                  {s.trades} · {money(s.costs_paid, ccy, true)}
                </td>
                <td className="worse">1 · {money(b.costs_paid, ccy, true)}</td>
              </tr>
            </tbody>
          </table>
          <p className="glossary-link">
            <Link href="/methodology#glossary">What do these terms mean? Plain-English guide →</Link>
          </p>
          <dl className="margin-notes">
            <div>
              <dt>Rule</dt>
              <dd>{meta.rule.describe}</dd>
            </div>
            <div>
              <dt>Execution</dt>
              <dd className={wrong ? "neg" : ""}>{EXEC_TEXT[cfg.execution]}.</dd>
            </div>
            <div>
              <dt>Costs</dt>
              <dd>
                {costText}; drag of {pp(s.cost_drag_cagr, 2)} a year.
              </dd>
            </div>
            <div>
              <dt>Cash</dt>
              <dd>{cfg.risk_free ? (meta.currency === "USD" ? "Earns the 3-month T-bill rate when out of the market." : "Earns the Bank of Japan short rate when out of the market.") : "Earns nothing when out of the market."}</dd>
            </div>
          </dl>
        </Panel>
        </Reveal>

        <Exhibit
          n={1}
          title={
            <>
              {meta.ticker}{series.lines.length ? ` with its ${series.lines.map((l) => l.label).join(" and ")}` : ""}: invested {pct(s.time_in_market, 0)} of the time across {s.trades} trade{s.trades === 1 ? "" : "s"}
            </>
          }
          legend={
            <>
              <Key color="#b0cac1" label="Adjusted close" />
              {series.lines.map((l, i) => (
                <Key key={l.label} color={LINE_COLORS[i]} label={l.label} />
              ))}
              <Key color="rgba(101, 153, 255,0.35)" label="In the market" kind="band" />
              <Key color="" label="Buy" kind="buy" />
              <Key color="" label="Sell" kind="sell" />
            </>
          }
          source={
            <>
              {source} Log scale. Drag to zoom, double-click to reset.
            </>
          }
        >
          <TimeChart
            dates={series.dates}
            series={priceSeries}
            log
            height={380}
            yFormat={priceFmt}
            markers={r.markers}
            bands={series.position}
            ariaLabel={`Price of ${meta.ticker} with ${meta.rule.name} lines and trade markers`}
          />
        </Exhibit>
      </section>

      <section className="exhibit-grid" aria-label="Performance exhibits">
        <Exhibit
          n={2}
          title={
            monthly ? (
              <>Account value with {money(cfg.monthly, ccy)} a month: {money(s.final_value, ccy, true)} vs {money(b.final_value, ccy, true)}</>
            ) : (
              <>
                Growth of {money(cfg.capital, ccy)}: {money(s.final_value, ccy, true)} with the strategy, {money(b.final_value, ccy, true)} holding
              </>
            )
          }
          legend={
            <>
              <Key color="#6599ff" label="Strategy" />
              <Key color="#b0cac1" label="Buy & hold" />
              {monthly && <Key color="#83afa0" label="Cash put in" dash />}
            </>
          }
          source={<>Same cash flows for both. Log scale. {costText}.</>}
        >
          <TimeChart dates={series.dates} series={valueSeries} log={longRange || !monthly} height={240} yFormat={moneyFmt} ariaLabel="Account value over time" />
        </Exhibit>

        <Exhibit
          n={3}
          title={
            <>
              Worst drawdown {pct(s.max_drawdown, 0)} for the strategy vs {pct(b.max_drawdown, 0)} for buy-and-hold
            </>
          }
          legend={
            <>
              <Key color="#6599ff" label="Strategy" />
              <Key color="#b0cac1" label="Buy & hold" />
            </>
          }
          source={<>Decline from the previous peak of the time-weighted return index. Longest time under water: {int(s.max_drawdown_days)} days vs {int(b.max_drawdown_days)}.</>}
        >
          <TimeChart dates={series.dates} series={ddSeries} height={240} yFormat={(x) => `${Math.round(x * 100)}%`} tipFormat={(x) => pct(x, 1)} ariaLabel="Drawdowns over time" />
        </Exhibit>

        <Exhibit
          n={4}
          title={
            <>
              A lookahead bug would report {pct(look?.cagr)} a year; honest next-open execution earns {pct(honest?.cagr)}
            </>
          }
          source={<>Same data, windows and costs; only the execution timing changes. Lump sum. The red bar is impossible to trade.</>}
        >
          <Bars
            ariaLabel="CAGR under each execution assumption"
            format={(x) => pct(x)}
            items={[
              { label: "Same-day close", note: "WRONG · lookahead", value: look?.cagr ?? 0, color: "#ff5c5c" },
              { label: "Next open (default)", value: honest?.cagr ?? 0, color: "#6599ff", strong: true },
              { label: "Next close", value: bias["next_close"]?.cagr ?? 0, color: "#66dcb5" },
              { label: "Buy & hold", value: b.cagr, color: "#b0cac1" },
            ]}
          />
          <p className="hint" style={{ marginTop: 12 }}>
            Inflation from lookahead: <b style={{ color: "#ff6961" }}>{pp((look?.cagr ?? 0) - (honest?.cagr ?? 0), 2)}</b> per year, Sharpe {num(honest?.sharpe)} → {num(look?.sharpe)}.
          </p>
        </Exhibit>
      </section>

      {meta.warnings.length > 0 && <DataNotes warnings={meta.warnings} />}

      <FullStats r={r} />
    </>
  );
}

const LINE_COLORS = ["#ff9900", "#63e6e2"];

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path d="M7 2v7M4 6.5 7 9.5l3-3M2.5 12h9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Where the rule stands at the latest close, plus CSV downloads. */
function TodayPanel({ r, ran }: { r: BacktestResponse; ran: Settings }) {
  const t = r.today;
  const ccy = r.meta.currency;
  const ind = t.indicator;
  const indText = ind && ind.value !== null ? (ind.kind === "pct" ? `${ind.value >= 0 ? "+" : ""}${pct(ind.value, 1)}` : num(ind.value, 1)) : null;
  const pastEnd = t.as_of > r.meta.end;
  const dl = (kind: "daily" | "trades" | "compare") => `${API_URL}/api/export?${exportQuery(ran, kind)}`;
  return (
    <Panel className={`today panel ${t.in_market ? "is-in" : "is-out"}`} role="region" aria-labelledby="today-h">
      <div className="today-main">
        <p className="mono-label" id="today-h">
          Signal at the latest close · {longDate(t.as_of)}
        </p>
        <p className="today-state">
          <span className="today-dot" aria-hidden />
          {r.meta.ticker} is {t.in_market ? "invested" : "in cash"}
          {t.days !== null && t.since && (
            <span className="today-since">
              {" "}
              for {int(t.days)} trading day{t.days === 1 ? "" : "s"}
            </span>
          )}
        </p>
        <p className="today-action">{t.action}</p>
        <dl className="today-facts">
          {t.price !== null && (
            <div>
              <dt>Close</dt>
              <dd>{money(t.price, ccy === "USD" && r.meta.local_currency === "JPY" ? "JPY" : ccy)}</dd>
            </div>
          )}
          {ind && indText && (
            <div>
              <dt>{ind.label}</dt>
              <dd>{indText}</dd>
            </div>
          )}
          {t.lines.map((l) =>
            l.value === null ? null : (
              <div key={l.label}>
                <dt>{l.label}</dt>
                <dd>{Math.round(l.value * 100) / 100}</dd>
              </div>
            )
          )}
        </dl>
        <p className="hint" style={{ marginTop: 8 }}>
          {pastEnd ? `Uses all data up to ${longDate(t.as_of)}, past the end date you chose. ` : ""}A rule’s state, not a recommendation. Data is end of day and can lag a day.
        </p>
      </div>
      <div className="today-export">
        <p className="mono-label">Export</p>
        <GlassMenu
          label={
            <>
              Download CSV <DownloadIcon />
            </>
          }
          size="md"
          items={[
            { label: "Every day of this backtest", href: dl("daily"), download: true },
            { label: "Trade list", href: dl("trades"), download: true },
            "separator",
            { label: "All 6 strategies compared", href: dl("compare"), download: true },
          ]}
        />
      </div>
    </Panel>
  );
}

function Label({ label, hint }: { label: string; hint?: string }) {
  return (
    <th scope="row">
      {label}
      {hint && <span className="row-hint">{hint}</span>}
    </th>
  );
}

function Row({ label, hint, a, b, f, higher }: { label: string; hint?: string; a: number | null; b: number | null; f: (x: number) => string; higher: boolean }) {
  const better = a !== null && b !== null ? (higher ? a > b : a < b) : null;
  return (
    <tr>
      <Label label={label} hint={hint} />
      <td className={better === true ? "better" : better === false ? "worse" : ""}>{a === null ? "—" : f(a)}</td>
      <td className={better === false ? "better" : better === true ? "worse" : ""}>{b === null ? "—" : f(b)}</td>
    </tr>
  );
}

function DataNotes({ warnings }: { warnings: string[] }) {
  return (
    <details className="notice" style={{ marginTop: 28, display: "block" }}>
      <summary style={{ cursor: "pointer", color: "#ffffff", fontWeight: 600 }}>Data notes for this run ({warnings.length})</summary>
      <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </details>
  );
}

const ROWS: { key: keyof Metrics; label: string; f: (x: number, ccy: string) => string; higher?: boolean; group?: string }[] = [
  { key: "cumulative_return", label: "Cumulative return (time-weighted)", f: (x) => pct(x, 0), higher: true, group: "Return" },
  { key: "cagr", label: "CAGR", f: (x) => pct(x, 2), higher: true },
  { key: "irr", label: "Money-weighted return (IRR)", f: (x) => pct(x, 2), higher: true },
  { key: "final_value", label: "Final value", f: (x, c) => money(x, c), higher: true },
  { key: "total_contributed", label: "Total cash put in", f: (x, c) => money(x, c) },
  { key: "volatility", label: "Annualised volatility", f: (x) => pct(x, 1), higher: false, group: "Risk" },
  { key: "sharpe", label: "Sharpe ratio (excess over cash)", f: (x) => num(x), higher: true },
  { key: "sortino", label: "Sortino ratio", f: (x) => num(x), higher: true },
  { key: "max_drawdown", label: "Max drawdown", f: (x) => pct(x, 1), higher: true },
  { key: "max_drawdown_days", label: "Longest drawdown (calendar days)", f: (x) => int(x), higher: false },
  { key: "calmar", label: "Calmar ratio (CAGR / max DD)", f: (x) => num(x), higher: true },
  { key: "time_in_market", label: "Time in market", f: (x) => pct(x, 0), group: "Trading" },
  { key: "trades", label: "Number of trades (round trips)", f: (x) => int(x) },
  { key: "win_rate", label: "Win rate (closed trades)", f: (x) => pct(x, 0) },
  { key: "avg_holding_days", label: "Average holding period (trading days)", f: (x) => int(x) },
  { key: "turnover", label: "Turnover (× average equity per year)", f: (x) => num(x, 2) },
  { key: "costs_paid", label: "Total costs paid", f: (x, c) => money(x, c), group: "Costs" },
  { key: "cost_drag_pct_of_invested", label: "Costs as % of cash put in", f: (x) => pct(x, 2) },
  { key: "cost_drag_cagr", label: "Cost drag on CAGR", f: (x) => pp(x, 2) },
];

function FullStats({ r }: { r: BacktestResponse }) {
  const [showTrades, setShowTrades] = useState(false);
  const s = r.metrics.strategy;
  const b = r.metrics.buy_hold;
  const ccy = r.meta.currency;
  const monthly = r.meta.config.monthly > 0;
  const trades = [...r.trades].reverse();
  return (
    <section className="stats-grid" aria-label="Detailed statistics">
      <Panel>
        <h2 className="section-h">Full statistics</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col" style={{ color: "#6599ff" }}>Strategy</th>
                <th scope="col">Buy &amp; hold</th>
                <th scope="col">Difference</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.filter((row) => (row.key === "irr" || row.key === "total_contributed" ? monthly : true)).flatMap((row) => {
                const a = s[row.key] as number | null;
                const c = b[row.key] as number | null;
                const better = row.higher === undefined || a === null || c === null ? null : row.higher ? a > c : a < c;
                const diff = a !== null && c !== null && typeof a === "number" && row.key !== "trades" ? a - c : null;
                const out = [];
                if (row.group)
                  out.push(
                    <tr className="group" key={`g-${row.group}`}>
                      <th colSpan={4}>{row.group}</th>
                    </tr>
                  );
                out.push(
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    <td className={better === true ? "better" : better === false ? "worse" : ""}>{a === null ? "—" : row.f(a, ccy)}</td>
                    <td className={better === false ? "better" : better === true ? "worse" : ""}>{c === null ? "—" : row.f(c, ccy)}</td>
                    <td className="worse">{diff === null || ["cumulative_return", "final_value", "total_contributed", "costs_paid", "max_drawdown_days", "avg_holding_days", "time_in_market", "win_rate"].includes(row.key) ? "" : row.key.includes("sharpe") || row.key === "sortino" || row.key === "calmar" || row.key === "turnover" ? (diff > 0 ? "+" : "") + num(diff) : pp(diff, 2)}</td>
                  </tr>
                );
                return out;
              })}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ marginTop: 8 }}>
          Return-based ratios use time-weighted daily returns, so monthly deposits do not distort them. {monthly ? "IRR measures what your actual deposits earned." : ""}
        </p>
      </Panel>

      <Panel>
        <h2 className="section-h">Calendar-year returns</h2>
        <div className="table-wrap" style={{ maxHeight: 520, overflowY: "auto" }}>
          <table className="data">
            <thead style={{ position: "sticky", top: 0, background: "#0b271e" }}>
              <tr>
                <th scope="col">Year</th>
                <th scope="col" style={{ color: "#6599ff" }}>Strategy</th>
                <th scope="col">Buy &amp; hold</th>
                <th scope="col">Difference</th>
              </tr>
            </thead>
            <tbody>
              {[...r.calendar].reverse().map((y) => {
                const d = y.strategy !== null && y.buy_hold !== null ? y.strategy - y.buy_hold : null;
                return (
                  <tr key={y.year}>
                    <th scope="row">{y.year}</th>
                    <td className={y.strategy !== null && y.strategy < 0 ? "neg" : ""}>{pct(y.strategy)}</td>
                    <td className={y.buy_hold !== null && y.buy_hold < 0 ? "neg" : ""}>{pct(y.buy_hold)}</td>
                    <td className={d !== null && d > 0 ? "pos" : "worse"}>{pp(d)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel style={{ gridColumn: "1 / -1" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
          <h2 className="section-h">Trade log</h2>
          <span className="hint">
            {r.trades.length} trades · win rate {pct(s.win_rate, 0)} · average hold {int(s.avg_holding_days)} trading days
          </span>
          <GlassButton size="sm" className="ml-auto" aria-expanded={showTrades} onClick={() => setShowTrades(!showTrades)}>
            {showTrades ? "Hide trades" : "Show all trades"}
          </GlassButton>
        </div>
        {showTrades && (
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Entry</th>
                  <th scope="col">Entry price</th>
                  <th scope="col">Exit</th>
                  <th scope="col">Exit price</th>
                  <th scope="col">Days held</th>
                  <th scope="col">Return after costs</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => (
                  <tr key={t.entry_date}>
                    <th scope="row">{t.entry_date}</th>
                    <td>{t.entry_price.toFixed(2)}</td>
                    <td>{t.exit_date ?? "still open"}</td>
                    <td>{t.exit_price?.toFixed(2) ?? "—"}</td>
                    <td>{int(t.days)}</td>
                    <td className={t.return > 0 ? "pos" : "neg"}>{pct(t.return, 1, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint" style={{ marginTop: 6 }}>Prices are adjusted closes/opens in {ccy}, so older prices sit below what was quoted at the time.</p>
          </div>
        )}
      </Panel>
    </section>
  );
}

function Warn() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path d="M9 2 17 16H1L9 2Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 7v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="9" cy="13.4" r="1" fill="currentColor" />
    </svg>
  );
}
