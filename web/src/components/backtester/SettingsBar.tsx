"use client";

import { useState } from "react";
import { PRESETS, RULES, RULE_KINDS, isDefaultParams, isJapan, ruleLabel, withRule, type PresetId, type Settings } from "@/lib/params";
import type { ExecMode, RuleKind } from "@/lib/types";
import { Segmented, Sheet, Switch, useMedia } from "@/components/ui/Controls";
import { GlassActionButton, GlassButton, GlassSegmented, GlassSelect, PRIMARY_TINT, Panel } from "@/components/ui/Glass";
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
  onRun: (next?: Settings) => Promise<void> | void;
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
        <div className="field f-rule">
          <span className="field-label">Strategy</span>
          <GlassSelect<RuleKind>
            label="Strategy"
            value={s.rule}
            onChange={(k) => onChange(withRule(s, k))}
            options={RULE_KINDS.map((k) => ({
              value: k,
              group: RULES[k].family,
              label: (
                <span className="menu-rule">
                  {RULES[k].name}
                  <small>{RULES[k].family}</small>
                </span>
              ),
            }))}
            display={RULES[s.rule].name}
          />
        </div>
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
        <div className="field f-preset">
          <span className="field-label">Costs per side</span>
          <GlassSelect<PresetId>
            label="Costs per side"
            value={s.preset}
            onChange={setPreset}
            options={[
              ...Object.entries(PRESETS).map(([id, p]) => ({ value: id as PresetId, group: "presets", label: `${p.label} (${p.commission + p.slippage} bp)` })),
              { value: "custom" as PresetId, group: "custom", label: "Custom" },
            ]}
          />
        </div>
        <label className="field f-bps">
          <span>Commission bp</span>
          <input type="number" inputMode="decimal" min={0} step={0.5} value={s.commission} onChange={(e) => onChange({ ...s, preset: "custom", commission: Math.max(0, Number(e.target.value)) })} />
        </label>
        <label className="field f-bps">
          <span>Slippage bp</span>
          <input type="number" inputMode="decimal" min={0} step={0.5} value={s.slippage} onChange={(e) => onChange({ ...s, preset: "custom", slippage: Math.max(0, Number(e.target.value)) })} />
        </label>
        <div className="f-run">
          <GlassActionButton
            material="tinted"
            className={`lg-run ${PRIMARY_TINT}`}
            pendingLabel="Running"
            successLabel="Done"
            resetAfter={1400}
            onAction={async () => {
              setOpen(false);
              await onRun();
            }}
          >
            Run backtest
          </GlassActionButton>
          {/* Enter in any field still runs the backtest */}
          <button type="submit" hidden disabled={busy} />
        </div>
      </div>

      <div className="settings-row secondary">
        <div className="chips quick-picks" aria-label="Quick picks">
          <span className="chips-label">Quick picks</span>
          <GlassSegmented<string>
            label="Quick picks"
            size="sm"
            value={SUGGESTED.some((x) => x.t === s.ticker) ? s.ticker : null}
            onChange={pickTicker}
            options={SUGGESTED.map((x) => ({ value: x.t, label: x.t, title: x.name, ariaLabel: `${x.t} (${x.name})` }))}
          />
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
          <GlassSegmented<"max" | "2000" | "10y">
            label="Date presets"
            size="sm"
            value={!s.start && !s.end ? "max" : s.start === "2000-01-01" && !s.end ? "2000" : s.start === yearsAgo(10) && !s.end ? "10y" : null}
            onChange={(v) => onChange({ ...s, start: v === "max" ? "" : v === "2000" ? "2000-01-01" : yearsAgo(10), end: "" })}
            options={[
              { value: "max", label: "Max" },
              { value: "2000", label: "Since 2000" },
              { value: "10y", label: "10 years" },
            ]}
          />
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
      className="settings-form"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onRun();
      }}
      aria-label="Backtest settings"
    >
      {/* The sheet sits outside the glass panel: the panel is its own layer, and a fixed
          sheet inside it would paint under the page content that follows. */}
      <Panel className="panel settings">
        {mobile ? (
          <div className="settings-mobile">
            <div>
              <b>{s.ticker || "—"}</b> · {ruleLabel(s)} · {execLabel} · {s.commission + s.slippage} bp
            </div>
            <GlassButton size="sm" aria-expanded={open} onClick={() => setOpen(true)}>
              Change settings
            </GlassButton>
          </div>
        ) : (
          body
        )}
      </Panel>
      {mobile && (
        <Sheet open={open} onClose={() => setOpen(false)} title="Backtest settings">
          {body}
        </Sheet>
      )}
    </form>
  );
}
