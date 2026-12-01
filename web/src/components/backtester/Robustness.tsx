"use client";

import Exhibit, { Key } from "@/components/Exhibit";
import { Heatmap, Histogram, XYLines } from "@/components/charts/Svg";
import { num, pct } from "@/lib/format";
import type { BacktestResponse, RobustnessResponse } from "@/lib/types";

export default function Robustness({ r, state, error, base }: { r: RobustnessResponse | null; state: "idle" | "loading" | "error"; error: string; base: BacktestResponse }) {
  const cfg = base.meta.config;
  return (
    <section aria-labelledby="rob-h" style={{ marginTop: 48 }}>
      <div className="section-head">
        <h2 id="rob-h">Is this result robust, or lucky?</h2>
        <p className="hint" style={{ maxWidth: "70ch" }}>
          Three checks on {base.meta.ticker} with honest execution: how much trading cost the strategy can absorb, whether {cfg.short}/{cfg.long} sits in a stable region of nearby settings, and whether random timing with the same exposure does just as well.
        </p>
      </div>
      {state === "loading" && !r && (
        <div className="exhibit-grid" aria-hidden>
          <div className="skeleton" style={{ height: 300 }} />
          <div className="skeleton" style={{ height: 300 }} />
          <div className="skeleton" style={{ height: 300 }} />
        </div>
      )}
      {state === "error" && (
        <div className="notice" role="status">
          <div>
            <strong>Robustness studies unavailable.</strong> {error}
          </div>
        </div>
      )}
      {r && <Body r={r} cfg={cfg} />}
    </section>
  );
}

function Body({ r, cfg }: { r: RobustnessResponse; cfg: BacktestResponse["meta"]["config"] }) {
  const be = r.costs.breakeven_bps_cagr;
  const beNum = typeof be === "number" ? be : null;
  const perSide = cfg.commission_bps + cfg.slippage_bps;
  const beText =
    be === null
      ? "trails buy-and-hold even with zero costs"
      : be === "inf"
        ? "beats buy-and-hold at any cost level tested"
        : `stops beating buy-and-hold above ${num(beNum, 0)} bp per side`;
  const st = r.sweep.stability;
  const mc = r.monte_carlo;
  const shortIdx = r.sweep.shorts;
  const longIdx = r.sweep.longs;
  const window = `${r.meta.start} to ${r.meta.end}`;
  const stableWord = st.percentile >= 0.75 ? "in the top quarter" : st.percentile >= 0.5 ? "above the median" : st.percentile >= 0.25 ? "below the median" : "in the bottom quarter";
  return (
    <>
      <div className="exhibit-grid">
        <Exhibit
          n={5}
          title={<>On CAGR, the crossover {beText}</>}
          legend={
            <>
              <Key color="#6599ff" label="SMA strategy" />
              <Key color="#b0cac1" label="Buy & hold" dash />
            </>
          }
          source={
            <>
              Costs from 0 to 50 bp per side on every buy and sell. Your setting: {perSide} bp. {window}.
            </>
          }
        >
          <XYLines
            ariaLabel="CAGR against cost per side"
            x={r.costs.rows.map((x) => x.bps)}
            series={[
              { label: "Strategy", values: r.costs.rows.map((x) => x.strategy_cagr), color: "#6599ff" },
              { label: "Buy & hold", values: r.costs.rows.map((x) => x.bh_cagr), color: "#b0cac1", dash: true },
            ]}
            vline={beNum !== null ? { x: beNum, label: `breakeven ${num(beNum, 0)} bp` } : null}
            xFormat={(v) => `${v} bp`}
            yFormat={(v) => pct(v, 1)}
          />
        </Exhibit>

        <Exhibit
          n={6}
          title={
            <>
              Sharpe across {st.n_trials} window pairs: {cfg.short}/{cfg.long} ranks {stableWord} ({pct(st.percentile, 0)} percentile)
            </>
          }
          source={
            <>
              Neighbouring settings average {num(st.neighbour_mean)} vs {num(st.value)} for yours. Best in grid: {st.best.short}/{st.best.long} at {num(st.best.sharpe)}, but picking the best of {st.n_trials} tries is itself a source of luck.
            </>
          }
        >
          <Heatmap
            ariaLabel="Sharpe ratio by short and long window"
            rows={shortIdx}
            cols={longIdx}
            values={r.sweep.sharpe}
            highlight={[cfg.short, cfg.long]}
            best={[st.best.short, st.best.long]}
            format={(v) => v.toFixed(2)}
            rowLabel="Short"
            colLabel="Long"
          />
        </Exhibit>

        <Exhibit
          n={7}
          title={
            <>
              {mc.p_value_sharpe < 0.05 ? "Beat" : "Did not clearly beat"} {mc.n_sims} random-timing strategies with the same exposure (p = {num(mc.p_value_sharpe, 2)})
            </>
          }
          source={
            <>
              Each random strategy keeps the same {mc.spells} holding spells and {pct(mc.time_in_market, 0)} time in market, shuffled in time. p = share of random strategies with a Sharpe at least as high.
            </>
          }
        >
          <Histogram
            ariaLabel="Distribution of Sharpe ratios from random-timing strategies"
            counts={mc.sharpe_hist.counts}
            edges={mc.sharpe_hist.edges}
            marker={mc.actual.sharpe}
            markerLabel={`${cfg.short}/${cfg.long}: ${num(mc.actual.sharpe)}`}
            format={(v) => v.toFixed(2)}
          />
          <p className="hint" style={{ marginTop: 8 }}>
            Deflated Sharpe ratio: <b style={{ color: "#ffffff" }}>{num(r.deflated_sharpe.deflated_sharpe, 2)}</b>. That is the probability the true Sharpe beats the best you would expect from {r.deflated_sharpe.n_trials} unskilled tries. Below 0.95 is not significant.
          </p>
        </Exhibit>
      </div>
      {r.meta.warnings.length > 0 && (
        <p className="hint" style={{ marginTop: 12 }}>
          {r.meta.warnings.join(" ")}
        </p>
      )}
    </>
  );
}
