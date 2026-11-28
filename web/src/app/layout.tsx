import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import Masthead from "@/components/Masthead";
import "./globals.css";

const sans = Public_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif", weight: ["600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "MA Crossover Backtester — US & Japan", template: "%s · MA Crossover Backtester" },
  description:
    "Backtest a long-only moving-average crossover on US and Tokyo-listed securities, with honest execution timing, transaction costs, lookahead-bias checks, parameter sweeps, walk-forward tests and a US vs Japan study.",
  authors: [{ name: "Namish Oberoi" }],
};

export const viewport: Viewport = { themeColor: "#0b1220", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <Masthead />
        <main className="page">{children}</main>
        <footer className="footer">
          <div className="footer-inner">
            <span>
              Built by Namish Oberoi. Educational tool, <Link href="/disclaimer">not investment advice</Link>.
            </span>
            <span>
              Data: Yahoo Finance (via yfinance) and FRED. Past performance does not predict future results.
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
