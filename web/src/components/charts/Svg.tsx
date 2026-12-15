"use client";

import { useState, type CSSProperties } from "react";

/* Small dependency-free SVG charts: heatmap, horizontal bars, XY lines, histogram. */

const AXIS = "#83afa0";
const GRID = "#184637";

/** Sequential scale from deep navy to bright blue-ivory (lightness carries the value). */
function seqColor(t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const stops = [
    [19, 53, 42],
    [18, 112, 81],
    [26, 214, 151],
    [112, 243, 199],
    [227, 253, 244],
  ];
  const p = c * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(p));
  const f = p - i;
  const mix = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  return `rgb(${mix.join(",")})`;
}

export function Heatmap({
  rows,
  cols,
  values,
  highlight,
  best,
  format,
  rowLabel,
  colLabel,
  ariaLabel,
}: {
  rows: number[];
  cols: number[];
  values: (number | null)[][];
  highlight?: [number, number];
  best?: [number, number];
  format: (v: number) => string;
  rowLabel: string;
  colLabel: string;
  ariaLabel: string;
}) {
  const flat = values.flat().filter((v): v is number => v !== null);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div>
      <div style={{ overflowX: "auto" }}>
        <table role="img" aria-label={ariaLabel} style={{ borderCollapse: "separate", borderSpacing: 2, fontSize: 12, margin: "0 auto" }}>
          <thead>
            <tr>
              <th style={{ color: AXIS, fontWeight: 600, textAlign: "right", paddingRight: 6, whiteSpace: "nowrap" }}>
                {rowLabel ? `${rowLabel} ↓ / ${colLabel} →` : `${colLabel} →`}
              </th>
              {cols.map((c) => (
                <th key={c} style={{ color: AXIS, fontWeight: 600, padding: "0 0 4px", minWidth: 44 }}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r}>
                <th style={{ color: AXIS, fontWeight: 600, textAlign: "right", paddingRight: 8 }}>{rowLabel ? r : "Sharpe"}</th>
                {cols.map((c, j) => {
                  const v = values[i][j];
                  if (v === null) return <td key={c} />;
                  const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
                  const isH = highlight && highlight[0] === r && highlight[1] === c;
                  const isB = best && best[0] === r && best[1] === c;
                  return (
                    <td
                      key={c}
                      onMouseEnter={() => setHover(`${rowLabel ? `${r}/` : ""}${c}: ${format(v)}`)}
                      onMouseLeave={() => setHover(null)}
                      title={`${rowLabel ? `${r}/` : ""}${c}: ${format(v)}`}
                      style={{
                        background: seqColor(t),
                        color: t > 0.62 ? "#0b271e" : "#ffffff",
                        textAlign: "center",
                        height: 30,
                        fontWeight: isH || isB ? 800 : 500,
                        outline: isH ? "2px solid #ff9900" : isB ? "2px dashed #ffffff" : "none",
                        outlineOffset: isH || isB ? -2 : 0,
                        borderRadius: 2,
                        cursor: "default",
                      }}
                    >
                      {format(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="legend" style={{ marginTop: 10, justifyContent: "space-between" }}>
        <span>
          <i className="swatch" style={{ width: 90, height: 8, background: `linear-gradient(90deg, ${seqColor(0)}, ${seqColor(0.5)}, ${seqColor(1)})` }} />
          {format(lo)} → {format(hi)}
        </span>
        {highlight && (
          <span>
            <i className="swatch" style={{ width: 12, height: 12, outline: "2px solid #ff9900", background: "transparent" }} />
            Your setting {rowLabel ? `${highlight[0]}/${highlight[1]}` : highlight[1]}
          </span>
        )}
        {best && (
          <span>
            <i className="swatch" style={{ width: 12, height: 12, outline: "2px dashed #ffffff", background: "transparent" }} />
            Best in grid {rowLabel ? `${best[0]}/${best[1]}` : best[1]}
          </span>
        )}
        <span aria-live="polite" style={{ color: "#ffffff", minWidth: 120 }}>{hover ?? ""}</span>
      </div>
    </div>
  );
}

export function Bars({
  items,
  format,
  ariaLabel,
}: {
  items: { label: string; value: number; color: string; note?: string; strong?: boolean }[];
  format: (v: number) => string;
  ariaLabel: string;
}) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  const hasNeg = items.some((i) => i.value < 0);
  return (
    <div role="img" aria-label={ariaLabel} style={{ display: "grid", gap: 10 }}>
      {items.map((it) => {
        // leave room beside each bar for its value label
        const w = (Math.abs(it.value) / max) * (hasNeg ? 34 : 78);
        const left = hasNeg ? (it.value >= 0 ? 50 : 50 - w) : 0;
        const labelPos: CSSProperties = it.value >= 0 || !hasNeg ? { left: `calc(${left + w}% + 6px)` } : { right: `calc(${100 - left}% + 6px)` };
        return (
          <div key={it.label} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 38%) 1fr", alignItems: "center", gap: 10, fontSize: 13 }}>
            <div style={{ color: it.strong ? "#ffffff" : "#c7c7cc", fontWeight: it.strong ? 700 : 500, lineHeight: 1.25 }}>
              {it.label}
              {it.note && <div style={{ color: it.color, fontSize: 11.5, fontWeight: 700 }}>{it.note}</div>}
            </div>
            <div style={{ position: "relative", height: 22 }}>
              {hasNeg && <div style={{ position: "absolute", left: "50%", top: -3, bottom: -3, width: 1, background: "#3a3a3c" }} />}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${left}%`,
                  width: `${w}%`,
                  background: it.color,
                  borderRadius: 2,
                }}
              />
              <span style={{ position: "absolute", ...labelPos, top: 2, fontWeight: 700, color: it.strong ? "#ffffff" : "#c7c7cc", whiteSpace: "nowrap" }}>{format(it.value)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function XYLines({
  x,
  series,
  vline,
  xFormat,
  yFormat,
  height = 230,
  ariaLabel,
}: {
  x: number[];
  series: { label: string; values: number[]; color: string; dash?: boolean }[];
  vline?: { x: number; label: string } | null;
  xFormat: (v: number) => string;
  yFormat: (v: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const W = 560;
  const H = height;
  const pad = { l: 52, r: 12, t: 12, b: 28 };
  const all = series.flatMap((s) => s.values);
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const span = hi - lo || Math.abs(hi) || 1;
  lo -= span * 0.08;
  hi += span * 0.08;
  const sx = (v: number) => pad.l + ((v - x[0]) / (x[x.length - 1] - x[0])) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const xticks = x.filter((_, i) => i % Math.ceil(x.length / 6) === 0 || i === x.length - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: "block" }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={pad.l - 8} y={sy(t) + 4} fill={AXIS} fontSize="11" textAnchor="end">
            {yFormat(t)}
          </text>
        </g>
      ))}
      {xticks.map((t) => (
        <text key={t} x={sx(t)} y={H - 8} fill={AXIS} fontSize="11" textAnchor="middle">
          {xFormat(t)}
        </text>
      ))}
      {vline && vline.x >= x[0] && vline.x <= x[x.length - 1] && (
        <g>
          <line x1={sx(vline.x)} x2={sx(vline.x)} y1={pad.t} y2={H - pad.b} stroke="#ff9900" strokeDasharray="4 3" />
          <text x={sx(vline.x) + (sx(vline.x) > W * 0.7 ? -6 : 6)} y={pad.t + 12} fill="#ff9900" fontSize="11.5" fontWeight="700" textAnchor={sx(vline.x) > W * 0.7 ? "end" : "start"}>
            {vline.label}
          </text>
        </g>
      )}
      {series.map((s) => (
        <polyline
          key={s.label}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dash ? "6 4" : undefined}
          points={s.values.map((v, i) => `${sx(x[i])},${sy(v)}`).join(" ")}
        />
      ))}
    </svg>
  );
}

export function Histogram({
  counts,
  edges,
  marker,
  markerLabel,
  format,
  ariaLabel,
  height = 200,
}: {
  counts: number[];
  edges: number[];
  marker: number;
  markerLabel: string;
  format: (v: number) => string;
  ariaLabel: string;
  height?: number;
}) {
  const W = 560;
  const H = height;
  const pad = { l: 12, r: 12, t: 22, b: 26 };
  const lo = Math.min(edges[0], marker);
  const hi = Math.max(edges[edges.length - 1], marker);
  const span = hi - lo || 1;
  const sx = (v: number) => pad.l + ((v - lo) / span) * (W - pad.l - pad.r);
  const maxC = Math.max(...counts, 1);
  const sh = (c: number) => (c / maxC) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + (span * i) / 4);
  const mx = sx(marker);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: "block" }}>
      {counts.map((c, i) => (
        <rect key={i} x={sx(edges[i]) + 0.5} width={Math.max(1, sx(edges[i + 1]) - sx(edges[i]) - 1)} y={H - pad.b - sh(c)} height={sh(c)} fill="#2f6956" />
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke={GRID} />
      {ticks.map((t) => (
        <text key={t} x={sx(t)} y={H - 8} fill={AXIS} fontSize="11" textAnchor="middle">
          {format(t)}
        </text>
      ))}
      <line x1={mx} x2={mx} y1={pad.t - 6} y2={H - pad.b} stroke="#6599ff" strokeWidth={2.5} />
      <text x={mx + (mx > W * 0.65 ? -6 : 6)} y={pad.t + 2} fill="#6599ff" fontSize="12" fontWeight="700" textAnchor={mx > W * 0.65 ? "end" : "start"}>
        {markerLabel}
      </text>
    </svg>
  );
}
