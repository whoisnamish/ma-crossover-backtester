"use client";

/**
 * iOS-style controls with spring motion (Motion library).
 * Default springs are critically damped (bounce 0): they settle without overshoot.
 * Bounce is reserved for things the user flicks (the sheet release).
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { GlassButton, GlassSegmented, GlassSwitch } from "./Glass";
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from "motion/react";

export const SPRING = { type: "spring", bounce: 0, duration: 0.4 } as const;
export const SPRING_FAST = { type: "spring", bounce: 0, duration: 0.3 } as const;

/* ---------- segmented control and switch: Liquid Glass (see Glass.tsx) ---------- */
export function Segmented<T extends string>(props: {
  options: { value: T; label: ReactNode; ariaLabel?: string; className?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return <GlassSegmented {...props} />;
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; hint?: string }) {
  return <GlassSwitch {...props} />;
}

/* ---------- entrance: sections rise and fade in once ---------- */
export function Reveal({ children, delay = 0, className, as = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "section" }) {
  const C = as === "section" ? motion.section : motion.div;
  return (
    <C className={className} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay }}>
      {children}
    </C>
  );
}

/* ---------- bottom sheet: drag the grabber, flick to dismiss ---------- */
function project(velocity: number, rate = 0.998) {
  return ((velocity / 1000) * rate) / (1 - rate);
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const controls = useDragControls();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const h = ref.current?.offsetHeight ?? 600;
    // decide by where momentum would carry it, not where the finger stopped
    const landing = info.offset.y + project(info.velocity.y);
    if (landing > h * 0.4) onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          <motion.div
            ref={ref}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { y: "100%" }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", bounce: 0.12, duration: 0.42 }}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.06, bottom: 1 }}
            onDragEnd={onDragEnd}
          >
            <div className="sheet-grab" onPointerDown={(e) => controls.start(e)} aria-hidden>
              <span />
            </div>
            <div className="sheet-head" onPointerDown={(e) => controls.start(e)}>
              <h2>{title}</h2>
              <GlassButton size="sm" onClick={onClose}>
                Done
              </GlassButton>
            </div>
            <div className="sheet-body">{children}</div>
            {footer}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------- media query hook ---------- */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}
