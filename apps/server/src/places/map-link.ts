import type { PlaceFromLink } from "@travel/shared";
import type { PlacesClient } from "./google-places.ts";

/*
 * 구글 지도 링크에서 장소 이름과 좌표를 꺼낸다.
 * - 공유 짧은 링크(maps.app.goo.gl, goo.gl/maps)는 리다이렉트를 직접 따라가 풀되,
 *   매 단계 구글 지도 주소인지 확인한다 (다른 곳으로는 요청하지 않는다 — SSRF 방지).
 * - 좌표: 장소 핀(!3d…!4d…) → 화면 중심(@lat,lng) → q/query/ll 등의 "lat,lng" 순으로 찾는다.
 * - 이름만 있고 좌표가 없으면(일부 공유 링크) 장소 검색으로 이름을 찾아 첫 결과를 쓴다.
 */

export type MapLinkError = "not_maps_link" | "no_location" | "unavailable";

const MAX_HOPS = 5;
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})$/;
const COORDS = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*\+?(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** 붙여 넣은 글(공유 문구 포함)에서 첫 http(s) 링크를 찾는다 */
export function extractUrl(text: string): URL | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/);
  if (!m) return null;
  try {
    return new URL(m[0]);
  } catch {
    return null;
  }
}

function isShortLink(u: URL): boolean {
  return (
    u.hostname === "maps.app.goo.gl" || (u.hostname === "goo.gl" && u.pathname.startsWith("/maps"))
  );
}

/** 좌표·이름을 꺼낼 수 있는 구글 지도 주소인가 */
export function isMapsUrl(u: URL): boolean {
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.hostname.startsWith("maps.google.")) return GOOGLE_HOST.test(u.hostname);
  return GOOGLE_HOST.test(u.hostname) && u.pathname.startsWith("/maps");
}

function validCoords(lat: number, lng: number) {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  );
}

function coordsOf(text: string | null): { lat: number; lng: number } | null {
  const m = text?.match(COORDS);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return validCoords(lat, lng) ? { lat, lng } : null;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part.replace(/\+/g, " ")).trim();
  } catch {
    return part.trim();
  }
}

/** 구글 지도 주소에서 이름과 좌표를 꺼낸다 (요청 없이) */
export function parseMapsUrl(u: URL):
  | { name: string | null; lat: number; lng: number }
  | {
      name: string | null;
      lat?: undefined;
      lng?: undefined;
    } {
  const href = decode(u.href);
  const placeName = u.pathname.match(/\/maps\/place\/([^/]+)/)?.[1];
  const query = u.searchParams.get("q") ?? u.searchParams.get("query");
  let name = placeName ? decode(placeName) : null;
  if (name && coordsOf(name)) name = null;
  if (!name && query && !coordsOf(query)) name = query.trim() || null;

  const pin = href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const center = href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const fromParam = ["q", "query", "ll", "center", "destination"]
    .map((k) => coordsOf(u.searchParams.get(k)))
    .find((c) => c !== null);
  const fromSearch = coordsOf(decode(u.pathname.match(/\/maps\/search\/([^/]+)/)?.[1] ?? ""));

  for (const c of [
    pin && { lat: Number(pin[1]), lng: Number(pin[2]) },
    fromParam,
    fromSearch,
    center && { lat: Number(center[1]), lng: Number(center[2]) },
  ]) {
    if (c && validCoords(c.lat, c.lng)) return { name, lat: c.lat, lng: c.lng };
  }
  return { name };
}

export async function resolveMapLink(
  text: string,
  deps: { fetch?: typeof fetch; places: PlacesClient | null; timeoutMs?: number },
): Promise<PlaceFromLink | { error: MapLinkError }> {
  const doFetch = deps.fetch ?? fetch;
  const original = extractUrl(text);
  if (!original || !(isShortLink(original) || isMapsUrl(original))) {
    return { error: "not_maps_link" };
  }

  // 짧은 링크 풀기: 구글 지도 주소에 닿을 때까지 Location을 따라간다
  let url = original;
  for (let hop = 0; isShortLink(url); hop++) {
    if (hop >= MAX_HOPS) return { error: "unavailable" };
    let res: Response;
    try {
      res = await doFetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(deps.timeoutMs ?? 5_000),
      });
    } catch {
      return { error: "unavailable" };
    }
    const location = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !location) return { error: "unavailable" };
    const next = new URL(location, url);
    if (!(isShortLink(next) || isMapsUrl(next))) return { error: "not_maps_link" };
    url = next;
  }

  const mapUrl = original.protocol === "https:" ? original.href : url.href;
  const parsed = parseMapsUrl(url);
  if (parsed.lat !== undefined) {
    return { name: parsed.name, lat: parsed.lat, lng: parsed.lng, mapUrl };
  }

  // 이름만 있는 링크: 장소 검색으로 찾는다
  if (!parsed.name || !deps.places) return { error: "no_location" };
  const sessionToken = crypto.randomUUID().replaceAll("-", "");
  const found = await deps.places.autocomplete({ input: parsed.name.slice(0, 100), sessionToken });
  const first = found?.[0];
  if (!first) return { error: found ? "no_location" : "unavailable" };
  const detail = await deps.places.detail({
    placeId: first.placeId,
    sessionToken,
    name: first.name,
  });
  if (!detail) return { error: "unavailable" };
  return { name: detail.name, lat: detail.lat, lng: detail.lng, mapUrl };
}
