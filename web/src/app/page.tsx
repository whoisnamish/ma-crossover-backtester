import { Suspense } from "react";
import Backtester from "@/components/backtester/Backtester";

export default function Page() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 600 }} />}>
      <Backtester />
    </Suspense>
  );
}
