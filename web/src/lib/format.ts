export const pct = (x: number | null | undefined, digits = 1, sign = false): string => {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const v = (x * 100).toFixed(digits);
  return `${sign && x > 0 ? "+" : ""}${v.replace("-", "−")}%`;
};

export const pp = (x: number | null | undefined, digits = 1): string => {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const v = (x * 100).toFixed(digits);
  return `${x > 0 ? "+" : ""}${v.replace("-", "−")} pp`;
};

export const num = (x: number | null | undefined, digits = 2): string => {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  return x.toFixed(digits).replace("-", "−");
};

export const int = (x: number | null | undefined): string =>
  x === null || x === undefined || Number.isNaN(x) ? "—" : Math.round(x).toLocaleString("en-US");

export const money = (x: number | null | undefined, currency: string, compact = false): string => {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const opts: Intl.NumberFormatOptions = {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" || Math.abs(x) >= 1000 ? 0 : 2,
  };
  if (compact && Math.abs(x) >= 1e6) {
    opts.notation = "compact";
    opts.maximumFractionDigits = 2;
  }
  return new Intl.NumberFormat("en-US", opts).format(x).replace("-", "−");
};

export const years = (y: number): string => (y >= 2 ? `${Math.round(y)} years` : `${(y * 12).toFixed(0)} months`);

export const longDate = (iso: string): string =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
