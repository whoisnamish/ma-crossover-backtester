"use client";

import { useState } from "react";
import { PRESETS, RULES, RULE_KINDS, isDefaultParams, isJapan, ruleLabel, withRule, type PresetId, type Settings } from "@/lib/params";
import type { ExecMode, RuleKind } from "@/lib/types";
import { Segmented, Sheet, Switch, useMedia } from "@/components/ui/Controls";
import TickerSearch from "./TickerSearch";

const SUGGESTED = [
  { t: "SPY", name: "S&P 500 ETF" },
  { t: "QQQ", name: "Nasdaq-100 ETF" },
  { t: "^N225", name: "Nikkei 225" },
  { t: "1306.T", name: "TOPIX ETF" },
  { t: "1321.T", name: "Nikkei 225 ETF" },
];

function yearsAgo(n: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d.toISOString().slice(0, 10);
}

export default function SettingsBar({
  value,
  onChange,
  onRun,
  busy,
  error,
}: {
  value: Settings;
  onChange: (s: Settings) => void;
  onRun: (next?: Settings) => void;
  busy: boolean;
  error: string | null;
}) {
  const s = value;
  const [open, setOpen] = useState(false); // mobile sheet
  const mobile = useMedia("(max-width: 760px)");
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v });
  const jp = isJapan(s.ticker);

  const withTicker = (raw: string): Settings => {
    const t = raw.toUpperCase();
    const nowJp = isJapan(t);
    let preset = s.preset;
    if (nowJp && preset === "us_retail") preset = "jp_retail";
    if (!nowJp && preset === "jp_retail") preset = "us_retail";
    const p = preset === "custom" ? { commission: s.commission, slippage: s.slippage } : PRESETS[preset];
    return { ...s, ticker: t, preset, commission: p.commission, slippage: p.slippage, currency: nowJp ? s.currency : "local" };
  };
  // choosing a stock runs the backtest straight away
  const pickTicker = (raw: string) => {
    const next = withTicker(raw);
    onChange(next);
    setOpen(false);
    onRun(next);
  };

  const setPreset = (id: PresetId) => {
    if (id === "custom") return onChange({ ...s, preset: id });
    onChange({ ...s, preset: id, commission: PRESETS[id].commission, slippage: PRESETS[id].slippage });
  };

  const cur = jp && s.currency === "local" ? "¥" : "$";
  const execLabel = s.exec === "next_open" ? "next open" : s.exec === "next_close" ? "next close" : "LOOKAHEAD";

  const rule = RULES[s.rule];
  const body = (
    <>
      <div className="strategy-row">
        <label className="field f-rule">
          <span>Strategy</span>
          <select value={s.rule} onChange={(e) => onChange(withRule(s, e.target.value as RuleKind))}>
            {(["Trend following", "Mean reversion"] as const).map((fam) => (
              <optgroup key={fam} label={fam}>
                {RULE_KINDS.filter((k) => RULES[k].family === fam).map((k) => (
                  <option key={k} value={k}>
                    {RULES[k].name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {rule.fields.map((f) => (
          <label key={f.key} className="field f-num">
            <span>{f.label}</span>
            <input
              type="number"
              inputMode="numeric"
              min={f.min}
              max={f.max}
              value={s[f.key]}
              onChange={(e) => {
                const x = Number(e.target.value);
                set(f.key, f.key === "short" || f.key === "long" ? Math.round(x) : x);
              }}
            />
          </label>
        ))}
        <p className="rule-summary">
          {rule.summary}
          {!isDefaultParams(s) && (
            <>
              {" "}
              <button type="button" className="link-btn" onClick={() => onChange(withRule(s, s.rule))}>
                Reset to {ruleLabel({ ...s, ...rule.defaults })}
              </button>
            </>
          )}
        </p>
      </div>

      <div className="settings-row">
        <div className="field f-ticker">
          <span className="field-label">Stock, ETF or index</span>
          <TickerSearch value={s.ticker} onPick={pickTicker} />
        </div>
        <div className="field f-exec">
          <span className="field-label">Execution after a signal</span>
          <Segmented<ExecMode>
            label="Execution after a signal"
            value={s.exec}
            onChange={(v) => set("exec", v)}
            options={[
              { value: "next_open", label: "Next open" },
              { value: "next_close", label: "Next close" },
              {
                value: "lookahead",
                className: "wrong",
                ariaLabel: "Same close, wrong: uses the same day's close to decide and to trade, which is impossible in reality",
                label: (
                  <>
                    Same close <b className="wrong-tag">wrong</b>
                  </>
                ),
              },
            ]}
          />
        </div>
        <label className="field f-preset">
          <span>Costs per side</span>
          <select value={s.preset} onChange={(e) => setPreset(e.target.value as PresetId)}>
            {Object.entries(PRESETS).map(([id, p]) => (
              <option key={id} value={id}>
                {p.label} ({p.commission + p.slippage} bp)
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
        </label>
        <label className="field f-bps">
          <span>Commission bp</span>
          <input type="number" inputMode="decimal" min={0} step={0.5} value={s.commission} onChange={(e) => onChange({ ...s, preset: "custom", commission: Math.max(0, Number(e.target.value)) })} />
        </label>
        <label className="field f-bps">
          <span>Slippage bp</span>
          <input type="number" inputMode="decimal" min={0} step={0.5} value={s.slippage} onChange={(e) => onChange({ ...s, preset: "custom", slippage: Math.max(0, Number(e.target.value)) })} />
        </label>
        <button type="submit" className="btn btn-primary f-run" disabled={busy}>
          {busy ? "Running…" : "Run backtest"}
        </button>
      </div>

      <div className="settings-row secondary">
        <div className="chips quick-picks" aria-label="Quick picks">
          <span className="chips-label">Quick picks</span>
          {SUGGESTED.map((x) => (
            <button key={x.t} type="button" className="chip" aria-pressed={s.ticker === x.t} onClick={() => pickTicker(x.t)} title={x.name} aria-label={`${x.t} (${x.name})`}>
              {x.t}
            </button>
          ))}
        </div>
        <div className="field f-flow">
          <span className="field-label">Cash flows</span>
          <Segmented<"lump" | "monthly">
            label="Cash flows"
            value={s.mode}
            onChange={(v) => set("mode", v)}
            options={[
              { value: "lump", label: "Lump sum" },
              { value: "monthly", label: "Monthly" },
            ]}
          />
        </div>
        <label className="field f-money">
          <span>Starting capital ({cur})</span>
          <input type="number" inputMode="decimal" min={1} value={s.capital} onChange={(e) => set("capital", Number(e.target.value))} />
        </label>
        {s.mode === "monthly" && (
          <label className="field f-money">
            <span>Monthly ({cur})</span>
            <input type="number" inputMode="decimal" min={0} value={s.monthly} onChange={(e) => set("monthly", Number(e.target.value))} />
          </label>
        )}
        <label className="field f-date">
          <span>From</span>
          <input type="date" value={s.start} onChange={(e) => set("start", e.target.value)} />
        </label>
        <label className="field f-date">
          <span>To</span>
          <input type="date" value={s.end} onChange={(e) => set("end", e.target.value)} />
        </label>
        <div className="chips f-quick" aria-label="Date presets">
          <button type="button" className="chip" aria-pressed={!s.start && !s.end} onClick={() => onChange({ ...s, start: "", end: "" })}>
            Max
          </button>
          <button type="button" className="chip" aria-pressed={s.start === "2000-01-01" && !s.end} onClick={() => onChange({ ...s, start: "2000-01-01", end: "" })}>
            Since 2000
          </button>
          <button type="button" className="chip" onClick={() => onChange({ ...s, start: yearsAgo(10), end: "" })}>
            10 years
          </button>
        </div>
        <div className="f-toggles">
          <Switch checked={s.rf} onChange={(v) => set("rf", v)} label="Cash earns the risk-free rate" />
          <Switch checked={s.currency === "usd"} disabled={!jp} hint={jp ? undefined : "Only for Japanese tickers"} onChange={(v) => set("currency", v ? "usd" : "local")} label="Show in USD" />
        </div>
      </div>
      {error && (
        <p className="hint" role="alert" style={{ color: "#ff6961", paddingTop: 10 }}>
          {error}
        </p>
      )}
    </>
  );

  return (
    <form
      className="panel settings"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onRun();
      }}
      aria-label="Backtest settings"
    >
      {mobile ? (
        <>
          <div className="settings-mobile">
            <div>
              <b>{s.ticker || "—"}</b> · {ruleLabel(s)} · {execLabel} · {s.commission + s.slippage} bp
            </div>
            <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(true)}>
              Change settings
            </button>
          </div>
          <Sheet open={open} onClose={() => setOpen(false)} title="Backtest settings">
            {body}
          </Sheet>
        </>
      ) : (
        body
      )}
    </form>
  );
}
