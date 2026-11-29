"use client";

import { motion } from "motion/react";
import { useState, type ReactNode } from "react";

/** Rises and fades in the first time it scrolls into view. Children marked .stagger > * cascade. */
export default function InView({ children, className, delay = 0, as = "div", id }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "section" | "li"; id?: string }) {
  const [seen, setSeen] = useState(false);
  const C = as === "section" ? motion.section : as === "li" ? motion.li : motion.div;
  return (
    <C
      id={id}
      className={`${className ?? ""}${seen ? " in-view" : ""}`}
      onViewportEnter={() => setSeen(true)}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ type: "spring", bounce: 0, duration: 0.7, delay }}
    >
      {children}
    </C>
  );
}
