"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Backtester" },
  { href: "/research", label: "Research" },
  { href: "/methodology", label: "Methodology" },
  { href: "/disclaimer", label: "Disclaimer" },
];

export default function Masthead() {
  const path = usePathname();
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link href="/" className="brand" aria-label="MA Crossover Backtester, home">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <path d="M2 17 C6 15, 8 6, 12 8 S17 12, 20 4" fill="none" stroke="#6b9bf2" strokeWidth="2" />
            <path d="M2 14 C7 13, 10 11, 13 10 S18 8, 20 8" fill="none" stroke="#d4ad2f" strokeWidth="2" />
            <circle cx="12.2" cy="9.2" r="2.6" fill="none" stroke="#e6e9ef" strokeWidth="1.4" />
          </svg>
          MA Crossover Backtester
        </Link>
        <nav className="nav" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
