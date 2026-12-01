"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { SPRING } from "@/components/ui/Controls";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/#how", label: "How it works" },
  { href: "/research", label: "Research" },
  { href: "/methodology", label: "Methodology" },
];

export function Logo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-4 -4 108 108" aria-hidden>
      <g fill="none" stroke="#8fe35f" strokeWidth="12" strokeLinejoin="round">
        <path d="M50,0 V20 Q50,24 47,27 L38.5,35.5 Q37,37 37,39 V66 M0,50 H37 M20,21 L37,38 M20,79 L37,62" />
        <path d="M50,0 V20 Q50,24 47,27 L38.5,35.5 Q37,37 37,39 V66 M0,50 H37 M20,21 L37,38 M20,79 L37,62" transform="rotate(180 50 50)" />
      </g>
    </svg>
  );
}

/** Transparent over the page top, frosted once content scrolls under it (after Rewind's header). */
export default function Masthead() {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const active = (href: string) => (href === "/" ? path === "/" : !href.includes("#") && path.startsWith(href));
  const onApp = path.startsWith("/backtester");

  return (
    <header className={`site-header ${scrolled ? "is-scrolled" : ""} ${open ? "is-open" : ""}`}>
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label="MA Backtester, home">
          <span className="brand-mark">
            <Logo />
          </span>
          MA Backtester
        </Link>
        <nav className="nav" aria-label="Main">
          {LINKS.map((l) => {
            const on = active(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}>
                {on && <motion.span layoutId="nav-pill" className="nav-pill" transition={SPRING} />}
                {l.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/backtester" className={`btn ${onApp ? "btn-dark" : "btn-light"} btn-sm nav-cta`} aria-current={onApp ? "page" : undefined}>
          {onApp ? "Backtester" : "Launch backtester"}
          <Arrow />
        </Link>
        <button type="button" className="menu-btn" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            {open ? (
              <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>
      <nav id="mobile-nav" className="mobile-nav" hidden={!open} aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} onClick={() => setOpen(false)}>
            {l.label}
          </Link>
        ))}
        <Link href="/backtester" className="btn btn-light" onClick={() => setOpen(false)}>
          Launch backtester <Arrow />
        </Link>
      </nav>
    </header>
  );
}

export function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="btn-arrow">
      <path d="M2 6h8M6.5 2.5 10 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
