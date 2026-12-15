import type { ExecMode, RuleKind } from "./types";

export type PresetId = "us_retail" | "jp_retail" | "institutional" | "zero" | "custom";

export interface Settings {
  ticker: string;
  rule: RuleKind;
  /** The rule's parameters; what short and long mean depends on the rule (see RULES). */
  short: number;
  long: number;
  rsiLow: number;
  rsiHigh: number;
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

export type ParamKey = "short" | "long" | "rsiLow" | "rsiHigh";
export interface RuleField {
  key: ParamKey;
  label: string;
  min: number;
  max: number;
}
export interface RuleDef {
  name: string;
  family: "Trend following" | "Mean reversion";
  summary: string;
  defaults: Pick<Settings, ParamKey>;
  fields: RuleField[];
}

const P = (short: number, long: number, rsiLow = 30, rsiHigh = 70) => ({ short, long, rsiLow, rsiHigh });

/** Every strategy the backtester runs. Mirrors engine/macross/rules.py. */
export const RULES: Record<RuleKind, RuleDef> = {
  sma_cross: {
    name: "SMA crossover",
    family: "Trend following",
    summary: "Invested while the short simple moving average is above the long one.",
    defaults: P(50, 200),
    fields: [
      { key: "short", label: "Short SMA", min: 1, max: 400 },
      { key: "long", label: "Long SMA", min: 2, max: 500 },
    ],
  },
  ema_cross: {
    name: "EMA crossover",
    family: "Trend following",
    summary: "Like the SMA crossover, but exponential averages weight recent prices more, so it reacts sooner.",
    defaults: P(50, 200),
    fields: [
      { key: "short", label: "Short EMA", min: 1, max: 400 },
      { key: "long", label: "Long EMA", min: 2, max: 500 },
    ],
  },
  price_sma: {
    name: "Price above average",
    family: "Trend following",
    summary: "Invested while the price closes above its moving average. The classic 200-day rule.",
    defaults: P(1, 200),
    fields: [{ key: "long", label: "Average, days", min: 2, max: 500 }],
  },
  momentum: {
    name: "Momentum",
    family: "Trend following",
    summary: "Invested while the price is higher than it was a set number of trading days ago. 252 days is one year.",
    defaults: P(1, 252),
    fields: [{ key: "long", label: "Lookback, days", min: 2, max: 500 }],
  },
  breakout: {
    name: "Breakout",
    family: "Trend following",
    summary: "Buys on a close at a new high for the entry period; sells on a close at a new low for the exit period.",
    defaults: P(20, 55),
    fields: [
      { key: "long", label: "Entry high, days", min: 2, max: 500 },
      { key: "short", label: "Exit low, days", min: 2, max: 400 },
    ],
  },
  rsi: {
    name: "RSI dip buying",
    family: "Mean reversion",
    summary: "Buys when the RSI says the market is oversold; sells once it is overbought. The opposite bet to trend following.",
    defaults: P(14, 1),
    fields: [
      { key: "short", label: "RSI period", min: 2, max: 100 },
      { key: "rsiLow", label: "Buy below", min: 1, max: 98 },
      { key: "rsiHigh", label: "Sell above", min: 2, max: 99 },
    ],
  },
};
export const RULE_KINDS = Object.keys(RULES) as RuleKind[];

/** Short label, e.g. "SMA 50/200" or "RSI(14) 30/70". */
export function ruleLabel(s: Pick<Settings, "rule" | ParamKey>): string {
  switch (s.rule) {
    case "sma_cross":
      return `SMA ${s.short}/${s.long}`;
    case "ema_cross":
      return `EMA ${s.short}/${s.long}`;
    case "price_sma":
      return `Price > ${s.long}-day SMA`;
    case "momentum":
      return `${s.long}-day momentum`;
    case "breakout":
      return `${s.long}/${s.short}-day breakout`;
    default:
      return `RSI(${s.short}) ${s.rsiLow}/${s.rsiHigh}`;
  }
}

/** Settings with a new rule and that rule's default parameters. */
export function withRule(s: Settings, rule: RuleKind): Settings {
  return { ...s, rule, ...RULES[rule].defaults };
}

export const isDefaultParams = (s: Settings): boolean => {
  const d = RULES[s.rule].defaults;
  return RULES[s.rule].fields.every((f) => s[f.key] === d[f.key]);
};

export const DEFAULTS: Settings = {
  ticker: "SPY",
  rule: "sma_cross",
  short: 50,
  long: 200,
  rsiLow: 30,
  rsiHigh: 70,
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
  const rule = (RULE_KINDS.includes(q.get("r") as RuleKind) ? q.get("r") : DEFAULTS.rule) as RuleKind;
  const d = RULES[rule].defaults;
  return {
    ticker,
    rule,
    short: Math.round(n(q.get("s"), d.short, 1, 400)),
    long: Math.round(n(q.get("l"), d.long, 2, 500)),
    rsiLow: n(q.get("lo"), d.rsiLow, 1, 98),
    rsiHigh: n(q.get("hi"), d.rsiHigh, 2, 99),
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
  if (s.rule !== DEFAULTS.rule) q.set("r", s.rule);
  const d = RULES[s.rule].defaults;
  const keys: Record<ParamKey, string> = { short: "s", long: "l", rsiLow: "lo", rsiHigh: "hi" };
  for (const f of RULES[s.rule].fields) if (s[f.key] !== d[f.key]) q.set(keys[f.key], String(s[f.key]));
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

/** Download link for a CSV export of these settings. */
export function exportQuery(s: Settings, kind: "daily" | "trades" | "compare"): string {
  return `kind=${kind}&${apiQuery(s)}`;
}

/** Query string for the API. */
export function apiQuery(s: Settings, robustness = false): string {
  const q = new URLSearchParams({
    ticker: s.ticker,
    rule: s.rule,
    short: String(s.short),
    long: String(s.long),
    rsi_low: String(s.rsiLow),
    rsi_high: String(s.rsiHigh),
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
  for (const f of RULES[s.rule].fields) {
    const v = s[f.key];
    const whole = f.key === "short" || f.key === "long";
    if (!ok(v) || (whole && !Number.isInteger(v)) || v < f.min || v > f.max) return `${f.label} must be ${whole ? "a whole number " : ""}from ${f.min} to ${f.max}.`;
  }
  if ((s.rule === "sma_cross" || s.rule === "ema_cross") && s.short >= s.long) return "The short average must be shorter than the long one.";
  if (s.rule === "breakout" && s.short >= s.long) return "The exit period must be shorter than the entry period.";
  if (s.rule === "rsi" && s.rsiLow >= s.rsiHigh) return "“Buy below” must be lower than “Sell above”.";
  if (!ok(s.commission) || !ok(s.slippage) || s.commission < 0 || s.slippage < 0 || s.commission > 500 || s.slippage > 500) return "Commission and slippage must each be between 0 and 500 bp.";
  if (!ok(s.capital) || s.capital < 1 || s.capital > 1e12) return "Starting capital must be between 1 and 1,000,000,000,000.";
  if (s.mode === "monthly" && (!ok(s.monthly) || s.monthly < 0 || s.monthly > 1e10)) return "The monthly amount must be between 0 and 10,000,000,000.";
  if (s.start && s.end && s.start >= s.end) return "The start date must be before the end date.";
  return null;
}
