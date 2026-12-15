import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Backtester from "@/components/backtester/Backtester";

export const metadata: Metadata = {
  title: "Backtester",
  description: "Run a moving-average crossover backtest on any US or Tokyo-listed stock, ETF or index, with real costs and honest execution timing.",
};

export default function BacktesterPage() {
  return (
    <>
      <header className="app-head">
        <div>
          <Link href="/" className="crumb">← Overview</Link>
          <h1>
            Backtester <span className="serif">workbench</span>
          </h1>
        </div>
        <p className="app-head-note">
          Pick a market and one of six strategies, set your costs, and run. New here? <Link href="/#how">See how it works</Link> or read the <Link href="/methodology#glossary">plain-English glossary</Link>.
        </p>
      </header>
      <Suspense fallback={<div className="skeleton" style={{ height: 600 }} />}>
        <Backtester />
      </Suspense>
    </>
  );
}
