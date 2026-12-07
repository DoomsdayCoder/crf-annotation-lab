/**
 * Pure, DOM-free fetch-timeout helper (G-05-1 root cause 2). No React, no
 * "use client" guard -- mirrors lib/slide-deck-navigation.ts's house style
 * for a client-importable helper so both the browser and the node-
 * environment test suite can use it directly.
 *
 * SlideDeckViewer's markComplete() already has a structurally correct
 * try/catch/finally around its network call, but that call had no timeout
 * of its own -- the "Marking Complete…" pending state was tied 1:1 to
 * however long the server took to respond. fetchWithTimeout() bounds that
 * wait with an AbortController-based timeout, independent of server
 * behavior, so the pending state can never persist indefinitely even if a
 * future regression reintroduces a server-side hang.
 *
 * The deadline is enforced by the helper itself: the fetch is raced against
 * the abort signal, so the returned promise rejects at the deadline even if
 * the underlying fetch implementation ignores the signal and never settles.
 * This keeps the T-05-18 "never pending indefinitely" guarantee
 * self-contained.
 */

/** Chosen to comfortably exceed the worst realistic sequential chain under
 *  lib/prisma.ts's bounded pool (an auth session lookup and the route's own
 *  query each independently retrying the shared pool's 5s connection
 *  timeout, ~10s worst case), so the real server error almost always wins
 *  and this only acts as a hard backstop otherwise. */
export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

/**
 * Wraps the global `fetch` with an AbortController-based timeout. Resolves
 * with the underlying Response if the request settles before `timeoutMs`
 * elapses; otherwise aborts the request and rejects.
 *
 * The deadline holds independent of whether the underlying fetch honors the
 * abort signal: the fetch promise is raced against a promise that rejects when
 * the signal aborts. A settled request never fires the abort (the timer is
 * cleared in `finally`), so the abort promise never rejects unobserved, and
 * Promise.race handles a late rejection from the losing fetch.
 */
export async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const aborted = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => {
        reject(
          controller.signal.reason ?? new DOMException("The operation timed out.", "AbortError")
        );
      },
      { once: true }
    );
  });

  try {
    return await Promise.race([fetch(input, { ...init, signal: controller.signal }), aborted]);
  } finally {
    clearTimeout(timer);
  }
}
