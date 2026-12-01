"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";

/**
 * Brand intro for the home page, shown once per browser session.
 *
 * One timeline: the mark draws itself stroke by stroke, the wordmark settles
 * in from wide tracking, then a soft-edged opening grows out of the mark's
 * centre while the mark scales up and dissolves into it, so the home page is
 * revealed through the logo. Only transform and opacity animate.
 *
 * An inline script marks <html data-intro> before first paint, so returning
 * visitors never see a flash of black, and the home page's own entrance
 * animations wait (CSS pauses them) until the reveal starts.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const HALF = ["M50,0 V20 Q50,24 47,27 L38.5,35.5 Q37,37 37,39 V66", "M0,50 H37", "M20,21 L37,38", "M20,79 L37,62"];
const KEY = "ma-intro-seen";

export const introScript = `try{var d=document.documentElement;if(sessionStorage.getItem("${KEY}"))d.dataset.intro="skip";else d.dataset.intro="play";}catch(e){document.documentElement.dataset.intro="skip"}`;

export default function Intro() {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (html.dataset.intro !== "play") {
      // CSS already hides it; unmount on the next tick
      const id = setTimeout(() => setDone(true), 0);
      return () => clearTimeout(id);
    }
    const finish = () => {
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {}
      html.dataset.intro = "done";
      setDone(true);
    };
    const reveal = () => (html.dataset.intro = "reveal");
    let cancelled = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    (async () => {
      if (reduce) {
        // simplified: logo fades in, holds briefly, the overlay fades out
        await wait(650);
        if (cancelled) return;
        reveal();
        await animate(shade.current!, { opacity: 0 }, { duration: 0.4, ease: EASE });
        finish();
        return;
      }
      await wait(2050); // draw (≈1.1s) + wordmark (≈0.6s) + hold
      if (cancelled) return;
      // the mark pushes forward and dissolves while the opening grows from its centre
      const diag = Math.hypot(window.innerWidth, window.innerHeight);
      animate(mark.current!, { scale: 2.4, opacity: 0 }, { duration: 0.9, ease: EASE });
      animate(word.current!, { opacity: 0, y: 8 }, { duration: 0.45, ease: EASE });
      // grow a soft-edged opening in the black field from the mark's centre
      const field = shade.current!;
      animate(0, diag * 0.75, {
        duration: 1.25,
        ease: EASE,
        delay: 0.08,
        onUpdate: (r) => field.style.setProperty("--r", `${r}px`),
      });
      await wait(260);
      if (cancelled) return;
      reveal(); // home page entrances start, staggered, as the opening widens
      await wait(1150);
      finish();
    })();
    return () => {
      cancelled = true;
    };
  }, [reduce]);

  if (done) return null;

  return (
    <div className="intro" aria-hidden>
      {/* the black field; a soft circular opening grows from its centre */}
      <div className="intro-field" ref={shade} />
      <div className="intro-center">
        <motion.div
          ref={mark}
          className="intro-mark"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduce ? 0.3 : 1.2, ease: EASE }}
        >
          <svg viewBox="-8 -8 116 116" width="100%" height="100%">
            <g fill="none" stroke="#8fe35f" strokeWidth="12" strokeLinejoin="round">
              {[0, 180].map((rot) =>
                HALF.map((d, i) => (
                  <motion.path
                    key={`${rot}-${i}`}
                    d={d}
                    transform={rot ? "rotate(180 50 50)" : undefined}
                    initial={reduce ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: i === 0 ? 1.05 : 0.7, delay: 0.15 + (i === 0 ? 0 : 0.3 + i * 0.07), ease: [0.65, 0, 0.35, 1] }}
                  />
                )),
              )}
            </g>
          </svg>
        </motion.div>
        <motion.div
          ref={word}
          className="intro-word"
          initial={reduce ? { opacity: 0 } : { opacity: 0, letterSpacing: "0.42em" }}
          animate={{ opacity: 1, letterSpacing: "-0.02em" }}
          transition={{ duration: reduce ? 0.3 : 0.9, delay: reduce ? 0.1 : 1.05, ease: EASE }}
        >
          MA Backtester
        </motion.div>
      </div>
    </div>
  );
}
