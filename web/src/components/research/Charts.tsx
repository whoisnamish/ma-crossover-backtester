"use client";

/**
 * Client-side chart wrappers for the Research page. The page itself is a server
 * component; these take plain data (no functions) so they can cross that boundary.
 */
import { useMemo } from "react";
import TimeChart from "@/components/charts/TimeChart";
import { Bars, Heatmap, Histogram, XYLines } from "@/components/charts/Svg";
import { num, pct } from "@/lib/format";

type Line = { dates: string[]; values: number[] };

const LOST = [{ from: "1990-01-01", to: "2012-12-31", label: "Japan's lost decades" }];

export function GrowthChart({ strategy, hold, label }: { strategy: Line; hold: Line; label: string }) {
  const series = useMemo(() => {
    const s0 = strategy.values[0];
    const h0 = hold.values[0];
    return [
      { label: "SMA 50/200", values: strategy.values.map((v) => v / s0), color: "#6599ff", width: 2 },
      { label: "Buy & hold", values: hold.values.map((v) => v / h0), color: "#b0cac1", width: 1.4 },
    ];
  }, [strategy, hold]);
  return (
    <TimeChart
      dates={strategy.dates}
      series={series}
      log
      height={260}
      ranges={LOST}
      yFormat={(v) => (v >= 10 ? `${Math.round(v)}×` : `${v.toFixed(1)}×`)}
      tipFormat={(v) => `${v.toFixed(2)}×`}
      ariaLabel={`Growth of one unit invested, ${label}`}
    />
  );
}

export function DrawdownChart({ strategy, hold, label }: { strategy: Line; hold: Line; label: string }) {
  const series = useMemo(
    () => [
      { label: "SMA 50/200", values: strategy.values, color: "#6599ff", width: 1.6, fill: "rgba(101, 153, 255,0.18)" },
      { label: "Buy & hold", values: hold.values, color: "#b0cac1", width: 1.1 },
    ],
    [strategy, hold]
  );
  return (
    <TimeChart
      dates={strategy.dates}
      series={series}
      height={190}
      ranges={LOST}
      yFormat={(v) => `${Math.round(v * 100)}%`}
      tipFormat={(v) => pct(v, 1)}
      ariaLabel={`Drawdowns, ${label}`}
    />
  );
}

export function CostChart({ rows, breakeven }: { rows: { bps: number; strategy_cagr: number; bh_cagr: number }[]; breakeven: number | null }) {
  return (
    <XYLines
      ariaLabel="CAGR against trading cost per side"
      x={rows.map((r) => r.bps)}
      series={[
        { label: "SMA 50/200", values: rows.map((r) => r.strategy_cagr), color: "#6599ff" },
        { label: "Buy & hold", values: rows.map((r) => r.bh_cagr), color: "#b0cac1", dash: true },
      ]}
      vline={breakeven !== null && breakeven <= 50 ? { x: breakeven, label: `breakeven ${num(breakeven, 0)} bp` } : null}
      xFormat={(v) => `${v} bp`}
      yFormat={(v) => pct(v, 1)}
      height={210}
    />
  );
}

export function SweepHeatmap({ shorts, longs, values, best }: { shorts: number[]; longs: number[]; values: (number | null)[][]; best: [number, number] }) {
  return (
    <Heatmap
      ariaLabel="Sharpe ratio by short and long window"
      rows={shorts}
      cols={longs}
      values={values}
      highlight={[50, 200]}
      best={best}
      format={(v) => v.toFixed(2)}
      rowLabel="Short"
      colLabel="Long"
    />
  );
}

export function MonteCarloChart({ counts, edges, actual }: { counts: number[]; edges: number[]; actual: number }) {
  return (
    <Histogram
      ariaLabel="Sharpe ratios of random-timing strategies with the same exposure"
      counts={counts}
      edges={edges}
      marker={actual}
      markerLabel={`50/200: ${num(actual)}`}
      format={(v) => v.toFixed(2)}
      height={190}
    />
  );
}

export function LookaheadChart({ rows }: { rows: { setting: string; honest: number; look: number }[] }) {
  const items = rows.flatMap((r) => [
    { label: `${r.setting} same-day close`, note: "WRONG", value: r.look, color: "#ff5c5c" },
    { label: `${r.setting} next open`, value: r.honest, color: "#6599ff", strong: true },
  ]);
  return <Bars ariaLabel="CAGR with and without lookahead bias" items={items} format={(v) => pct(v)} />;
}

export function CagrBars({ items }: { items: { label: string; value: number; tone: "strategy" | "hold" | "alt"; note?: string }[] }) {
  const color = { strategy: "#6599ff", hold: "#b0cac1", alt: "#66dcb5" };
  return <Bars ariaLabel="Annual return comparison" items={items.map((i) => ({ label: i.label, value: i.value, note: i.note, color: color[i.tone], strong: i.tone === "strategy" }))} format={(v) => pct(v)} />;
}

export function WalkForwardChart({ dates, wf, fixed, hold }: { dates: string[]; wf: number[]; fixed: number[]; hold: number[] }) {
  const series = useMemo(
    () => [
      { label: "Walk-forward (re-picked)", values: wf, color: "#ff9900", width: 1.6 },
      { label: "Fixed 50/200", values: fixed, color: "#6599ff", width: 2 },
      { label: "Buy & hold", values: hold, color: "#b0cac1", width: 1.2 },
    ],
    [wf, fixed, hold]
  );
  return <TimeChart dates={dates} series={series} log height={220} yFormat={(v) => `${v >= 10 ? Math.round(v) : v.toFixed(1)}×`} tipFormat={(v) => `${v.toFixed(2)}×`} ariaLabel="Walk-forward versus fixed parameters" />;
}
