import Link from "next/link";

export default function NotFound() {
  return (
    <article className="read-head" style={{ borderBottom: 0 }}>
      <span className="kicker">404</span>
      <h1>This page isn’t in the report</h1>
      <p className="dek">
        The link may be out of date. Try the <Link href="/backtester">backtester</Link>, the <Link href="/research">US vs Japan research</Link> or the <Link href="/methodology">methodology</Link>.
      </p>
    </article>
  );
}
