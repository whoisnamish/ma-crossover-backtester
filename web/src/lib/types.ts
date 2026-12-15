export type ExecMode = "next_open" | "next_close" | "lookahead";
export type RuleKind = "sma_cross" | "ema_cross" | "price_sma" | "momentum" | "breakout" | "rsi";

export interface RuleMeta {
  kind: RuleKind;
  label: string;
  describe: string;
  name: string;
  family: string;
  summary: string;
  params: Record<string, number>;
}

export interface Today {
  as_of: string;
  in_market: boolean;
  since: string | null;
  days: number | null;
  price: number | null;
  action: string;
  indicator: { label: string; value: number | null; kind: "pct" | "level" } | null;
  lines: { label: string; value: number | null }[];
}

export interface Metrics {
  cumulative_return: number;
  cagr: number;
  volatility: number;
  sharpe: number;
  sortino: number;
  max_drawdown: number;
  max_drawdown_days: number;
  max_drawdown_peak: string | null;
  max_drawdown_trough: string | null;
  calmar: number;
  time_in_market: number;
  trades: number;
  win_rate: number | null;
  avg_holding_days: number | null;
  turnover: number;
  costs_paid: number;
  cost_drag_pct_of_invested: number;
  cost_drag_cagr: number;
  final_value: number;
  total_contributed: number;
  irr: number | null;
  years: number;
}

export interface Trade {
  entry_date: string;
  entry_price: number;
  exit_date: string | null;
  exit_price: number | null;
  return: number;
  days: number;
  open: boolean;
}

export interface BacktestResponse {
  meta: {
    ticker: string;
    market: "US" | "JP";
    currency: string;
    local_currency: string;
    start: string;
    end: string;
    first_available: string;
    data_source: string;
    dividends_included: boolean;
    trading_days: number;
    periods_per_year: number;
    warnings: string[];
    rule: RuleMeta;
    config: { rule: RuleKind; rsi_low: number; rsi_high: number; short: number; long: number; execution: ExecMode; commission_bps: number; slippage_bps: number; capital: number; monthly: number; risk_free: boolean };
  };
  today: Today;
  metrics: { strategy: Metrics; buy_hold: Metrics };
  series: {
    dates: string[];
    close: (number | null)[];
    lines: { label: string; values: (number | null)[] }[];
    value_strategy: number[];
    value_buy_hold: number[];
    growth_strategy: number[];
    growth_buy_hold: number[];
    drawdown_strategy: number[];
    drawdown_buy_hold: number[];
    position: number[];
    invested: number[];
  };
  markers: { date: string; price: number | null; side: "buy" | "sell" }[];
  trades: Trade[];
  calendar: { year: number; strategy: number | null; buy_hold: number | null }[];
  bias_check: { mode: ExecMode; cagr: number; sharpe: number; max_drawdown: number; final_growth: number }[];
}

export interface Summary {
  cagr: number;
  sharpe: number;
  vol: number;
  max_drawdown: number;
  growth: number;
}

export interface RobustnessResponse {
  meta: { ticker: string; start: string; end: string; warnings: string[]; rule: RuleMeta };
  costs: {
    rows: { bps: number; strategy_cagr: number; strategy_sharpe: number; bh_cagr: number; bh_sharpe: number }[];
    breakeven_bps_cagr: number | string | null;
    breakeven_bps_sharpe: number | string | null;
  };
  sweep: {
    rows: number[];
    cols: number[];
    row_label: string;
    col_label: string;
    cell: [number, number];
    sharpe: (number | null)[][];
    cagr: (number | null)[][];
    stability: { value: number; percentile: number; neighbour_mean: number; neighbour_min: number; grid_median: number; best: { short: number; long: number; sharpe: number }; n_trials: number };
  };
  monte_carlo: {
    n_sims: number;
    actual: { sharpe: number; cagr: number };
    random_sharpe: number[];
    random_cagr: number[];
    p_value_sharpe: number;
    p_value_cagr: number;
    sharpe_hist: { counts: number[]; edges: number[] };
    time_in_market: number;
    spells: number;
  };
  deflated_sharpe: { n_trials: number; sharpe_annual: number; expected_max_sharpe_annual: number; deflated_sharpe: number; probabilistic_sharpe_vs_zero: number };
}
