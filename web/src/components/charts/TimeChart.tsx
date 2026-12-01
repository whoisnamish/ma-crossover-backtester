"use client";

import { useEffect, useRef } from "react";
import type uPlotType from "uplot";
import "uplot/dist/uPlot.min.css";

export interface Series {
  label: string;
  values: (number | null)[];
  color: string;
  width?: number;
  dash?: number[];
  fill?: string;
}

export interface Marker {
  date: string;
  price: number | null;
  side: "buy" | "sell";
}

export interface Range {
  from: string;
  to: string;
  label?: string;
}

interface Props {
  dates: string[];
  series: Series[];
  height?: number;
  log?: boolean;
  yFormat?: (v: number) => string;
  tipFormat?: (v: number) => string;
  markers?: Marker[];
  /** 1/0 per date: shade the background where 1 (e.g. "in the market"). */
  bands?: number[];
  bandColor?: string;
  ranges?: Range[];
  ariaLabel: string;
}

const toTs = (iso: string) => Date.parse(iso + "T00:00:00Z") / 1000;
const AXIS = "#83afa0";
const GRID = "#184637";

/**
 * Time-series chart on uPlot (fast enough for 8,000+ daily points on a phone).
 * Draw hooks add in-market shading, buy/sell triangles and labelled date ranges.
 */
export default function TimeChart({ dates, series, height = 300, log = false, yFormat, tipFormat, markers, bands, bandColor = "rgba(101, 153, 255,0.07)", ranges, ariaLabel }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let plot: uPlotType | undefined;
    let ro: ResizeObserver | undefined;
    let cancelled = false;
    const el = wrap.current;
    if (!el) return;

    import("uplot").then(({ default: uPlot }) => {
      if (cancelled || !el) return;
      const xs = dates.map(toTs);
      const data = [xs, ...series.map((s) => s.values)] as uPlotType.AlignedData;
      const fmt = yFormat ?? ((v: number) => String(v));
      const tfmt = tipFormat ?? fmt;
      const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      const markerTs = (markers ?? []).map((m) => ({ ...m, x: toTs(m.date) }));
      const rangeTs = (ranges ?? []).map((r) => ({ ...r, a: toTs(r.from), b: toTs(r.to) }));

      const drawBands = (u: uPlotType) => {
        const ctx = u.ctx;
        const { top, height: h } = u.bbox;
        ctx.save();
        if (bands && bands.length === xs.length) {
          ctx.fillStyle = bandColor;
          let start = -1;
          for (let i = 0; i <= bands.length; i++) {
            const on = i < bands.length && bands[i] === 1;
            if (on && start < 0) start = i;
            if (!on && start >= 0) {
              const x0 = u.valToPos(xs[start], "x", true);
              const x1 = u.valToPos(xs[Math.min(i, xs.length - 1)], "x", true);
              ctx.fillRect(x0, top, Math.max(1, x1 - x0), h);
              start = -1;
            }
          }
        }
        for (const r of rangeTs) {
          const x0 = u.valToPos(r.a, "x", true);
          const x1 = u.valToPos(r.b, "x", true);
          ctx.fillStyle = "rgba(255,159,10,0.10)";
          ctx.fillRect(x0, top, x1 - x0, h);
          if (r.label) {
            ctx.fillStyle = "#ff9900";
            ctx.font = `${600 * 1} ${11 * dpr}px system-ui, sans-serif`;
            ctx.fillText(r.label, x0 + 6 * dpr, top + 14 * dpr);
          }
        }
        ctx.restore();
      };

      const drawMarkers = (u: uPlotType) => {
        if (!markerTs.length) return;
        const ctx = u.ctx;
        const s = 5 * dpr;
        ctx.save();
        for (const m of markerTs) {
          if (m.price === null || m.x < xs[0] || m.x > xs[xs.length - 1]) continue;
          const x = u.valToPos(m.x, "x", true);
          const y = u.valToPos(m.price, "y", true);
          ctx.beginPath();
          if (m.side === "buy") {
            const yy = y + 7 * dpr;
            ctx.moveTo(x, yy);
            ctx.lineTo(x - s, yy + 1.6 * s);
            ctx.lineTo(x + s, yy + 1.6 * s);
            ctx.fillStyle = "#3ddc84";
          } else {
            const yy = y - 7 * dpr;
            ctx.moveTo(x, yy);
            ctx.lineTo(x - s, yy - 1.6 * s);
            ctx.lineTo(x + s, yy - 1.6 * s);
            ctx.fillStyle = "#ff5c5c";
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#0b271e";
          ctx.lineWidth = 1 * dpr;
          ctx.stroke();
        }
        ctx.restore();
      };

      const opts: uPlotType.Options = {
        width: el.clientWidth || 600,
        height,
        legend: { show: false },
        cursor: { drag: { x: true, y: false, setScale: true }, points: { size: 7, fill: "#0b271e" } },
        scales: { x: { time: true }, y: log ? { distr: 3 } : { auto: true } },
        axes: [
          { stroke: AXIS, grid: { stroke: GRID, width: 1 }, ticks: { stroke: GRID, width: 1, size: 4 }, font: "11px ui-monospace, SFMono-Regular, Menlo, monospace", gap: 6 },
          {
            stroke: AXIS,
            grid: { stroke: GRID, width: 1 },
            ticks: { show: false },
            font: "11px ui-monospace, SFMono-Regular, Menlo, monospace",
            size: 64,
            gap: 6,
            values: (_u, vals) => vals.map((v) => (v === null ? "" : fmt(v))),
          },
        ],
        series: [
          {},
          ...series.map((s) => ({
            label: s.label,
            stroke: s.color,
            width: s.width ?? 1.6,
            dash: s.dash,
            fill: s.fill,
            spanGaps: false,
            points: { show: false },
          })),
        ],
        hooks: {
          drawClear: [drawBands],
          draw: [drawMarkers],
          setCursor: [
            (u) => {
              const t = tip.current;
              if (!t) return;
              const idx = u.cursor.idx;
              if (idx === null || idx === undefined || u.cursor.left === undefined || u.cursor.left < 0) {
                t.style.display = "none";
                return;
              }
              const rows = series
                .map((s, i) => {
                  const v = u.data[i + 1][idx];
                  return v === null || v === undefined
                    ? ""
                    : `<div class="row"><span><i class="swatch" style="background:${s.color}"></i>${s.label}</span><b>${tfmt(v as number)}</b></div>`;
                })
                .join("");
              t.innerHTML = `<div><b>${dates[idx]}</b></div>${rows}`;
              t.style.display = "block";
              const left = u.cursor.left + u.bbox.left / dpr;
              const w = t.offsetWidth;
              const max = el.clientWidth - w - 4;
              t.style.left = `${Math.min(max, Math.max(0, left + 14 > max ? left - w - 14 : left + 14))}px`;
              t.style.top = `${Math.max(0, (u.cursor.top ?? 0) - 10)}px`;
            },
          ],
        },
      };
      plot = new uPlot(opts, data, el);
      el.addEventListener("dblclick", () => plot?.setScale("x", { min: xs[0], max: xs[xs.length - 1] }));
      ro = new ResizeObserver(() => plot?.setSize({ width: el.clientWidth, height }));
      ro.observe(el);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      plot?.destroy();
    };
  }, [dates, series, height, log, yFormat, tipFormat, markers, bands, bandColor, ranges]);

  return (
    <div style={{ position: "relative" }}>
      <div ref={wrap} role="img" aria-label={ariaLabel} style={{ width: "100%", minHeight: height }} />
      <div ref={tip} className="chart-tip" style={{ display: "none" }} />
    </div>
  );
}
