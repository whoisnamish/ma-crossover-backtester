import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import Masthead, { Logo } from "@/components/Masthead";
import Providers from "@/components/Providers";
import "./tailwind.css";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans-loaded", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif-loaded", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-loaded", display: "swap" });

export const metadata: Metadata = {
  title: { default: "MA Backtester: moving-average crossover research, US & Japan", template: "%s · MA Backtester" },
  description:
    "A quantitative research platform for testing moving-average crossover strategies on US and Tokyo-listed markets, with honest execution timing, transaction costs, lookahead checks, parameter sweeps, walk-forward tests and a US vs Japan study.",
  authors: [{ name: "Namish Oberoi" }],
};

export const viewport: Viewport = { themeColor: "#04130e", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        <Providers>
          <Masthead />
          <main className="page">{children}</main>
          <footer className="footer">
            <div className="footer-inner">
              <div className="footer-brand">
                <Link href="/" className="brand" style={{ marginRight: 0 }}>
                  <span className="brand-mark">
                    <Logo />
                  </span>
                  MA Backtester
                </Link>
                <p>A research tool for testing moving-average crossover strategies on US and Japanese markets. Built by Namish Oberoi.</p>
              </div>
              <div>
                <h4>Product</h4>
                <ul>
                  <li><Link href="/">Overview</Link></li>
                  <li><Link href="/#how">How it works</Link></li>
                  <li><Link href="/backtester">Backtester</Link></li>
                </ul>
              </div>
              <div>
                <h4>Research</h4>
                <ul>
                  <li><Link href="/research">US vs Japan study</Link></li>
                  <li><Link href="/methodology">Methodology</Link></li>
                  <li><Link href="/methodology#glossary">Plain-English glossary</Link></li>
                  <li><Link href="/disclaimer">Disclaimer</Link></li>
                </ul>
              </div>
              <div className="footer-base">
                <span>Educational tool, not investment advice. Past performance does not predict future results.</span>
                <span>Data: Yahoo Finance (yfinance) · FRED</span>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
