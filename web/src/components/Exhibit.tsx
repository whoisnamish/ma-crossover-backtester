"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { Panel } from "@/components/ui/Glass";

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
    <motion.figure
      className={`exhibit-wrap ${className ?? ""}`}
      id={id}
      style={{ margin: 0 }}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ type: "spring", bounce: 0, duration: 0.5, delay: ((Number(n) || 1) - 1) % 3 * 0.06 }}
    >
      <Panel className="exhibit">
      <figcaption className="exhibit-title">
        <span className="num">Chart {n}</span>
        {title}
      </figcaption>
      {legend && <div className="legend">{legend}</div>}
      <div className="exhibit-body">{children}</div>
      {source && <div className="exhibit-source">{source}</div>}
      </Panel>
    </motion.figure>
  );
}

export function Key({ color, label, dash, kind }: { color: string; label: string; dash?: boolean; kind?: "buy" | "sell" | "band" }) {
  if (kind === "buy") return (<span><i className="tri-up" aria-hidden />{label}</span>);
  if (kind === "sell") return (<span><i className="tri-down" aria-hidden />{label}</span>);
  if (kind === "band") return (<span><i className="swatch" style={{ height: 10, background: color }} aria-hidden />{label}</span>);
  return (
    <span style={{ color }}>
      <i className={`swatch ${dash ? "dash" : ""}`} style={{ background: dash ? undefined : color }} aria-hidden />
      <span style={{ color: "#c7c7cc" }}>{label}</span>
    </span>
  );
}
