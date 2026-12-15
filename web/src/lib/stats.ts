import { int, money, num, pct, pp } from "./format";
import type { Metrics } from "./types";

/** Wording and the full statistics list, shared by the results page and the PDF report. */
export const EXEC_TEXT: Record<string, string> = {
  next_open: "Signal after the close; filled at the next day's open",
  next_close: "Signal after the close; filled at the next day's close",
  lookahead: "WRONG: signal and fill on the same close (lookahead)",
};

export const STAT_ROWS: { key: keyof Metrics; label: string; f: (x: number, ccy: string) => string; higher?: boolean; group?: string }[] = [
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
