import { draftballerOffline, DraftballerOfflineNetworkError } from "./offline.js";

const DEFAULT_DELAY_MS = 1200;

let lastFetchAt = 0;

async function throttle(): Promise<void> {
  const now = Date.now();
  const wait = lastFetchAt + DEFAULT_DELAY_MS - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastFetchAt = Date.now();
}

export async function fetchText(
  url: string,
  init?: RequestInit & { label?: string },
): Promise<string> {
  if (draftballerOffline()) {
    throw new DraftballerOfflineNetworkError(init?.label ?? url);
  }
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await throttle();
    try {
      const res = await fetch(url, {
        ...init,
        signal: init?.signal ?? AbortSignal.timeout(120_000),
        headers: {
          "user-agent": "DraftBallerDataPipeline/0.1 (research; contact: portfolio)",
          accept: "application/json,text/html,*/*",
          ...(init?.headers ?? {}),
        },
      });
      if (
        (res.status === 429 ||
          res.status === 500 ||
          res.status === 502 ||
          res.status === 503) &&
        attempt < maxAttempts
      ) {
        const backoff = Math.min(60_000, 2000 * 2 ** attempt);
        await new Promise((r) => setTimeout(r, backoff));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${init?.label ?? url}`);
      }
      return res.text();
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError" || /timeout/i.test(err.message));
      if (isTimeout && attempt < maxAttempts) {
        const backoff = Math.min(60_000, 2000 * 2 ** attempt);
        await new Promise((r) => setTimeout(r, backoff));
        continue;
      }
      throw err;
    }
  }
  throw new Error(`HTTP failed after retries for ${init?.label ?? url}`);
}

export async function fetchJson<T>(url: string, label?: string): Promise<T> {
  const text = await fetchText(url, { label });
  return JSON.parse(text) as T;
}