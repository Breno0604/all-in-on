import { describe, expect, it, vi } from "vitest";
import { createConvexTokenFetcher } from "./useConvexSessionAuth";

function tokenResponse(token: string, expiresAt: number): Response {
  return new Response(JSON.stringify({ ok: true, token, expiresAt }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createConvexTokenFetcher", () => {
  it("busca o passe e reusa o cache em memória até perto de vencer", async () => {
    let now = 1_000_000;
    const fetchFn = vi.fn(async () =>
      tokenResponse("passe-1", now + 5 * 60_000),
    );
    const fetcher = createConvexTokenFetcher({
      fetchFn: fetchFn as typeof fetch,
      now: () => now,
    });

    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBe("passe-1");
    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBe("passe-1");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith("/api/convex-token", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });

    now += 5 * 60_000 - 10_000; // dentro da margem de renovação
    await fetcher.fetchAccessToken({ forceRefreshToken: false });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("forceRefreshToken nunca devolve o passe guardado", async () => {
    const now = 1_000_000;
    let issued = 0;
    const fetchFn = vi.fn(async () => {
      issued += 1;
      return tokenResponse(`passe-${issued}`, now + 5 * 60_000);
    });
    const fetcher = createConvexTokenFetcher({
      fetchFn: fetchFn as typeof fetch,
      now: () => now,
    });

    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBe("passe-1");
    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: true }),
    ).resolves.toBe("passe-2");
  });

  it("401 limpa o cache, avisa a sessão e não tenta de novo", async () => {
    const onUnauthorized = vi.fn();
    const fetchFn = vi.fn(
      async () => new Response(null, { status: 401 }),
    );
    const fetcher = createConvexTokenFetcher({
      fetchFn: fetchFn as typeof fetch,
      onUnauthorized,
      sleep: async () => {},
    });

    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("falha de rede tenta de novo com espera crescente", async () => {
    const now = 1_000_000;
    const sleeps: number[] = [];
    let attempts = 0;
    const fetchFn = vi.fn(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("rede");
      return tokenResponse("passe-ok", now + 5 * 60_000);
    });
    const fetcher = createConvexTokenFetcher({
      fetchFn: fetchFn as typeof fetch,
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });

    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBe("passe-ok");
    expect(sleeps).toEqual([500, 1_500]);
  });

  it("resposta sem token válido devolve null", async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const fetcher = createConvexTokenFetcher({
      fetchFn: fetchFn as typeof fetch,
    });

    await expect(
      fetcher.fetchAccessToken({ forceRefreshToken: false }),
    ).resolves.toBeNull();
  });
});
