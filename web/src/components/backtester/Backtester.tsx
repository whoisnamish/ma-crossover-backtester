"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import SettingsBar from "./SettingsBar";
import { GlassButton } from "@/components/ui/Glass";
import Results from "./Results";
import Robustness from "./Robustness";
import { ApiError, getJSON, wakeApi } from "@/lib/api";
import { apiQuery, fromQuery, toQuery, validate, type Settings } from "@/lib/params";
import type { BacktestResponse, RobustnessResponse } from "@/lib/types";

type Status = { kind: "idle" } | { kind: "loading"; slow: boolean; since: number } | { kind: "error"; message: string } | { kind: "done" };

export default function Backtester() {
  const params = useSearchParams();
  const [settings, setSettings] = useState<Settings>(() => fromQuery(new URLSearchParams(params.toString())));
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [result, setResult] = useState<BacktestResponse | null>(null);
  const [ran, setRan] = useState<Settings>(settings); // the settings behind `result`, for exports
  const [robust, setRobust] = useState<RobustnessResponse | null>(null);
  const [robustState, setRobustState] = useState<"idle" | "loading" | "error">("idle");
  const [robustError, setRobustError] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const inflight = useRef<AbortController | null>(null);

  const run = useCallback(async (s: Settings) => {
    const problem = validate(s);
    setFormError(problem);
    if (problem) return;
    window.history.replaceState(null, "", `?${toQuery(s)}`);
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    setStatus({ kind: "loading", slow: false, since: Date.now() });
    setRobust(null);
    setRobustState("idle");
    try {
      const data = await getJSON<BacktestResponse>(`/api/backtest?${apiQuery(s)}`, {
        signal: ctrl.signal,
        onSlow: () => setStatus((st) => (st.kind === "loading" ? { ...st, slow: true } : st)),
      });
      if (ctrl.signal.aborted) return;
      setResult(data);
      setRan(s);
      setStatus({ kind: "done" });
      setRobustState("loading");
      // robustness loads in the background: the run counts as done once the main result is in
      void (async () => {
        try {
          const rb = await getJSON<RobustnessResponse>(`/api/robustness?${apiQuery(s, true)}`, { signal: ctrl.signal });
          if (!ctrl.signal.aborted) {
            setRobust(rb);
            setRobustState("idle");
          }
        } catch (e) {
          if (!ctrl.signal.aborted) {
            setRobustState("error");
            setRobustError(e instanceof ApiError ? e.message : "Robustness studies failed to load.");
          }
        }
      })();
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setStatus({ kind: "error", message: e instanceof ApiError ? e.message : "Something went wrong. Please try again." });
    }
  }, []);

  // first visit: wake the API and run whatever the URL describes
  useEffect(() => {
    wakeApi();
    // scheduled (not called inline) so React Strict Mode's double mount runs it once
    const id = setTimeout(() => run(settings), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // tick an elapsed-seconds counter while a slow (cold-start) request is pending
  useEffect(() => {
    if (status.kind !== "loading" || !status.slow) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status]);

  const busy = status.kind === "loading";
  const elapsed = status.kind === "loading" ? Math.max(0, Math.round((now - status.since) / 1000)) : 0;

  return (
    <div className="bt">
      
      <SettingsBar value={settings} onChange={setSettings} onRun={(next) => run(next ?? settings)} busy={busy} error={formError} />

      {status.kind === "loading" && status.slow && (
        <div className="notice warn" role="status" style={{ marginTop: 16 }}>
          <Clock />
          <div>
            <strong>Waking up the free API server… {elapsed}s</strong>
            <br />
            It sleeps after 15 idle minutes on free hosting, and the first request takes 30–60 seconds while it boots and downloads market data. Later runs take about a second.
          </div>
        </div>
      )}

      {status.kind === "error" && (
        <div className="notice wrong" role="alert" style={{ marginTop: 16, alignItems: "center" }}>
          <div style={{ flex: 1 }}>
            <strong>That backtest didn’t run.</strong> {status.message}
          </div>
          <GlassButton size="sm" onClick={() => run(settings)}>
            Try again
          </GlassButton>
        </div>
      )}

      {result ? (
        // dimmed while a new run loads, or when the latest run failed (these results are from an earlier run)
        <div style={{ opacity: busy || status.kind === "error" ? 0.55 : 1, transition: "opacity 200ms ease-out" }} aria-busy={busy}>
          <Results r={result} ran={ran} />
          <Robustness r={robust} state={robustState} error={robustError} base={result} />
        </div>
      ) : (
        status.kind !== "error" && <LoadingShell />
      )}
    </div>
  );
}

function Clock() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9 4.5V9l3 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function LoadingShell() {
  return (
    <div className="bt-top" style={{ marginTop: 24 }} aria-hidden>
      <div className="skeleton" style={{ height: 420 }} />
      <div className="skeleton" style={{ height: 420 }} />
    </div>
  );
}
