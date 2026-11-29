/**
 * The hero illustration: a price line draws itself left to right, the short
 * and long moving averages follow, and buy/sell markers light up exactly where
 * the averages cross. It is a labelled illustration (a seeded random walk), not
 * market data. Pure SVG + CSS: transform, opacity and stroke-dashoffset only,
 * and it renders fully drawn under prefers-reduced-motion.
 */

const W = 1200;
const H = 380;
const N = 300;
const SHORT = 18;
const LONG = 60;
const DRAW_S = 5.2; // seconds for the line to cross the chart

function series() {
  // deterministic PRNG so server and client agree
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  // trend regimes: up, down, chop, up, down, up
  const drift = [0.5, 0.5, -0.65, -0.65, 0.05, 0.6, 0.6, -0.45, 0.55, 0.55];
  const p: number[] = [];
  let v = 100;
  for (let i = 0; i < N + LONG; i++) {
    v += drift[Math.floor((i / (N + LONG)) * drift.length)] + rnd() * 3.2;
    p.push(v);
  }
  const sma = (n: number) => p.map((_, i) => (i < n - 1 ? NaN : p.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
  const s = sma(SHORT).slice(LONG);
  const l = sma(LONG).slice(LONG);
  const price = p.slice(LONG);
  const all = [...price, ...s, ...l];
  const lo = Math.min(...all) - 4;
  const hi = Math.max(...all) + 4;
  const x = (i: number) => (i / (N - 1)) * W;
  const y = (v: number) => H - 24 - ((v - lo) / (hi - lo)) * (H - 48);
  const path = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const crosses: { i: number; up: boolean; px: number; py: number }[] = [];
  for (let i = 1; i < N; i++) {
    const a = s[i - 1] - l[i - 1];
    const b = s[i] - l[i];
    if (a <= 0 && b > 0) crosses.push({ i, up: true, px: x(i), py: y(price[i]) });
    if (a >= 0 && b < 0) crosses.push({ i, up: false, px: x(i), py: y(price[i]) });
  }
  // shaded "in the market" spans between a buy and the next sell
  const spans: [number, number][] = [];
  let open: number | null = null;
  for (const c of crosses) {
    if (c.up) open = c.px;
    else if (open !== null) {
      spans.push([open, c.px]);
      open = null;
    }
  }
  if (open !== null) spans.push([open, W]);
  return { price: path(price), short: path(s), long: path(l), crosses, spans };
}

const D = series();

export default function HeroChart() {
  return (
    <figure className="hero-chart" aria-label="Illustration: a price line with a short and a long moving average; buy markers where the short average crosses above the long one, sell markers where it crosses below.">
      <div className="hero-chart-bar">
        <span className="mono-label">
          <i className="dot live" /> Crossover signal · illustration
        </span>
        <span className="hero-legend">
          <span><i style={{ background: "#dfe8ff" }} />Price</span>
          <span><i style={{ background: "var(--sma-short)" }} />Short average</span>
          <span><i style={{ background: "var(--sma-long)" }} />Long average</span>
          <span><i className="tri-up" />Buy</span>
          <span><i className="tri-down" />Sell</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="hero-svg" aria-hidden>
        <defs>
          <linearGradient id="hc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#7fb0ff" stopOpacity="0.16" />
            <stop offset="1" stopColor="#7fb0ff" stopOpacity="0" />
          </linearGradient>
          <clipPath id="hc-reveal">
            <rect className="hc-reveal" x="0" y="0" width={W} height={H} />
          </clipPath>
        </defs>
        {[1, 2, 3, 4].map((k) => (
          <line key={k} x1="0" x2={W} y1={(H / 5) * k} y2={(H / 5) * k} className="hc-grid" />
        ))}
        <g clipPath="url(#hc-reveal)">
          {D.spans.map(([a, b]) => (
            <rect key={a} x={a} y="0" width={b - a} height={H} className="hc-span" />
          ))}
          <path d={`${D.price}L${W},${H}L0,${H}Z`} fill="url(#hc-fill)" />
        </g>
        <path d={D.long} className="hc-line hc-long" pathLength={1} />
        <path d={D.short} className="hc-line hc-short" pathLength={1} />
        <path d={D.price} className="hc-line hc-price" pathLength={1} />
        {D.crosses.map((c) => (
          <g key={c.i} className="hc-mark" style={{ animationDelay: `${(c.px / W) * DRAW_S + 0.3}s` }} transform={`translate(${c.px.toFixed(1)} ${c.py.toFixed(1)})`}>
            <circle r="16" className={c.up ? "hc-halo buy" : "hc-halo sell"} />
            {c.up ? <path d="M0,10 L-7,22 L7,22 Z" className="hc-tri buy" /> : <path d="M0,-10 L-7,-22 L7,-22 Z" className="hc-tri sell" />}
            <circle r="3.5" className={c.up ? "hc-dot buy" : "hc-dot sell"} />
          </g>
        ))}
        <line x1="0" x2="0" y1="0" y2={H} className="hc-playhead" />
      </svg>
      <figcaption className="hero-chart-foot">
        <span>Short average crosses <b className="pos">above</b> → buy at the next open</span>
        <span>Crosses <b className="neg">below</b> → sell, hold cash</span>
      </figcaption>
    </figure>
  );
}
