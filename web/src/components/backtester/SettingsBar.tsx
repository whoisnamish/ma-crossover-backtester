"use client";

import { useState } from "react";
import { DEFAULTS, PRESETS, isJapan, type PresetId, type Settings } from "@/lib/params";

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
  onRun: () => void;
  busy: boolean;
  error: string | null;
}) {
  const s = value;
  const [open, setOpen] = useState(false); // mobile drawer
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v });
  const jp = isJapan(s.ticker);

  const setTicker = (raw: string) => {
    const t = raw.toUpperCase();
    const nowJp = isJapan(t);
    let preset = s.preset;
    if (nowJp && preset === "us_retail") preset = "jp_retail";
    if (!nowJp && preset === "jp_retail") preset = "us_retail";
    const p = preset === "custom" ? { commission: s.commission, slippage: s.slippage } : PRESETS[preset];
    onChange({ ...s, ticker: t, preset, commission: p.commission, slippage: p.slippage, currency: nowJp ? s.currency : "local" });
  };

  const setPreset = (id: PresetId) => {
    if (id === "custom") return onChange({ ...s, preset: id });
    onChange({ ...s, preset: id, commission: PRESETS[id].commission, slippage: PRESETS[id].slippage });
  };

  const cur = jp && s.currency === "local" ? "¥" : "$";
  const execLabel = s.exec === "next_open" ? "next open" : s.exec === "next_close" ? "next close" : "LOOKAHEAD";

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
      <div className="settings-mobile">
        <div>
          <b>{s.ticker || "—"}</b> · SMA {s.short}/{s.long} · {execLabel} · {s.commission + s.slippage} bp
        </div>
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Edit settings"}
        </button>
      </div>

      <div className={`settings-body ${open ? "is-open" : ""}`}>
        <div className="settings-row">
          <label className="field f-ticker">
            <span>Ticker</span>
            <input
              type="text"
              value={s.ticker}
              onChange={(e) => setTicker(e.target.value)}
              list="ticker-suggestions"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="SPY, 1306.T, ^N225"
              aria-describedby="ticker-hint"
            />
            <datalist id="ticker-suggestions">
              {SUGGESTED.map((x) => (
                <option key={x.t} value={x.t}>
                  {x.name}
                </option>
              ))}
            </datalist>
          </label>
          <label className="field f-num">
            <span>Short SMA</span>
            <input type="number" inputMode="numeric" min={1} max={400} value={s.short} onChange={(e) => set("short", Math.round(Number(e.target.value)))} />
          </label>
          <label className="field f-num">
            <span>Long SMA</span>
            <input type="number" inputMode="numeric" min={2} max={500} value={s.long} onChange={(e) => set("long", Math.round(Number(e.target.value)))} />
          </label>
          <div className="field f-exec">
            <span className="field-label" id="exec-label">Execution after a crossover</span>
            <div className="seg" role="group" aria-labelledby="exec-label">
              <button type="button" aria-pressed={s.exec === "next_open"} onClick={() => set("exec", "next_open")}>
                Next open
              </button>
              <button type="button" aria-pressed={s.exec === "next_close"} onClick={() => set("exec", "next_close")}>
                Next close
              </button>
              <button type="button" className="wrong" aria-pressed={s.exec === "lookahead"} onClick={() => set("exec", "lookahead")} aria-label="Same close, wrong: uses the same day's close to decide and to trade, which is impossible in reality">
                Same close <b className="wrong-tag">wrong</b>
              </button>
            </div>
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
          <div className="chips" id="ticker-hint" aria-label="Suggested tickers">
            {SUGGESTED.map((x) => (
              <button key={x.t} type="button" className="chip" aria-pressed={s.ticker === x.t} onClick={() => setTicker(x.t)} title={x.name} aria-label={`${x.t} (${x.name})`}>
                {x.t}
              </button>
            ))}
          </div>
          <div className="field f-flow">
            <span className="field-label" id="flow-label">Cash flows</span>
            <div className="seg" role="group" aria-labelledby="flow-label">
              <button type="button" aria-pressed={s.mode === "lump"} onClick={() => set("mode", "lump")}>Lump sum</button>
              <button type="button" aria-pressed={s.mode === "monthly"} onClick={() => set("mode", "monthly")}>Monthly</button>
            </div>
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
            <button type="button" className="chip" aria-pressed={!s.start && !s.end} onClick={() => onChange({ ...s, start: "", end: "" })}>Max</button>
            <button type="button" className="chip" aria-pressed={s.start === "2000-01-01" && !s.end} onClick={() => onChange({ ...s, start: "2000-01-01", end: "" })}>Since 2000</button>
            <button type="button" className="chip" onClick={() => onChange({ ...s, start: yearsAgo(10), end: "" })}>10 years</button>
          </div>
          <div className="f-toggles">
            <label className="check">
              <input type="checkbox" checked={s.rf} onChange={(e) => set("rf", e.target.checked)} />
              Cash earns the risk-free rate
            </label>
            <label className="check" style={{ opacity: jp ? 1 : 0.45 }} title={jp ? "" : "Only for Japanese tickers"}>
              <input type="checkbox" disabled={!jp} checked={s.currency === "usd"} onChange={(e) => set("currency", e.target.checked ? "usd" : "local")} />
              Show in USD
            </label>
          </div>
          {(s.short !== DEFAULTS.short || s.long !== DEFAULTS.long) && (
            <button type="button" className="chip" onClick={() => onChange({ ...s, short: 50, long: 200 })}>Reset to 50/200</button>
          )}
        </div>
        {error && (
          <p className="hint" role="alert" style={{ color: "#ffb4ad", paddingTop: 8 }}>
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
