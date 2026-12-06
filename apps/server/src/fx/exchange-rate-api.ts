import type { CurrencyCode } from "@travel/shared";
import { z } from "zod";

/*
 * 자동 환율: ExchangeRate-API 공개 엔드포인트 (키 없음, 하루 한 번 갱신, 출처 표기 필요).
 * GET https://open.er-api.com/v6/latest/{통화} → rates.KRW = 그 통화 1단위의 원화.
 * 보내는 정보는 통화 코드뿐이다. 통화별로 ttl 동안 메모리에 캐시한다 (서버 한 대).
 */

const response = z.object({
  result: z.literal("success"),
  time_last_update_unix: z.number(),
  rates: z.record(z.string(), z.number()),
});

export type FxRate = { rate: number; asOf: string };

export type FxClient = {
  /** 그 통화 1단위 = n원. 받지 못하면 null */
  toKrw(currency: CurrencyCode): Promise<FxRate | null>;
};

export function createFxClient(
  options: { fetch?: typeof fetch; timeoutMs?: number; ttlMs?: number; now?: () => number } = {},
): FxClient {
  const doFetch = options.fetch ?? fetch;
  const ttl = options.ttlMs ?? 6 * 60 * 60 * 1000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { value: FxRate; until: number }>();

  return {
    async toKrw(currency) {
      if (currency === "KRW") return { rate: 1, asOf: new Date(now()).toISOString() };
      const hit = cache.get(currency);
      if (hit && hit.until > now()) return hit.value;
      try {
        const res = await doFetch(`https://open.er-api.com/v6/latest/${currency}`, {
          signal: AbortSignal.timeout(options.timeoutMs ?? 5_000),
        });
        if (!res.ok) return hit?.value ?? null;
        const parsed = response.safeParse(await res.json());
        const rate = parsed.success ? parsed.data.rates.KRW : undefined;
        if (!parsed.success || !rate || rate <= 0) return hit?.value ?? null;
        const value = {
          rate,
          asOf: new Date(parsed.data.time_last_update_unix * 1000).toISOString(),
        };
        cache.set(currency, { value, until: now() + ttl });
        return value;
      } catch {
        // 실패하면 지난 값이라도 (없으면 null → 화면이 환율을 직접 받는다)
        return hit?.value ?? null;
      }
    },
  };
}
