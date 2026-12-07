import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FETCH_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-with-timeout";

/**
 * Pure unit coverage of fetchWithTimeout() (G-05-1 root cause 2). No jsdom --
 * vitest.config.ts runs the node environment, where the global `fetch` and
 * `AbortController` are both available, so the global fetch is stubbed
 * directly.
 */

describe("fetchWithTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("resolves with the underlying Response when the request settles before its timeout elapses", async () => {
    const response = new Response("ok");
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchWithTimeout("/api/example", {}, 15_000);

    expect(result).toBe(response);
  });

  it("rejects once its timeout elapses on a request that never settles, and the underlying signal reports aborted", async () => {
    let capturedInit: RequestInit | undefined;
    const fetchMock = vi.fn((_input: string, init?: RequestInit) => {
      capturedInit = init;
      return new Promise<Response>(() => {
        /* never settles on its own */
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchWithTimeout("/api/example", {}, 15_000);
    const assertion = expect(pending).rejects.toBeDefined();

    await vi.advanceTimersByTimeAsync(15_000);
    await assertion;

    expect(capturedInit?.signal?.aborted).toBe(true);
  });

  it("passes an AbortSignal through to the underlying fetch call's init alongside caller-supplied init fields", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await fetchWithTimeout("/api/example", { method: "POST" }, 15_000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledInput, calledInit] = fetchMock.mock.calls[0];
    expect(calledInput).toBe("/api/example");
    expect(calledInit.method).toBe("POST");
    expect(calledInit.signal).toBeInstanceOf(AbortSignal);
  });

  it("clears its internal timer once the request settles, leaving no dangling pending timer behind", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await fetchWithTimeout("/api/example", {}, 15_000);

    expect(vi.getTimerCount()).toBe(0);
  });

  it("exports a default timeout constant between 10 and 15 seconds", () => {
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeGreaterThanOrEqual(10_000);
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
  });
});
