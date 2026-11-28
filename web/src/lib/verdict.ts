import type { Metrics } from "./types";
import { pct, years } from "./format";

export type Tone = "good" | "mixed" | "bad";

export interface Verdict {
  label: string;
  tone: Tone;
  sentence: string;
}

/** A plain-English verdict computed only from the numbers on screen. */
export function verdict(s: Metrics, b: Metrics): Verdict {
  const dCagr = s.cagr - b.cagr;
  const dSharpe = s.sharpe - b.sharpe;
  const ddBetter = s.max_drawdown - b.max_drawdown; // positive = shallower drawdown
  let label: string;
  let tone: Tone;
  if (dCagr >= 0 && dSharpe >= 0) {
    label = "Beat buy & hold";
    tone = "good";
  } else if (dCagr < 0 && dSharpe >= 0 && ddBetter > 0.05) {
    label = "Defensive: less risk, less return";
    tone = "mixed";
  } else if (dCagr < 0 && dSharpe < 0) {
    label = "Lagged buy & hold";
    tone = "bad";
  } else if (dCagr >= 0 && dSharpe < 0) {
    label = "More return, worse risk-adjusted";
    tone = "mixed";
  } else {
    label = "Mixed result";
    tone = "mixed";
  }
  const sentence =
    `Over ${years(s.years)}, the crossover compounded at ${pct(s.cagr)} a year against ${pct(b.cagr)} for buy-and-hold, ` +
    `with a worst drawdown of ${pct(s.max_drawdown, 0)} versus ${pct(b.max_drawdown, 0)}.`;
  return { label, tone, sentence };
}
