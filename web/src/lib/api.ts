export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/**
 * Fetch JSON from the API.
 *
 * Free hosting puts the API to sleep after ~15 minutes idle; the first request
 * then waits 30–60 s while it boots. `onSlow` fires after 2.5 s so the UI can
 * explain that instead of looking broken.
 */
export async function getJSON<T>(path: string, opts: { onSlow?: () => void; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const { onSlow, signal, timeoutMs = 100_000 } = opts;
  const ctrl = new AbortController();
  const slowTimer = onSlow ? setTimeout(onSlow, 2500) : undefined;
  const killTimer = setTimeout(() => ctrl.abort(new DOMException("timeout", "TimeoutError")), timeoutMs);
  signal?.addEventListener("abort", () => ctrl.abort(signal.reason), { once: true });
  try {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, { signal: ctrl.signal });
    } catch (e) {
      if (signal?.aborted) throw e;
      if ((e as Error)?.name === "TimeoutError" || ctrl.signal.reason?.name === "TimeoutError") {
        throw new ApiError("The API server didn't answer within 100 seconds. It may still be starting; try again in a moment.", 0);
      }
      throw new ApiError("Couldn't reach the API server. Check your connection, or try again in a minute while it starts.", 0);
    }
    if (!res.ok) {
      let detail = `Request failed (${res.status}).`;
      try {
        const body = await res.json();
        if (typeof body.detail === "string") detail = body.detail;
        else if (Array.isArray(body.detail)) detail = body.detail.map((d: { msg?: string }) => d.msg).join(" ");
      } catch {
        /* not JSON */
      }
      throw new ApiError(detail, res.status);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(killTimer);
  }
}

/** Fire-and-forget wake-up call so the server is booting while the visitor reads. */
export function wakeApi(): void {
  fetch(`${API_URL}/health`, { cache: "no-store" }).catch(() => undefined);
}
