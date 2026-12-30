import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("fetchText retry/backoff", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("retries on 429 with exponential backoff then succeeds", async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts += 1;
      if (attempts < 3) {
        return new Response("slow down", { status: 429 });
      }
      return new Response("ok-body", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { fetchText } = await import("./http.js");
    const promise = fetchText("https://example.test/rate-limit", { label: "test" });

    await vi.advanceTimersByTimeAsync(1200);
    await vi.advanceTimersByTimeAsync(4000);
    await vi.advanceTimersByTimeAsync(8000);
    await vi.advanceTimersByTimeAsync(1200);

    await expect(promise).resolves.toBe("ok-body");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("throws without calling fetch when DRAFTBALLER_OFFLINE=1", async () => {
    vi.stubEnv("DRAFTBALLER_OFFLINE", "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();
    const { fetchText } = await import("./http.js");
    await expect(fetchText("https://example.test/blocked", { label: "drift" })).rejects.toThrow(
      /DRAFTBALLER_OFFLINE/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});