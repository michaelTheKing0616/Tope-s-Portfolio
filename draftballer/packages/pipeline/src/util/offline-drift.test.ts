import { afterEach, describe, expect, it, vi } from "vitest";

describe("DRAFTBALLER_OFFLINE drift guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("blocks Wikipedia and Wikidata HTTP during offline pipeline helpers", async () => {
    vi.stubEnv("DRAFTBALLER_OFFLINE", "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { fetchText } = await import("./http.js");
    await expect(fetchText("https://en.wikipedia.org/w/api.php", { label: "wikipedia" })).rejects.toThrow(
      /DRAFTBALLER_OFFLINE/,
    );
    const { fetchWikidataQidsForTitles } = await import("../sources/wikidata.js");
    await fetchWikidataQidsForTitles(["Some Player"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});