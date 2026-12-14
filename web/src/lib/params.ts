import type { ExecMode } from "./types";

export type PresetId = "us_retail" | "jp_retail" | "institutional" | "zero" | "custom";

export interface Settings {
  ticker: string;
  short: number;
  long: number;
  exec: ExecMode;
  preset: PresetId;
  commission: number;
  slippage: number;
  mode: "lump" | "monthly";
  capital: number;
  monthly: number;
  rf: boolean;
  start: string;
  end: string;
  currency: "local" | "usd";
}

export const PRESETS: Record<Exclude<PresetId, "custom">, { label: string; commission: number; slippage: number; note: string }> = {
  us_retail: { label: "US retail", commission: 0, slippage: 2, note: "$0 commission at major US brokers; ~2 bp spread and fill slippage." },
  jp_retail: { label: "Japan retail", commission: 0, slippage: 5, note: "SBI and Rakuten charge ¥0 since Oct 2023; ~5 bp from wider TSE spreads." },
  institutional: { label: "Institutional", commission: 1, slippage: 4, note: "~1 bp negotiated commission plus ~4 bp market impact for size." },
  zero: { label: "Frictionless", commission: 0, slippage: 0, note: "No costs at all. A reference point, not reality." },
};

export const DEFAULTS: Settings = {
  ticker: "SPY",
  short: 50,
  long: 200,
  exec: "next_open",
  preset: "us_retail",
  commission: 0,
  slippage: 2,
  mode: "lump",
  capital: 10000,
  monthly: 500,
  rf: true,
  start: "",
  end: "",
  currency: "local",
};

export const isJapan = (ticker: string): boolean => {
  const t = ticker.trim().toUpperCase();
  return t.endsWith(".T") || t === "^N225" || t === "^TOPX";
};

const EXECS: ExecMode[] = ["next_open", "next_close", "lookahead"];
const PRESET_IDS: PresetId[] = ["us_retail", "jp_retail", "institutional", "zero", "custom"];

function n(v: string | null, fallback: number, min: number, max: number): number {
  if (v === null || v === "") return fallback;
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
}

/** Read settings from a URL query string; anything missing falls back to defaults. */
export function fromQuery(q: URLSearchParams): Settings {
  const ticker = (q.get("t") || DEFAULTS.ticker).toUpperCase().slice(0, 16);
  const jp = isJapan(ticker);
  const preset = (PRESET_IDS.includes(q.get("cost") as PresetId) ? q.get("cost") : jp ? "jp_retail" : "us_retail") as PresetId;
  const base = preset === "custom" ? { commission: 0, slippage: 2 } : PRESETS[preset];
  const date = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  return {
    ticker,
    short: Math.round(n(q.get("s"), DEFAULTS.short, 1, 400)),
    long: Math.round(n(q.get("l"), DEFAULTS.long, 2, 500)),
    exec: (EXECS.includes(q.get("x") as ExecMode) ? q.get("x") : DEFAULTS.exec) as ExecMode,
    preset,
    commission: n(q.get("c"), base.commission, 0, 500),
    slippage: n(q.get("sl"), base.slippage, 0, 500),
    mode: q.get("m") === "monthly" ? "monthly" : "lump",
    capital: n(q.get("cap"), DEFAULTS.capital, 1, 1e12),
    monthly: n(q.get("mo"), DEFAULTS.monthly, 0, 1e10),
    rf: q.get("rf") !== "0",
    start: date(q.get("from")),
    end: date(q.get("to")),
    currency: q.get("ccy") === "usd" && jp ? "usd" : "local",
  };
}

/** Compact shareable query string (only non-default values). */
export function toQuery(s: Settings): string {
  const q = new URLSearchParams();
  q.set("t", s.ticker);
  if (s.short !== DEFAULTS.short) q.set("s", String(s.short));
  if (s.long !== DEFAULTS.long) q.set("l", String(s.long));
  if (s.exec !== DEFAULTS.exec) q.set("x", s.exec);
  q.set("cost", s.preset);
  if (s.preset === "custom") {
    q.set("c", String(s.commission));
    q.set("sl", String(s.slippage));
  }
  if (s.mode === "monthly") {
    q.set("m", "monthly");
    q.set("mo", String(s.monthly));
  }
  if (s.capital !== DEFAULTS.capital) q.set("cap", String(s.capital));
  if (!s.rf) q.set("rf", "0");
  if (s.start) q.set("from", s.start);
  if (s.end) q.set("to", s.end);
  if (s.currency === "usd") q.set("ccy", "usd");
  return q.toString();
}

/** Query string for the API. */
export function apiQuery(s: Settings, robustness = false): string {
  const q = new URLSearchParams({
    ticker: s.ticker,
    short: String(s.short),
    long: String(s.long),
    exec: s.exec,
    commission: String(s.commission),
    slippage: String(s.slippage),
    rf: s.rf ? "true" : "false",
    currency: s.currency,
  });
  if (!robustness) {
    q.set("capital", String(s.capital));
    q.set("monthly", s.mode === "monthly" ? String(s.monthly) : "0");
  }
  if (s.start) q.set("start", s.start);
  if (s.end) q.set("end", s.end);
  return q.toString();
}

export function validate(s: Settings): string | null {
  const ok = (x: number) => Number.isFinite(x);
  if (!s.ticker.trim()) return "Enter a ticker.";
  if (!Number.isInteger(s.short) || s.short < 1 || s.short > 400) return "The short window must be a whole number of days from 1 to 400.";
  if (!Number.isInteger(s.long) || s.long < 2 || s.long > 500) return "The long window must be a whole number of days from 2 to 500.";
  if (s.short >= s.long) return "The short window must be smaller than the long window.";
  if (!ok(s.commission) || !ok(s.slippage) || s.commission < 0 || s.slippage < 0 || s.commission > 500 || s.slippage > 500) return "Commission and slippage must each be between 0 and 500 bp.";
  if (!ok(s.capital) || s.capital < 1 || s.capital > 1e12) return "Starting capital must be between 1 and 1,000,000,000,000.";
  if (s.mode === "monthly" && (!ok(s.monthly) || s.monthly < 0 || s.monthly > 1e10)) return "The monthly amount must be between 0 and 10,000,000,000.";
  if (s.start && s.end && s.start >= s.end) return "The start date must be before the end date.";
  return null;
}
