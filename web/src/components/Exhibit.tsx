import type { ReactNode } from "react";

/**
 * The product's signature: every chart is a numbered Exhibit whose title states
 * the finding and whose source line states the assumptions behind it.
 */
export default function Exhibit({
  n,
  title,
  source,
  legend,
  children,
  id,
  className,
}: {
  n: number | string;
  title: ReactNode;
  source?: ReactNode;
  legend?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <figure className={`exhibit ${className ?? ""}`} id={id} style={{ margin: 0 }}>
      <figcaption className="exhibit-title">
        <span className="num">Exhibit {n}:</span>
        {title}
      </figcaption>
      {legend && <div className="legend">{legend}</div>}
      <div className="exhibit-body">{children}</div>
      {source && <div className="exhibit-source">{source}</div>}
    </figure>
  );
}

export function Key({ color, label, dash, kind }: { color: string; label: string; dash?: boolean; kind?: "buy" | "sell" | "band" }) {
  if (kind === "buy") return (<span><i className="tri-up" aria-hidden />{label}</span>);
  if (kind === "sell") return (<span><i className="tri-down" aria-hidden />{label}</span>);
  if (kind === "band") return (<span><i className="swatch" style={{ height: 10, background: color }} aria-hidden />{label}</span>);
  return (
    <span style={{ color }}>
      <i className={`swatch ${dash ? "dash" : ""}`} style={{ background: dash ? undefined : color }} aria-hidden />
      <span style={{ color: "#b9c1d0" }}>{label}</span>
    </span>
  );
}
