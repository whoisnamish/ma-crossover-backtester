"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { SPRING } from "@/components/ui/Controls";

const ICONS: Record<string, React.ReactNode> = {
  "/": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 17l5-6 4 3 6-8" />
      <path d="M3 21h18" />
    </svg>
  ),
  "/research": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  ),
  "/methodology": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </svg>
  ),
  "/disclaimer": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  ),
};

const LINKS = [
  { href: "/", label: "Backtester" },
  { href: "/research", label: "Research" },
  { href: "/methodology", label: "Methodology" },
  { href: "/disclaimer", label: "Disclaimer" },
];

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden>
      <path d="M2 17 C6 15, 8 6, 12 8 S17 12, 20 4" fill="none" stroke="#0a84ff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M2 14 C7 13, 10 11, 13 10 S18 8, 20 8" fill="none" stroke="#ff9f0a" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export default function Masthead() {
  const path = usePathname();
  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <Link href="/" className="brand" aria-label="MA Crossover Backtester, home">
            <span className="brand-mark">
              <Logo />
            </span>
            MA Crossover Backtester
          </Link>
          <nav className="nav" aria-label="Main">
            {LINKS.map((l) => {
              const on = path === l.href;
              return (
                <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}>
                  {on && <motion.span layoutId="nav-pill" className="nav-pill" transition={SPRING} />}
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <nav className="tabbar" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
            {ICONS[l.href]}
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
