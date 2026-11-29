"use client";

import { usePathname } from "next/navigation";
import { motion } from "motion/react";

/** Page transition: each route fades and rises in. The landing page runs full-bleed; every other page sits in the content column. */
export default function Template({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <motion.div
      className={path === "/" ? "route" : "route wrap"}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0, duration: 0.5 }}
    >
      {children}
    </motion.div>
  );
}
