"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { getJSON } from "@/lib/api";

export interface Hit {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  market: "US" | "Tokyo";
}

export const POPULAR: Hit[] = [
  { symbol: "SPY", name: "S&P 500 ETF", exchange: "NYSE Arca", type: "ETF", market: "US" },
  { symbol: "QQQ", name: "Nasdaq-100 ETF", exchange: "Nasdaq", type: "ETF", market: "US" },
  { symbol: "AAPL", name: "Apple", exchange: "Nasdaq", type: "Stock", market: "US" },
  { symbol: "^N225", name: "Nikkei 225 index", exchange: "Osaka", type: "Index", market: "Tokyo" },
  { symbol: "1306.T", name: "TOPIX ETF", exchange: "Tokyo", type: "ETF", market: "Tokyo" },
  { symbol: "7203.T", name: "Toyota Motor", exchange: "Tokyo", type: "Stock", market: "Tokyo" },
];

const TICKER_LIKE = /^\^?[A-Z0-9][A-Z0-9-]{0,11}(\.T)?$/;

/**
 * Search any US or Tokyo stock, ETF or index by company name or ticker.
 * Picking a result runs the backtest straight away; typing an exact ticker and
 * pressing Enter works too.
 */
export default function TickerSearch({ value, onPick }: { value: string; onPick: (symbol: string) => void }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [lastValue, setLastValue] = useState(value);
  const listId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  // keep the box in sync when the ticker changes elsewhere (chips, URL)
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  const q = text.trim();
  const showPopular = q === "" || q.toUpperCase() === value;
  const typed = q.toUpperCase();
  const rows: Hit[] = showPopular
    ? POPULAR
    : [
        ...hits,
        ...(TICKER_LIKE.test(typed) && !loading && hits.length === 0
          ? [{ symbol: typed, name: `Use “${typed}” as typed`, exchange: "", type: "", market: typed.endsWith(".T") ? "Tokyo" : "US" } as Hit]
          : []),
      ];

  useEffect(() => {
    if (showPopular || q.length < 1) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await getJSON<{ results: Hit[] }>(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal, timeoutMs: 60_000 });
        setHits(r.results);
        setActive(0);
      } catch {
        if (!ctrl.signal.aborted) setHits([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, showPopular]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const pick = (h: Hit) => {
    setText(h.symbol);
    setOpen(false);
    onPick(h.symbol);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && rows[active]) pick(rows[active]);
      else if (TICKER_LIKE.test(typed)) pick({ symbol: typed } as Hit);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="ticker-search" ref={wrap}>
      <div className="ticker-input">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && rows[active] ? `${listId}-${active}` : undefined}
          aria-label="Search a stock, ETF or index by name or ticker"
          value={text}
          placeholder="Search: Apple, Toyota, AAPL, 7203.T"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onFocus={(e) => {
            setOpen(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKey}
        />
        {loading && <span className="spinner" aria-hidden />}
      </div>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            className="ticker-list"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: "spring", bounce: 0, duration: 0.25 }}
          >
            <li className="ticker-list-head" role="presentation">
              {showPopular ? "Popular, or type any company name" : loading && hits.length === 0 ? "Searching…" : hits.length ? "US and Tokyo listings" : "No listing found by that name"}
            </li>
            {rows.map((h, i) => (
              <li
                key={h.symbol + i}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className="ticker-row"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
                onPointerEnter={() => setActive(i)}
              >
                <span className="sym">{h.symbol}</span>
                <span className="nm">{h.name}</span>
                {h.type && (
                  <span className={`mk ${h.market === "Tokyo" ? "jp" : "us"}`}>
                    {h.market === "Tokyo" ? "JP" : "US"} · {h.type}
                  </span>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
