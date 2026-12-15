import { jsPDF } from "jspdf";
import { int, longDate, money, num, pct, pp } from "./format";
import { toQuery, type Settings } from "./params";
import { EXEC_TEXT, STAT_ROWS } from "./stats";
import type { BacktestResponse } from "./types";
import { verdict } from "./verdict";

/**
 * A printable PDF of the backtest on screen: summary, charts, every statistic,
 * yearly returns and recent trades. Built in the browser from the data already
 * loaded, so its numbers always match the page. Charts are vectors, not screenshots.
 */

type RGB = [number, number, number];
type Doc = jsPDF;

// A4 in points, on white paper so it prints well
const W = 595.28;
const H = 841.89;
const M = 44;
const CW = W - 2 * M;
const BOTTOM = H - 50;

const INK: RGB = [16, 36, 29];
const SOFT: RGB = [92, 110, 103];
const RULE: RGB = [214, 223, 219];
const BLUE: RGB = [36, 84, 204];
const GREY: RGB = [128, 142, 136];
const ORANGE: RGB = [214, 118, 0];
const TEAL: RGB = [0, 140, 130];
const BAND: RGB = [231, 238, 252];
const RED: RGB = [190, 40, 40];
const GREEN: RGB = [10, 125, 80];
const LINES: RGB[] = [ORANGE, TEAL];

/** The PDF's built-in fonts only cover Latin-1, so swap typographic characters for plain ones. */
const t = (s: string): string =>
  s
    .replace(/[−–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/→/g, "->")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[  ]/g, " ")
    .replace(/[^ -ÿ\n]/g, "");

function font(d: Doc, size: number, color: RGB = INK, bold = false) {
  d.setFont("helvetica", bold ? "bold" : "normal");
  d.setFontSize(size);
  d.setTextColor(...color);
}

/** Wrapped paragraph; returns the y just below it. */
function para(d: Doc, text: string, x: number, y: number, width: number, size: number, color: RGB = INK, bold = false): number {
  font(d, size, color, bold);
  const lines = d.splitTextToSize(t(text), width) as string[];
  const lh = size * 1.4;
  lines.forEach((l, i) => d.text(l, x, y + i * lh));
  return y + lines.length * lh;
}

function heading(d: Doc, text: string, x: number, y: number): number {
  font(d, 11.5, INK, true);
  d.text(t(text), x, y);
  return y + 8;
}

interface Col {
  label: string;
  w: number;
  right?: boolean;
  color?: RGB;
}

const ROW_H = 15;

function tableHead(d: Doc, x: number, y: number, cols: Col[]): number {
  let cx = x;
  for (const c of cols) {
    font(d, 8, c.color ?? SOFT, true);
    d.text(t(c.label), c.right ? cx + c.w : cx, y + 10, { align: c.right ? "right" : "left" });
    cx += c.w;
  }
  d.setDrawColor(...INK);
  d.setLineWidth(0.7);
  d.line(x, y + ROW_H, cx, y + ROW_H);
  return y + ROW_H;
}

function tableRow(d: Doc, x: number, y: number, cols: Col[], cells: string[], color: (RGB | undefined)[] = []): number {
  let cx = x;
  cols.forEach((c, i) => {
    font(d, 8.5, color[i] ?? INK);
    d.text(t(cells[i]), c.right ? cx + c.w : cx, y + 10.5, { align: c.right ? "right" : "left" });
    cx += c.w;
  });
  d.setDrawColor(...RULE);
  d.setLineWidth(0.4);
  d.line(x, y + ROW_H, cx, y + ROW_H);
  return y + ROW_H;
}

interface Line {
  label: string;
  values: (number | null)[];
  color: RGB;
  width?: number;
  dash?: boolean;
}

function niceTicks(lo: number, hi: number, log: boolean): number[] {
  if (log) {
    const out: number[] = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) out.push(m * 10 ** e);
    const inside = out.filter((v) => v >= lo && v <= hi);
    // a short history can fall between 1, 2 and 5; a long one needs only the powers of ten
    if (inside.length > 7) return inside.filter((v) => Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9);
    if (inside.length >= 3) return inside;
  }
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw) ?? raw;
  const out: number[] = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi * (1 + 1e-9) + 1e-12; i++) out.push(i * step || 0);
  return out;
}

function chart(
  d: Doc,
  o: {
    y: number;
    h: number;
    dates: string[];
    lines: Line[];
    log?: boolean;
    format: (v: number) => string;
    bands?: number[];
    markers?: BacktestResponse["markers"];
  }
): number {
  // legend
  let lx = M;
  const ly = o.y + 8;
  for (const l of o.lines) {
    d.setDrawColor(...l.color);
    d.setLineWidth(1.6);
    if (l.dash) d.setLineDashPattern([3, 2], 0);
    d.line(lx, ly - 2.5, lx + 12, ly - 2.5);
    d.setLineDashPattern([], 0);
    font(d, 8, SOFT);
    d.text(t(l.label), lx + 16, ly);
    lx += 16 + d.getTextWidth(t(l.label)) + 14;
  }
  if (o.bands) {
    d.setFillColor(...BAND);
    d.rect(lx, ly - 7, 12, 8, "F");
    font(d, 8, SOFT);
    d.text("Invested", lx + 16, ly);
    lx += 16 + d.getTextWidth("Invested") + 14;
  }
  if (o.markers) {
    triangle(d, lx + 3, ly - 2.5, "buy");
    font(d, 8, SOFT);
    d.text("Buy", lx + 10, ly);
    lx += 10 + d.getTextWidth("Buy") + 12;
    triangle(d, lx + 3, ly - 2.5, "sell");
    font(d, 8, SOFT);
    d.text("Sell", lx + 10, ly);
  }

  const top = o.y + 18;
  const bottom = o.y + o.h - 14;
  const left = M + 44;
  const right = W - M;
  const times = o.dates.map((x) => Date.parse(x));
  const t0 = times[0];
  const t1 = times[times.length - 1];
  const x = (ms: number) => left + ((ms - t0) / (t1 - t0 || 1)) * (right - left);

  let lo = Infinity;
  let hi = -Infinity;
  for (const l of o.lines)
    for (const v of l.values)
      if (v !== null && Number.isFinite(v) && (!o.log || v > 0)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
  if (!(hi > lo)) {
    const c = Number.isFinite(lo) ? lo : 1;
    lo = c * 0.9 - (c === 0 ? 1 : 0);
    hi = c * 1.1 + (c === 0 ? 1 : 0);
  }
  const f = (v: number) => (o.log ? Math.log(v) : v);
  const y = (v: number) => bottom - ((f(v) - f(lo)) / (f(hi) - f(lo))) * (bottom - top);

  if (o.bands) {
    d.setFillColor(...BAND);
    let start = -1;
    for (let i = 0; i <= o.bands.length; i++) {
      const on = i < o.bands.length && o.bands[i] > 0;
      if (on && start < 0) start = i;
      if (!on && start >= 0) {
        const a = x(times[start]);
        d.rect(a, top, Math.max(0.4, x(times[Math.min(i, times.length - 1)]) - a), bottom - top, "F");
        start = -1;
      }
    }
  }

  d.setLineWidth(0.4);
  for (const v of niceTicks(lo, hi, !!o.log)) {
    d.setDrawColor(...RULE);
    d.line(left, y(v), right, y(v));
    font(d, 7.5, SOFT);
    d.text(t(o.format(v)), left - 6, y(v) + 2.5, { align: "right" });
  }

  // years on the x axis, or months when the range is short
  const spanYears = (t1 - t0) / 3.156e10;
  const marks: { ms: number; label: string }[] = [];
  const y0 = new Date(t0).getUTCFullYear();
  if (spanYears >= 3) {
    const step = [1, 2, 5, 10, 20].find((s) => spanYears / s <= 9) ?? 25;
    for (let yr = Math.ceil(y0 / step) * step; Date.UTC(yr, 0, 1) <= t1; yr += step) marks.push({ ms: Date.UTC(yr, 0, 1), label: String(yr) });
  } else {
    const step = spanYears > 1.5 ? 6 : spanYears > 0.7 ? 3 : 1;
    for (let m = 0; Date.UTC(y0, m, 1) <= t1; m += step)
      marks.push({ ms: Date.UTC(y0, m, 1), label: new Date(Date.UTC(y0, m, 1)).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }) });
  }
  for (const m of marks) {
    if (m.ms < t0) continue;
    const px = x(m.ms);
    if (px > right - 10) continue;
    font(d, 7.5, SOFT);
    d.text(m.label, px, bottom + 11, { align: px < left + 10 ? "left" : "center" });
  }
  d.setDrawColor(...GREY);
  d.line(left, bottom, right, bottom);

  d.setLineJoin("round");
  for (const l of o.lines) {
    d.setDrawColor(...l.color);
    d.setLineWidth(l.width ?? 1);
    if (l.dash) d.setLineDashPattern([3, 2], 0);
    let pen = false;
    l.values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v) || (o.log && v <= 0)) {
        if (pen) d.stroke();
        pen = false;
        return;
      }
      if (pen) d.lineTo(x(times[i]), y(v));
      else d.moveTo(x(times[i]), y(v));
      pen = true;
    });
    if (pen) d.stroke();
    d.setLineDashPattern([], 0);
  }

  for (const m of o.markers ?? []) {
    if (m.price === null || (o.log && m.price <= 0)) continue;
    const py = Math.min(bottom, Math.max(top, y(m.price)));
    triangle(d, x(Date.parse(m.date)), m.side === "buy" ? py + 5 : py - 5, m.side);
  }
  return o.y + o.h;
}

function triangle(d: Doc, x: number, y: number, side: "buy" | "sell") {
  const s = side === "buy" ? 1 : -1;
  d.setFillColor(...(side === "buy" ? GREEN : RED));
  d.triangle(x - 2.6, y + 2.2 * s, x + 2.6, y + 2.2 * s, x, y - 2.6 * s, "F");
}

export function buildReport(r: BacktestResponse, ran: Settings, origin: string): Doc {
  const { meta, series } = r;
  const s = r.metrics.strategy;
  const b = r.metrics.buy_hold;
  const cfg = meta.config;
  const ccy = meta.currency;
  const monthly = cfg.monthly > 0;
  const wrong = cfg.execution === "lookahead";
  const v = verdict(s, b);
  const url = `${origin}/backtester?${toQuery(ran)}`;

  const d = new jsPDF({ unit: "pt", format: "a4", compress: true });
  d.setProperties({ title: t(`${meta.ticker} ${meta.rule.label} backtest`), subject: "Strategy backtest report", creator: "MA Backtester" });

  // ---------- page 1: the answer ----------
  let y = M + 6;
  font(d, 8.5, SOFT, true);
  d.text("MA BACKTESTER  ·  STRATEGY REPORT", M, y);
  font(d, 8.5, SOFT);
  d.text(t(`Made ${longDate(new Date().toISOString().slice(0, 10))}`), W - M, y, { align: "right" });
  y += 28;
  y = para(d, `${meta.ticker}: ${meta.rule.label}`, M, y, CW, 21, INK, true) - 10;
  y = para(d, `${longDate(meta.start)} - ${longDate(meta.end)}  ·  ${ccy}${ccy !== meta.local_currency ? " (converted from JPY)" : ""}  ·  ${meta.rule.name}, ${meta.rule.family.toLowerCase()}`, M, y, CW, 9.5, SOFT) + 8;

  if (wrong) {
    const honest = r.bias_check.find((x) => x.mode === "next_open");
    const text = `WRONG ON PURPOSE: this run uses same-day execution, so the strategy trades on a closing price it could not have known in time. With an honest next-open fill the same rule makes ${pct(honest?.cagr)} a year, not ${pct(s.cagr)}.`;
    font(d, 9.5);
    const n = (d.splitTextToSize(t(text), CW - 20) as string[]).length;
    d.setFillColor(253, 236, 236);
    d.rect(M, y - 4, CW, n * 13.3 + 13, "F");
    y = para(d, text, M + 10, y + 10, CW - 20, 9.5, RED) + 16;
  }

  y = para(d, wrong ? `${v.label} (not a real result)` : v.label, M, y + 6, CW, 13, wrong ? SOFT : v.tone === "good" ? GREEN : v.tone === "bad" ? RED : ORANGE, true);
  y = para(d, v.sentence, M, y, CW, 10) + 6;

  const cols: Col[] = [
    { label: "", w: CW - 220 },
    { label: "Strategy", w: 110, right: true, color: BLUE },
    { label: "Buy & hold", w: 110, right: true },
  ];
  y = tableHead(d, M, y, cols);
  const key: [string, string, string][] = [
    ["CAGR (average growth per year)", pct(s.cagr), pct(b.cagr)],
    ["Sharpe ratio (reward per unit of risk)", num(s.sharpe), num(b.sharpe)],
    ["Max drawdown (worst fall from a high)", pct(s.max_drawdown, 0), pct(b.max_drawdown, 0)],
    ["Volatility", pct(s.volatility), pct(b.volatility)],
    [monthly ? `Final value, with ${money(cfg.monthly, ccy)} added each month` : `What ${money(cfg.capital, ccy)} became`, money(s.final_value, ccy, true), money(b.final_value, ccy, true)],
    ...(monthly ? ([["Money-weighted return (IRR)", pct(s.irr), pct(b.irr)]] as [string, string, string][]) : []),
    ["Time in market", pct(s.time_in_market, 0), "100%"],
  ];
  for (const row of key) y = tableRow(d, M, y, cols, row);
  y += 22;

  // with hundreds of trades the marks and shading would cover the price line
  const busy = r.markers.length > 150;
  const price: Line = { label: `Adjusted close${ccy !== meta.local_currency ? ` (${meta.local_currency})` : ""}`, values: series.close, color: busy ? INK : GREY, width: 0.7 };
  const indicators: Line[] = series.lines.map((l, i) => ({ label: l.label, values: l.values, color: LINES[i % LINES.length], width: busy ? 0.5 : 1 }));
  y = heading(d, busy ? `Price (${int(r.trades.length)} trades, too many to mark)` : "Price and trades", M, y);
  const axis = (x: number) => (Math.abs(x) >= 1e6 ? money(x, ccy, true) : Math.abs(x) >= 10 ? Math.round(x).toLocaleString("en-US") : String(+x.toPrecision(3)));
  y = chart(d, {
    y,
    h: 205,
    dates: series.dates,
    log: true,
    format: axis,
    bands: busy ? undefined : series.position,
    markers: busy ? undefined : r.markers,
    lines: busy ? [...indicators, price] : [price, ...indicators],
  });
  y += 24;

  y = heading(d, "How this was run", M, y) + 8;
  const facts: [string, string][] = [
    ["Rule", meta.rule.describe],
    ["Execution", `${EXEC_TEXT[cfg.execution]}.`],
    ["Costs", `${cfg.commission_bps} bp commission + ${cfg.slippage_bps} bp slippage per side; drag of ${pp(s.cost_drag_cagr, 2)} a year.`],
    ["Cash", cfg.risk_free ? (ccy === "USD" ? "Earns the 3-month T-bill rate when out of the market." : "Earns the Bank of Japan short rate when out of the market.") : "Earns nothing when out of the market."],
    ["Data", `Yahoo Finance via yfinance; ${meta.dividends_included ? "splits and dividends adjusted" : "split-adjusted, price only (no dividends)"}.`],
  ];
  for (const [k, text] of facts) {
    font(d, 9, SOFT, true);
    d.text(k, M, y);
    y = para(d, text, M + 62, y, CW - 62, 9) + 2;
  }

  // ---------- page 2: charts and every statistic ----------
  d.addPage();
  y = M + 8;
  y = heading(d, monthly ? "Account value" : `Growth of ${money(cfg.capital, ccy)}`, M, y);
  y =
    chart(d, {
      y,
      h: 160,
      dates: series.dates,
      log: true,
      format: axis,
      lines: [
        { label: "Buy & hold", values: series.value_buy_hold, color: GREY, width: 0.9 },
        ...(monthly ? [{ label: "Cash put in", values: series.invested, color: TEAL, width: 0.9, dash: true }] : []),
        { label: "Strategy", values: series.value_strategy, color: BLUE, width: 1.2 },
      ],
    }) + 22;
  y = heading(d, "Drawdown: fall from the previous high", M, y);
  y =
    chart(d, {
      y,
      h: 130,
      dates: series.dates,
      format: (x) => `${Math.round(x * 100)}%`,
      lines: [
        { label: "Buy & hold", values: series.drawdown_buy_hold, color: GREY, width: 0.7 },
        { label: "Strategy", values: series.drawdown_strategy, color: BLUE, width: 1 },
      ],
    }) + 22;

  y = heading(d, "All statistics", M, y);
  y = tableHead(d, M, y, cols);
  for (const row of STAT_ROWS) {
    const a = s[row.key];
    const c = b[row.key];
    const cell = (x: unknown) => (typeof x === "number" ? row.f(x, ccy) : "-");
    y = tableRow(d, M, y, cols, [row.label, cell(a), cell(c)]);
  }

  // ---------- page 3: year by year, trades, small print ----------
  d.addPage();
  y = M + 8;
  const half = (CW - 28) / 2;
  const right = M + half + 28;

  const fit = 30;
  const yearsShown = r.calendar.slice(-fit).reverse();
  heading(d, r.calendar.length > fit ? `Return by year (last ${fit})` : "Return by year", M, y);
  const yc: Col[] = [
    { label: "Year", w: half - 140 },
    { label: "Strategy", w: 70, right: true, color: BLUE },
    { label: "Buy & hold", w: 70, right: true },
  ];
  const sign = (x: number | null): RGB | undefined => (x !== null && x < 0 ? RED : undefined);
  let yl = tableHead(d, M, y + 8, yc);
  for (const c of yearsShown) yl = tableRow(d, M, yl, yc, [String(c.year), pct(c.strategy), pct(c.buy_hold)], [undefined, sign(c.strategy), sign(c.buy_hold)]);

  const trades = r.trades.slice(-fit).reverse();
  heading(d, r.trades.length > fit ? `Trades (latest ${fit} of ${r.trades.length})` : `Trades (${r.trades.length})`, right, y);
  const tc: Col[] = [
    { label: "Bought", w: 66 },
    { label: "Sold", w: 66 },
    { label: "Days", w: 36, right: true },
    { label: "Return", w: half - 168, right: true },
  ];
  let yr = tableHead(d, right, y + 8, tc);
  if (!trades.length) yr = tableRow(d, right, yr, tc, ["No trades", "", "", ""]);
  for (const x of trades) yr = tableRow(d, right, yr, tc, [longDate(x.entry_date), x.open || !x.exit_date ? "still open" : longDate(x.exit_date), int(x.days), pct(x.return)], [undefined, undefined, undefined, sign(x.return)]);

  y = Math.max(yl, yr) + 26;
  const room = (need: number) => {
    if (y + need > BOTTOM) {
      d.addPage();
      y = M + 8;
    }
  };
  if (meta.warnings.length) {
    room(60);
    y = heading(d, "Data notes", M, y) + 8;
    for (const w of meta.warnings) {
      font(d, 9);
      room((d.splitTextToSize(t(w), CW) as string[]).length * 12.6);
      y = para(d, w, M, y, CW, 9) + 3;
    }
    y += 14;
  }
  room(100);
  y = heading(d, "Run it again", M, y) + 8;
  font(d, 9, BLUE);
  for (const l of d.splitTextToSize(t(url), CW) as string[]) {
    d.textWithLink(l, M, y, { url });
    y += 12.6;
  }
  para(d, "Educational tool, not investment advice. Past performance does not predict future results. Taxes are not included.", M, y + 8, CW, 9, SOFT);

  const pages = d.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    d.setPage(i);
    font(d, 8, SOFT);
    d.text(t(`${meta.ticker} · ${meta.rule.label}${wrong ? " · WRONG (lookahead)" : ""}`), M, H - 26);
    d.text(`${i} / ${pages}`, W - M, H - 26, { align: "right" });
  }
  return d;
}

export function reportName(r: BacktestResponse): string {
  const slug = `${r.meta.ticker}_${r.meta.rule.label}`.replace(/[^A-Za-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug}_${r.meta.start}_${r.meta.end}.pdf`;
}

export function downloadReport(r: BacktestResponse, ran: Settings): void {
  buildReport(r, ran, window.location.origin).save(reportName(r));
}
