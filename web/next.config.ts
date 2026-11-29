import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The backtester used to live at "/". Old shared links (/?t=SPY&cost=...) keep working:
  // any "/" request that carries a ticker goes to /backtester with the same query string.
  async redirects() {
    return [{ source: "/", has: [{ type: "query", key: "t" }], destination: "/backtester", permanent: false }];
  },
};

export default nextConfig;
